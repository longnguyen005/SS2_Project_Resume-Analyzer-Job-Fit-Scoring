from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch
from uuid import UUID, uuid4

import httpx
from sqlalchemy import delete, select, text

from app.api.router import api_router
from app.api.routes.auth import clear_demo_rate_limit_state
from app.core.app_factory import create_application
from app.core.config import settings
from app.db.session import async_session_factory, engine
from app.models import AnalysisResult, CvUpload, JobDescription, User
from app.services.inline_pipeline import run_inline_cv_pipeline


class Phase2PostgresIntegrationTests(IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.client: httpx.AsyncClient | None = None
        self.created_user_ids: list[UUID] = []
        clear_demo_rate_limit_state()

        await engine.dispose()

        try:
            async with async_session_factory() as db:
                await db.execute(text("SELECT 1"))
        except Exception as exc:
            self.skipTest(f"Integration database is not available in this environment: {exc}")

        test_app = create_application(
            title=settings.app_name,
            version="0.2.0-test",
            router=api_router,
            prefix=settings.api_v1_prefix,
            include_cors=False,
            include_sessions=False,
        )
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=test_app),
            base_url="http://testserver",
        )

    async def asyncTearDown(self) -> None:
        if self.client is not None:
            await self.client.aclose()

        if self.created_user_ids:
            async with async_session_factory() as db:
                await db.execute(delete(User).where(User.id.in_(self.created_user_ids)))
                await db.commit()

        clear_demo_rate_limit_state()
        await engine.dispose()

    async def test_demo_workspace_profile_reanalyze_and_delete_lifecycle_against_postgres(self) -> None:
        assert self.client is not None

        # Seed a stale >24h demo user to verify opportunistic PostgreSQL cleanup
        stale_email = f"demo-stale{uuid4().hex[:6]}@demo.resumeai.app"
        async with async_session_factory() as db:
            stale_user = User(
                email=stale_email,
                hashed_password="hashed-password",
                full_name="Expired Demo",
                is_active=True,
                created_at=datetime.now(timezone.utc) - timedelta(hours=26),
            )
            db.add(stale_user)
            await db.commit()
            stale_user_id = stale_user.id
            self.created_user_ids.append(stale_user_id)

        # 1. Provision ephemeral demo workspace via POST /api/v1/auth/demo
        demo_res = await self.client.post("/api/v1/auth/demo")
        self.assertEqual(demo_res.status_code, 200)
        demo_data = demo_res.json()["data"]
        token = demo_data["access_token"]
        demo_user_id = UUID(demo_data["user"]["id"])
        self.created_user_ids.append(demo_user_id)
        headers = {"Authorization": f"Bearer {token}"}

        # Verify stale >24h demo user was purged in PostgreSQL
        async with async_session_factory() as db:
            purged = await db.scalar(select(User).where(User.id == stale_user_id))
            self.assertIsNone(purged)

        # 2. Verify seeded JDs and CVs + Keyword Gap Matrix & ATS Checks on GET /cv/{id}/result
        jds_res = await self.client.get("/api/v1/jd", headers=headers)
        self.assertEqual(jds_res.status_code, 200)
        jds = jds_res.json()["data"]
        self.assertEqual(len(jds), 2)

        cvs_res = await self.client.get("/api/v1/cv", headers=headers)
        self.assertEqual(cvs_res.status_code, 200)
        cvs = cvs_res.json()["data"]
        self.assertEqual(len(cvs), 3)

        v2_cv = next(item for item in cvs if "v2" in item["filename"])
        v1_cv = next(item for item in cvs if "v1" in item["filename"])
        backend_jd = next(item for item in jds if "Backend" in item["title"])

        v2_result_res = await self.client.get(f"/api/v1/cv/{v2_cv['id']}/result", headers=headers)
        self.assertEqual(v2_result_res.status_code, 200)
        v2_result = v2_result_res.json()["data"]
        self.assertEqual(v2_result["overall_score"], 89)
        self.assertIn("TypeScript", v2_result["matched_keywords"])
        self.assertEqual(len(v2_result["ats_checks"]), 4)

        # 3. Verify PATCH /api/v1/auth/me persists full_name in PostgreSQL
        patch_res = await self.client.patch(
            "/api/v1/auth/me",
            headers=headers,
            json={"full_name": "Nguyen Thanh Long"},
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["data"]["full_name"], "Nguyen Thanh Long")

        # 4. Verify POST /api/v1/cv/{id}/reanalyze + inline pipeline re-scoring with cached extracted_text
        async def _noop_trigger(_cv_id: UUID) -> None:
            return None

        with (
            patch("app.api.routes.cv.settings.pipeline_mode", "inline"),
            patch("app.api.routes.cv._trigger_inline_processing", new=_noop_trigger),
        ):
            reanalyze_res = await self.client.post(
                f"/api/v1/cv/{v1_cv['id']}/reanalyze",
                headers=headers,
                json={"job_description_id": backend_jd["id"]},
            )
        self.assertEqual(reanalyze_res.status_code, 202)
        self.assertEqual(reanalyze_res.json()["data"]["status"], "pending")
        self.assertEqual(reanalyze_res.json()["data"]["job_description_id"], backend_jd["id"])

        with (
            patch("app.services.inline_pipeline.settings.ai_allow_deterministic_fallback", True),
            patch("app.services.resume_analyzer.settings.ai_api_key", ""),
            patch("app.services.resume_analyzer.settings.ai_fallback_api_key", ""),
        ):
            async with async_session_factory() as db:
                completed = await run_inline_cv_pipeline(db, UUID(v1_cv["id"]))
        self.assertTrue(completed)

        rescored_res = await self.client.get(f"/api/v1/cv/{v1_cv['id']}/result", headers=headers)
        self.assertEqual(rescored_res.status_code, 200)
        self.assertEqual(rescored_res.json()["data"]["job_description_id"], backend_jd["id"])

        # 5. Verify 409 Conflict guard when processing and cascade delete on DELETE /api/v1/cv/{id}
        async with async_session_factory() as db:
            locked_cv = await db.scalar(select(CvUpload).where(CvUpload.id == UUID(v1_cv["id"])))
            assert locked_cv is not None
            locked_cv.status = "processing"
            locked_cv.updated_at = datetime.now(timezone.utc)
            await db.commit()

        conflict_del = await self.client.delete(f"/api/v1/cv/{v1_cv['id']}", headers=headers)
        self.assertEqual(conflict_del.status_code, 409)

        async with async_session_factory() as db:
            locked_cv = await db.scalar(select(CvUpload).where(CvUpload.id == UUID(v1_cv["id"])))
            assert locked_cv is not None
            locked_cv.status = "completed"
            await db.commit()

        ok_del = await self.client.delete(f"/api/v1/cv/{v1_cv['id']}", headers=headers)
        self.assertEqual(ok_del.status_code, 200)

        async with async_session_factory() as db:
            remaining_results = (
                await db.execute(
                    select(AnalysisResult).where(AnalysisResult.cv_upload_id == UUID(v1_cv["id"]))
                )
            ).scalars().all()
            self.assertEqual(len(remaining_results), 0)
