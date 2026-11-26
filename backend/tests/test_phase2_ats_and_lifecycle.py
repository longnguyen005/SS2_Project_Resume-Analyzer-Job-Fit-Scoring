from __future__ import annotations

import json
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

from fastapi import HTTPException
from starlette.requests import Request

from app.core.security import get_password_hash, verify_password
from app.services.ai_response_normalizer import ANALYSIS_JSON_SCHEMA, parse_json_content, payload_from_ai_json
from app.services.cv_extraction import extract_cv_text
from app.services.cv_persistence import build_cv_history_item_read, build_cv_result_read


class Phase2AtsAndLifecycleTests(IsolatedAsyncioTestCase):
    def test_extract_keyword_alignment_matches_real_terms_and_reclassifies_llm_hallucinations(self) -> None:
        from app.services.keyword_matcher import extract_keyword_alignment

        resume_text = (
            "Nguyen Thanh Long\n"
            "Email: long@example.com | GitHub: github.com/longnguyen005\n"
            "Skills: Python, FastAPI, Postgres, Docker, React.js, GitHub Actions\n"
            "Experience: Built REST APIs serving 25,000+ daily requests and reduced p95 latency by 38%.\n"
            "Education: B.S. in Computer Science"
        )
        jd_text = (
            "We are hiring a Fullstack Engineer experienced with Python, FastAPI, PostgreSQL, "
            "Docker, React, TypeScript, Kubernetes, Redis, and GitHub Actions."
        )

        # Simulate LLM hallucinating "Kubernetes" as matched even though it is absent from resume_text
        alignment = extract_keyword_alignment(
            resume_text=resume_text,
            job_description_text=jd_text,
            llm_matched=["Python", "FastAPI", "Kubernetes"],
            llm_missing=["TypeScript", "Redis"],
        )

        self.assertIn("Python", alignment.matched_keywords)
        self.assertIn("FastAPI", alignment.matched_keywords)
        self.assertIn("PostgreSQL", alignment.matched_keywords)
        self.assertIn("React", alignment.matched_keywords)
        self.assertNotIn("Kubernetes", alignment.matched_keywords)
        self.assertIn("Kubernetes", alignment.missing_keywords)
        self.assertIn("TypeScript", alignment.missing_keywords)
        self.assertIn("Redis", alignment.missing_keywords)
        self.assertIsNotNone(alignment.jd_match_rate)
        assert alignment.jd_match_rate is not None
        self.assertGreater(alignment.jd_match_rate, 40)
        self.assertLess(alignment.jd_match_rate, 90)

    def test_extract_keyword_alignment_returns_none_match_rate_without_jd(self) -> None:
        from app.services.keyword_matcher import extract_keyword_alignment

        resume_text = (
            "Software Engineer skilled in Python, FastAPI, PostgreSQL, Docker, and TypeScript."
        )
        alignment = extract_keyword_alignment(resume_text=resume_text, job_description_text=None)
        self.assertIsNone(alignment.jd_match_rate)
        self.assertEqual(alignment.missing_keywords, [])
        self.assertIn("Python", alignment.matched_keywords)
        self.assertIn("FastAPI", alignment.matched_keywords)

    def test_llm_keyword_does_not_false_match_openai_and_extracts_capitalized_domain_tools(self) -> None:
        from app.services.keyword_matcher import extract_keyword_alignment
        from app.services.resume_analyzer import _build_user_prompt

        resume_text = "Built LLM evaluation pipelines using Python, SQL, and AWS."
        jd_text = "Hiring Engineer skilled in Python, SQL, AWS, LLM, OpenAI, Snowflake, and Datadog."
        alignment = extract_keyword_alignment(resume_text=resume_text, job_description_text=jd_text)

        self.assertIn("LLM", alignment.matched_keywords)
        self.assertNotIn("OpenAI", alignment.matched_keywords)
        self.assertIn("OpenAI", alignment.missing_keywords)
        self.assertIn("Snowflake", alignment.missing_keywords)
        self.assertIn("Datadog", alignment.missing_keywords)

        prompt = _build_user_prompt(resume_text, jd_text)
        self.assertIn("matched_keywords", prompt)
        self.assertIn("missing_keywords", prompt)

    def test_evaluate_ats_checks_detects_contact_sections_metrics_and_readability(self) -> None:
        from app.services.keyword_matcher import evaluate_ats_checks

        strong_resume = (
            "Alex Rivera\n"
            "Email: alex.rivera@example.com | Phone: +1-555-234-5678 | github.com/alexrivera\n\n"
            "SUMMARY\n"
            "Fullstack software engineer with 4 years of experience building cloud web platforms.\n\n"
            "EXPERIENCE\n"
            "- Architected FastAPI + PostgreSQL microservices handling 120,000+ daily requests with 99.95% uptime.\n"
            "- Reduced React bundle size by 42% and improved checkout conversion by 18% across 3 product lines.\n"
            "- Automated CI/CD pipelines with Docker and GitHub Actions, cutting release lead time from 2 hours to 12 minutes.\n\n"
            "SKILLS\n"
            "Python, TypeScript, React, FastAPI, Node.js, PostgreSQL, Redis, Docker, AWS, Pytest, Vitest.\n\n"
            "EDUCATION\n"
            "B.S. in Software Engineering, State University, 2022. Graduated with Honors and led coding club workshops "
            "for 150+ students covering REST API design, SQL indexing, and automated testing."
        )
        checks = evaluate_ats_checks(strong_resume, "Alex_Rivera_CV.pdf")
        self.assertEqual(len(checks), 4)
        statuses = {item["label"]: item["status"] for item in checks}
        self.assertEqual(statuses["Contact Information"], "pass")
        self.assertEqual(statuses["Standard Section Headings"], "pass")
        self.assertEqual(statuses["Quantified Impact"], "pass")
        self.assertEqual(statuses["Parser Readability"], "pass")

        sparse_resume = "Short note without email or sections or numbers."
        sparse_checks = evaluate_ats_checks(sparse_resume, "note.pdf")
        sparse_statuses = {item["label"]: item["status"] for item in sparse_checks}
        self.assertEqual(sparse_statuses["Contact Information"], "warn")
        self.assertEqual(sparse_statuses["Quantified Impact"], "warn")
        self.assertEqual(sparse_statuses["Parser Readability"], "warn")

    def test_parse_json_content_backward_compatible_with_9_and_11_keys_and_rejects_unknown(self) -> None:
        legacy_payload = dict(ANALYSIS_JSON_SCHEMA)
        parsed_legacy = parse_json_content(json.dumps(legacy_payload))
        self.assertEqual(parsed_legacy["overall_score"], 82)

        extended_payload = {
            **ANALYSIS_JSON_SCHEMA,
            "matched_keywords": ["Python", "FastAPI"],
            "missing_keywords": ["Kubernetes"],
        }
        parsed_extended = parse_json_content(json.dumps(extended_payload))
        normalized = payload_from_ai_json(
            parsed_extended,
            resume_text="Backend Engineer using Python and FastAPI.",
            job_description_text="Looking for Python, FastAPI, and Kubernetes.",
        )
        self.assertIn("Python", normalized.matched_keywords)
        self.assertIn("Kubernetes", normalized.missing_keywords)
        self.assertEqual(normalized.jd_match_rate, 67)

        invalid_payload = {**ANALYSIS_JSON_SCHEMA, "unexpected_hacker_field": True}
        with self.assertRaises(ValueError):
            parse_json_content(json.dumps(invalid_payload))

    def test_delete_stored_upload_confines_unlink_to_upload_dir(self) -> None:
        from app.services.storage import delete_stored_upload

        with tempfile.TemporaryDirectory() as tmp_root:
            upload_dir = Path(tmp_root) / "uploads"
            user_dir = upload_dir / "user-123"
            user_dir.mkdir(parents=True)
            inside_file = user_dir / "cv.pdf"
            inside_file.write_bytes(b"%PDF-1.4")

            outside_file = Path(tmp_root) / "secret.txt"
            outside_file.write_text("do-not-touch", encoding="utf-8")

            with patch("app.services.storage.settings.upload_dir", str(upload_dir)):
                self.assertFalse(delete_stored_upload("demo://seeded"))
                self.assertFalse(delete_stored_upload(str(outside_file)))
                self.assertTrue(outside_file.exists())

                self.assertTrue(delete_stored_upload(str(inside_file)))
                self.assertFalse(inside_file.exists())

    async def test_extract_cv_text_reuses_cached_extracted_text_without_re_parsing(self) -> None:
        cv_upload_id = uuid4()
        db = AsyncMock()
        cached_body = "Cached extracted resume text with Skills, Experience, and Education."
        cv_upload = SimpleNamespace(
            id=cv_upload_id,
            storage_path="demo://seeded",
            file_type="pdf",
            status="pending",
            failure_reason=None,
            failed_stage=None,
            updated_at=None,
            extracted_text=cached_body,
            job_description=None,
            analysis_results=[],
        )
        to_thread_mock = AsyncMock()

        with (
            patch(
                "app.services.cv_extraction.load_cv_with_job_description",
                new=AsyncMock(return_value=cv_upload),
            ),
            patch("app.services.cv_extraction.asyncio.to_thread", new=to_thread_mock),
        ):
            _, extracted_text = await extract_cv_text(db, cv_upload_id)

        self.assertEqual(extracted_text, cached_body)
        to_thread_mock.assert_not_awaited()

    async def test_reanalyze_cv_updates_jd_resets_pending_and_rejects_active_processing_409(self) -> None:
        from app.api.routes.cv import reanalyze_cv
        from app.schemas.cv_public import CvReanalyzeRequest

        now = datetime.now(timezone.utc)
        user = SimpleNamespace(id=uuid4())
        new_jd_id = uuid4()

        active_cv = SimpleNamespace(
            id=uuid4(),
            user_id=user.id,
            job_description_id=None,
            filename="active.pdf",
            storage_path="/tmp/active.pdf",
            storage_url=None,
            file_type="pdf",
            file_size_bytes=2048,
            language="en",
            extracted_text="Existing text",
            status="processing",
            failure_reason=None,
            failed_stage=None,
            created_at=now,
            updated_at=now,
        )

        with (
            patch("app.api.routes.cv.settings.pipeline_mode", "inline"),
            patch("app.api.routes.cv.get_user_cv_upload", new=AsyncMock(return_value=active_cv)),
        ):
            with self.assertRaises(HTTPException) as ctx:
                await reanalyze_cv(
                    cv_id=active_cv.id,
                    background_tasks=MagicMock(),
                    payload=CvReanalyzeRequest(job_description_id=new_jd_id),
                    db=AsyncMock(),
                    current_user=user,
                )
        self.assertEqual(ctx.exception.status_code, 409)

        completed_cv = SimpleNamespace(
            id=uuid4(),
            user_id=user.id,
            job_description_id=None,
            filename="completed.pdf",
            storage_path="demo://seeded",
            storage_url=None,
            file_type="pdf",
            file_size_bytes=4096,
            language="en",
            extracted_text="Cached resume text",
            status="completed",
            failure_reason="old",
            failed_stage="analyze",
            created_at=now,
            updated_at=now,
        )
        bg_tasks = MagicMock()
        db = AsyncMock()
        ensure_jd = AsyncMock()

        with (
            patch("app.api.routes.cv.settings.pipeline_mode", "inline"),
            patch("app.api.routes.cv.get_user_cv_upload", new=AsyncMock(return_value=completed_cv)),
            patch("app.api.routes.cv.ensure_job_description_owned_by_user", new=ensure_jd),
        ):
            response = await reanalyze_cv(
                cv_id=completed_cv.id,
                background_tasks=bg_tasks,
                payload=CvReanalyzeRequest(job_description_id=new_jd_id),
                db=db,
                current_user=user,
            )

        ensure_jd.assert_awaited_once_with(db, new_jd_id, user.id)
        self.assertEqual(completed_cv.job_description_id, new_jd_id)
        self.assertEqual(completed_cv.status, "pending")
        self.assertIsNone(completed_cv.failure_reason)
        self.assertEqual(response.data.status, "pending")
        bg_tasks.add_task.assert_called_once()

    async def test_delete_cv_upload_rejects_active_processing_409_and_deletes_completed_record(self) -> None:
        from app.api.routes.cv import delete_cv_upload

        now = datetime.now(timezone.utc)
        user = SimpleNamespace(id=uuid4())
        processing_cv = SimpleNamespace(
            id=uuid4(),
            user_id=user.id,
            storage_path="/tmp/in_flight.pdf",
            status="processing",
            updated_at=now,
        )

        with patch("app.api.routes.cv.get_user_cv_upload", new=AsyncMock(return_value=processing_cv)):
            with self.assertRaises(HTTPException) as ctx:
                await delete_cv_upload(cv_id=processing_cv.id, db=AsyncMock(), current_user=user)
        self.assertEqual(ctx.exception.status_code, 409)

        completed_cv = SimpleNamespace(
            id=uuid4(),
            user_id=user.id,
            storage_path="demo://seeded",
            status="completed",
            updated_at=now,
        )
        db = AsyncMock()
        delete_file_mock = MagicMock(return_value=False)

        with (
            patch("app.api.routes.cv.get_user_cv_upload", new=AsyncMock(return_value=completed_cv)),
            patch("app.api.routes.cv.delete_stored_upload", new=delete_file_mock),
        ):
            response = await delete_cv_upload(cv_id=completed_cv.id, db=db, current_user=user)

        db.delete.assert_awaited_once_with(completed_cv)
        db.commit.assert_awaited_once()
        delete_file_mock.assert_called_once_with("demo://seeded")
        self.assertEqual(response.data["id"], str(completed_cv.id))

    async def test_update_current_user_profile_updates_name_and_validates_current_password(self) -> None:
        from app.api.routes.auth import update_current_user
        from app.schemas.auth import UserUpdate

        now = datetime.now(timezone.utc)
        user = SimpleNamespace(
            id=uuid4(),
            email="long@example.com",
            full_name="Old Name",
            hashed_password=get_password_hash("CurrentPass123!"),
            is_active=True,
            created_at=now,
        )
        db = AsyncMock()

        with self.assertRaises(HTTPException) as bad_pw_ctx:
            await update_current_user(
                payload=UserUpdate(current_password="WrongPassword", new_password="NewSecurePassword123!"),
                db=db,
                current_user=user,
            )
        self.assertEqual(bad_pw_ctx.exception.status_code, 400)

        response = await update_current_user(
            payload=UserUpdate(
                full_name="Nguyen Thanh Long",
                current_password="CurrentPass123!",
                new_password="NewSecurePassword123!",
            ),
            db=db,
            current_user=user,
        )
        self.assertEqual(response.data.full_name, "Nguyen Thanh Long")
        self.assertTrue(verify_password("NewSecurePassword123!", user.hashed_password))
        db.commit.assert_awaited_once()

    async def test_demo_login_provisions_isolated_ephemeral_workspace_and_enforces_rate_limit(self) -> None:
        from app.api.routes.auth import clear_demo_rate_limit_state, login_demo_user

        clear_demo_rate_limit_state()
        now = datetime.now(timezone.utc)
        demo_user_1 = SimpleNamespace(
            id=uuid4(),
            email="demo-a1b2c3d4e5@demo.resumeai.app",
            full_name="Alex Rivera (Demo)",
            is_active=True,
            created_at=now,
        )
        demo_user_2 = SimpleNamespace(
            id=uuid4(),
            email="demo-f6e7d8c9b0@demo.resumeai.app",
            full_name="Alex Rivera (Demo)",
            is_active=True,
            created_at=now,
        )
        scope = {
            "type": "http",
            "method": "POST",
            "path": "/api/v1/auth/demo",
            "headers": [],
            "client": ("127.0.0.1", 51234),
        }
        request = Request(scope)

        provision_mock = AsyncMock(side_effect=[demo_user_1, demo_user_2])
        with patch("app.api.routes.auth.provision_ephemeral_demo_workspace", new=provision_mock):
            res_1 = await login_demo_user(request=request, db=AsyncMock())
            res_2 = await login_demo_user(request=request, db=AsyncMock())

        self.assertNotEqual(res_1.data.user.email, res_2.data.user.email)
        self.assertTrue(res_1.data.access_token)

        with patch("app.api.routes.auth._DEMO_RATE_LIMIT_MAX_REQUESTS", 2):
            with self.assertRaises(HTTPException) as rl_ctx:
                await login_demo_user(request=request, db=AsyncMock())
            self.assertEqual(rl_ctx.exception.status_code, 429)
        clear_demo_rate_limit_state()

    async def test_purge_expired_demo_users_deletes_stale_accounts_and_cleans_storage(self) -> None:
        from app.services.demo_seed import purge_expired_demo_users

        stale_cv = SimpleNamespace(storage_path="/app/uploads/demo-1/old.pdf")
        stale_user = SimpleNamespace(
            id=uuid4(),
            email="demo-old1234567@demo.resumeai.app",
            cv_uploads=[stale_cv],
        )
        fake_result = MagicMock()
        fake_result.scalars.return_value.all.return_value = [stale_user]
        db = AsyncMock()
        db.execute = AsyncMock(return_value=fake_result)
        delete_mock = MagicMock(return_value=True)

        with patch("app.services.demo_seed.delete_stored_upload", new=delete_mock):
            purged_count = await purge_expired_demo_users(db)

        self.assertEqual(purged_count, 1)
        db.delete.assert_awaited_once_with(stale_user)
        db.commit.assert_awaited_once()
        delete_mock.assert_called_once_with("/app/uploads/demo-1/old.pdf")

    def test_build_cv_result_read_and_history_read_expose_keywords_ats_checks_and_jd_title(self) -> None:
        now = datetime.now(timezone.utc)
        jd_id = uuid4()
        jd = SimpleNamespace(
            id=jd_id,
            title="Senior Fullstack Engineer",
            description_text="Looking for Python, FastAPI, React, TypeScript, and Kubernetes.",
        )
        analysis = SimpleNamespace(
            id=uuid4(),
            job_description_id=jd_id,
            job_description=jd,
            overall_score=86,
            ai_provider="gemini",
            updated_at=now,
            raw_ai_response={
                "grade": "Very Good",
                "summary": "Strong fullstack alignment.",
                "skill_chart": [{"label": "Technical", "value": 88}],
                "content_quality": [{"label": "Strong", "value": "65%", "tone": "green"}],
                "strengths": ["Strong Python & React delivery"],
                "improvements": ["Add Kubernetes exposure"],
                "matched_keywords": ["Python", "FastAPI", "React", "TypeScript"],
                "missing_keywords": ["Kubernetes"],
                "jd_match_rate": 80,
            },
            category_scores=[SimpleNamespace(category="Skills", score=88, feedback="Excellent")],
            suggestions=[
                SimpleNamespace(
                    category="Add Cloud Orchestration",
                    suggestion_text="Highlight Docker/Kubernetes deployment workflows.",
                    priority="Medium Priority",
                )
            ],
        )
        cv_upload = SimpleNamespace(
            id=uuid4(),
            job_description_id=jd_id,
            job_description=jd,
            filename="Alex_Rivera_CV_v2.pdf",
            file_type="pdf",
            file_size_bytes=8192,
            status="completed",
            failure_reason=None,
            failed_stage=None,
            extracted_text=(
                "Alex Rivera | alex@example.com | +1-555-111-2222 | github.com/alex\n"
                "EXPERIENCE\nBuilt Python FastAPI and React TypeScript services scaling to 50,000+ users and cutting latency by 35%.\n"
                "SKILLS\nPython, FastAPI, React, TypeScript, PostgreSQL, Docker.\n"
                "EDUCATION\nB.S. in Computer Science, 2022. Completed capstone distributed systems research across 4 services."
            ),
            created_at=now - timedelta(hours=1),
            updated_at=now,
            analysis_results=[analysis],
        )

        result_read = build_cv_result_read(cv_upload, analysis)
        self.assertEqual(result_read.job_description_id, jd_id)
        self.assertEqual(result_read.job_description_title, "Senior Fullstack Engineer")
        self.assertEqual(result_read.jd_match_rate, 80)
        self.assertEqual(result_read.matched_keywords, ["Python", "FastAPI", "React", "TypeScript"])
        self.assertEqual(result_read.missing_keywords, ["Kubernetes"])
        self.assertIsNotNone(result_read.extracted_text_preview)
        self.assertEqual(len(result_read.ats_checks), 4)

        history_read = build_cv_history_item_read(cv_upload)
        self.assertEqual(history_read.job_description_title, "Senior Fullstack Engineer")
