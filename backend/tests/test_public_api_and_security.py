from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

from starlette.requests import Request

from app.api.routes.auth import oauth_callback
from app.api.routes.cv import upload_cv
from app.core.config import Settings
from app.schemas.cv_public import CvUploadRead
from app.services.cv_extraction import extract_cv_text
from app.services.cv_state import CLAIM_STATUS_CLAIMED, claim_cv_processing


class PublicApiAndSecurityTests(IsolatedAsyncioTestCase):
    def test_public_cv_upload_read_redacts_internal_storage_paths(self) -> None:
        now = datetime.now(timezone.utc)
        record = SimpleNamespace(
            id=uuid4(),
            job_description_id=None,
            filename="candidate_resume.pdf",
            stored_filename="uuid_internal_file.pdf",
            storage_path="/app/uploads/user-1/uuid_internal_file.pdf",
            storage_key="uploads/user-1/uuid_internal_file.pdf",
            storage_url=None,
            file_type="pdf",
            file_size_bytes=4096,
            language="en",
            status="pending",
            failure_reason=None,
            failed_stage=None,
            created_at=now,
            updated_at=now,
        )

        serialized = CvUploadRead.model_validate(record).model_dump()
        self.assertEqual(serialized["filename"], "candidate_resume.pdf")
        self.assertNotIn("storage_path", serialized)
        self.assertNotIn("stored_filename", serialized)
        self.assertNotIn("storage_key", serialized)

    async def test_claim_cv_processing_requests_row_lock_for_update(self) -> None:
        cv_upload_id = uuid4()
        db = AsyncMock()
        cv_upload = SimpleNamespace(
            id=cv_upload_id,
            status="pending",
            failure_reason=None,
            failed_stage=None,
            updated_at=datetime.now(timezone.utc),
            analysis_results=[],
        )
        loader = AsyncMock(return_value=cv_upload)

        with patch("app.services.cv_state.load_cv_with_job_description", new=loader):
            claimed, status = await claim_cv_processing(db, cv_upload_id)

        self.assertIs(claimed, cv_upload)
        self.assertEqual(status, CLAIM_STATUS_CLAIMED)
        loader.assert_awaited_once_with(db, cv_upload_id, for_update=True)

    async def test_extract_cv_text_offloads_blocking_parser_to_thread(self) -> None:
        cv_upload_id = uuid4()
        db = AsyncMock()
        cv_upload = SimpleNamespace(
            id=cv_upload_id,
            storage_path="/app/uploads/scan.pdf",
            file_type="pdf",
            status="pending",
            failure_reason=None,
            failed_stage=None,
            updated_at=None,
            extracted_text=None,
            job_description=None,
            analysis_results=[],
        )

        to_thread_mock = AsyncMock(return_value="Extracted OCR resume text")
        with (
            patch(
                "app.services.cv_extraction.load_cv_with_job_description",
                new=AsyncMock(return_value=cv_upload),
            ),
            patch("app.services.cv_extraction.asyncio.to_thread", new=to_thread_mock),
        ):
            _, text = await extract_cv_text(db, cv_upload_id)

        self.assertEqual(text, "Extracted OCR resume text")
        to_thread_mock.assert_awaited_once()

    async def test_oauth_callback_delivers_access_token_in_url_fragment_not_query(self) -> None:
        fake_client = MagicMock()
        fake_client.authorize_access_token = AsyncMock(
            return_value={"userinfo": {"email": "dev@example.com", "name": "Dev User"}}
        )
        fake_user = SimpleNamespace(id=uuid4(), email="dev@example.com", full_name="Dev User")
        scope = {"type": "http", "method": "GET", "path": "/api/v1/auth/oauth/google/callback", "headers": []}
        request = Request(scope)

        with (
            patch("app.api.routes.auth.get_oauth_client", return_value=fake_client),
            patch("app.api.routes.auth._get_or_create_oauth_user", new=AsyncMock(return_value=fake_user)),
            patch("app.api.routes.auth.create_access_token", return_value="jwt-secret-token"),
        ):
            response = await oauth_callback("google", request, db=AsyncMock())

        location = response.headers["location"]
        self.assertIn("#access_token=jwt-secret-token", location)
        self.assertNotIn("?access_token=", location)

    async def test_inline_pipeline_mode_accepts_upload_without_n8n_and_schedules_inline_runner(self) -> None:
        inline_settings = Settings(
            pipeline_mode="inline",
            n8n_webhook_url="",
            n8n_internal_shared_secret="",
        )
        self.assertTrue(inline_settings.processing_is_configured)

        now = datetime.now(timezone.utc)
        cv_record = SimpleNamespace(
            id=uuid4(),
            job_description_id=None,
            filename="long_cv.pdf",
            stored_filename="stored.pdf",
            storage_path="/tmp/stored.pdf",
            storage_key=None,
            storage_url=None,
            file_type="pdf",
            file_size_bytes=2048,
            language="en",
            status="pending",
            failure_reason=None,
            failed_stage=None,
            created_at=now,
            updated_at=now,
        )
        bg_tasks = MagicMock()
        fake_file = MagicMock()
        fake_file.filename = "long_cv.pdf"
        stored = SimpleNamespace(
            stored_filename="stored.pdf",
            storage_path="/tmp/stored.pdf",
            storage_key=None,
            storage_url=None,
            file_size_bytes=2048,
        )
        user = SimpleNamespace(id=uuid4())

        with (
            patch("app.api.routes.cv.settings", inline_settings),
            patch("app.api.routes.cv.save_upload", new=AsyncMock(return_value=stored)),
            patch("app.api.routes.cv.create_cv_upload_record", new=AsyncMock(return_value=cv_record)),
        ):
            response = await upload_cv(
                background_tasks=bg_tasks,
                file=fake_file,
                job_description_id=None,
                db=AsyncMock(),
                current_user=user,
            )

        self.assertEqual(response.data.filename, "long_cv.pdf")
        bg_tasks.add_task.assert_called_once()

    async def test_run_inline_cv_pipeline_completes_with_deterministic_fallback_when_enabled(self) -> None:
        from app.services.inline_pipeline import run_inline_cv_pipeline
        from app.services.resume_analyzer import LiveAIUnavailableError

        cv_id = uuid4()
        db = AsyncMock()
        claimed_cv = SimpleNamespace(
            id=cv_id,
            job_description=SimpleNamespace(description_text="Python FastAPI PostgreSQL engineer"),
        )
        resume_body = (
            "Nguyen Thanh Long\nEmail: long@example.com\nPhone: 0901234567\n"
            "Skills: Python, FastAPI, PostgreSQL, Docker, React\n"
            "Experience: Built async REST APIs and worker pipelines in 2025.\n"
            "Education: B.S. in Computer Science 2023"
        )
        save_mock = AsyncMock()

        with (
            patch(
                "app.services.inline_pipeline.claim_cv_processing",
                new=AsyncMock(return_value=(claimed_cv, CLAIM_STATUS_CLAIMED)),
            ),
            patch(
                "app.services.inline_pipeline.extract_cv_text",
                new=AsyncMock(return_value=(claimed_cv, resume_body)),
            ),
            patch(
                "app.services.inline_pipeline.validate_extracted_cv_text",
                new=AsyncMock(return_value=(claimed_cv, resume_body)),
            ),
            patch(
                "app.services.inline_pipeline.analyze_resume_payload",
                new=AsyncMock(side_effect=LiveAIUnavailableError("No live key")),
            ),
            patch("app.services.inline_pipeline.settings.ai_allow_deterministic_fallback", new=True),
            patch("app.services.inline_pipeline.save_analysis_result", new=save_mock),
        ):
            completed = await run_inline_cv_pipeline(db, cv_id)

        self.assertTrue(completed)
        save_mock.assert_awaited_once()
        self.assertEqual(save_mock.await_args.kwargs["provider_name"], "deterministic-fallback")
        self.assertGreaterEqual(save_mock.await_args.kwargs["analysis_payload"].overall_score, 60)

    def test_live_provider_configuration_rejects_placeholder_api_keys(self) -> None:
        from app.services.resume_analyzer import _is_provider_configured

        self.assertFalse(
            _is_provider_configured(
                "https://generativelanguage.googleapis.com/v1beta/openai",
                "replace-with-your-provider-api-key",
                "gemini-2.5-flash",
            )
        )
        self.assertFalse(
            _is_provider_configured(
                "https://generativelanguage.googleapis.com/v1beta/openai",
                "change-me",
                "gemini-2.5-flash",
            )
        )
        self.assertTrue(
            _is_provider_configured(
                "https://generativelanguage.googleapis.com/v1beta/openai",
                "AIzaSyRealKeyExample123456",
                "gemini-2.5-flash",
            )
        )

    async def test_run_inline_cv_pipeline_rolls_back_session_before_marking_failed_on_save_error(self) -> None:
        from app.services.inline_pipeline import run_inline_cv_pipeline

        cv_id = uuid4()
        db = AsyncMock()
        claimed_cv = SimpleNamespace(id=cv_id, job_description=None)
        resume_body = (
            "Nguyen Thanh Long\nEmail: long@example.com\nPhone: 0901234567\n"
            "Skills: Python, FastAPI\nExperience: Backend Developer 2025\nEducation: BSc CS"
        )
        mark_failed_mock = AsyncMock()

        with (
            patch(
                "app.services.inline_pipeline.claim_cv_processing",
                new=AsyncMock(return_value=(claimed_cv, CLAIM_STATUS_CLAIMED)),
            ),
            patch(
                "app.services.inline_pipeline.extract_cv_text",
                new=AsyncMock(return_value=(claimed_cv, resume_body)),
            ),
            patch(
                "app.services.inline_pipeline.validate_extracted_cv_text",
                new=AsyncMock(return_value=(claimed_cv, resume_body)),
            ),
            patch("app.services.inline_pipeline.settings.ai_allow_deterministic_fallback", new=True),
            patch(
                "app.services.inline_pipeline.save_analysis_result",
                new=AsyncMock(side_effect=RuntimeError("DB flush error")),
            ),
            patch("app.services.inline_pipeline.mark_cv_failed", new=mark_failed_mock),
        ):
            result = await run_inline_cv_pipeline(db, cv_id)

        self.assertFalse(result)
        db.rollback.assert_awaited()
        mark_failed_mock.assert_awaited_once()


