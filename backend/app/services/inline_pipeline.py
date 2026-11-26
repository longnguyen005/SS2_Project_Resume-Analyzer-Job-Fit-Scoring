"""In-process async CV analysis pipeline (`PIPELINE_MODE=inline`).

Executes the exact same staged contracts (`claim -> extract -> validate -> analyze -> save`)
directly inside the FastAPI backend background task so developers and lightweight deployments
can run end-to-end resume scoring without a separate 4-container n8n + worker cluster.
"""

from __future__ import annotations

import logging
from time import perf_counter
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.services.cv_analysis import analyze_resume_payload
from app.services.cv_extraction import extract_cv_text, validate_extracted_cv_text
from app.services.cv_persistence import save_analysis_result
from app.services.cv_state import (
    CLAIM_STATUS_CLAIMED,
    FAILED_STAGE_ANALYZE,
    FAILED_STAGE_COMPLETE,
    FAILED_STAGE_EXTRACT,
    claim_cv_processing,
    mark_cv_failed,
)
from app.services.legacy.mock_analyzer import build_mock_resume_analysis
from app.services.resume_analyzer import LiveAIUnavailableError

logger = logging.getLogger(__name__)


async def run_inline_cv_pipeline(db: AsyncSession, cv_upload_id: UUID) -> bool:
    cv_upload, claim_status = await claim_cv_processing(db, cv_upload_id)
    if cv_upload is None or claim_status != CLAIM_STATUS_CLAIMED:
        logger.info(
            "event=inline_pipeline_skipped cv_upload_id=%s claim_status=%s",
            cv_upload_id,
            claim_status,
        )
        return False

    try:
        _, raw_text = await extract_cv_text(db, cv_upload_id)
        validated_cv, resume_text = await validate_extracted_cv_text(db, cv_upload_id, raw_text)
    except HTTPException:
        return False
    except Exception as exc:
        logger.exception("event=inline_extract_unexpected_error cv_upload_id=%s", cv_upload_id)
        await db.rollback()
        await mark_cv_failed(db, cv_upload_id, str(exc), failed_stage=FAILED_STAGE_EXTRACT)
        return False

    jd_text = (
        validated_cv.job_description.description_text
        if getattr(validated_cv, "job_description", None) is not None
        else None
    )
    # Close any open read transaction before external LLM HTTP I/O so pooled DB connections
    # are never held `idle in transaction` across provider retries/timeouts.
    await db.commit()

    try:
        analysis_result = await analyze_resume_payload(resume_text, jd_text)
        payload = analysis_result.analysis_payload
        provider_name = analysis_result.provider_name
        elapsed = analysis_result.processing_time_seconds
    except LiveAIUnavailableError as exc:
        if settings.ai_allow_deterministic_fallback:
            started_at = perf_counter()
            payload = build_mock_resume_analysis(resume_text, jd_text)
            provider_name = "deterministic-fallback"
            elapsed = round(perf_counter() - started_at, 3)
            logger.info(
                "event=inline_pipeline_deterministic_fallback cv_upload_id=%s score=%s",
                cv_upload_id,
                payload.overall_score,
            )
        else:
            await db.rollback()
            await mark_cv_failed(db, cv_upload_id, str(exc), failed_stage=FAILED_STAGE_ANALYZE)
            return False
    except Exception as exc:
        logger.exception("event=inline_analyze_unexpected_error cv_upload_id=%s", cv_upload_id)
        await db.rollback()
        await mark_cv_failed(db, cv_upload_id, str(exc), failed_stage=FAILED_STAGE_ANALYZE)
        return False

    try:
        await save_analysis_result(
            db=db,
            cv_upload_id=cv_upload_id,
            analysis_payload=payload,
            provider_name=provider_name,
            processing_time_seconds=elapsed,
        )
    except Exception:
        logger.exception("event=inline_complete_unexpected_error cv_upload_id=%s", cv_upload_id)
        await db.rollback()
        await mark_cv_failed(
            db,
            cv_upload_id,
            "Could not save the analysis result. Please try again.",
            failed_stage=FAILED_STAGE_COMPLETE,
        )
        return False

    logger.info(
        "event=inline_pipeline_completed cv_upload_id=%s provider=%s duration_s=%s",
        cv_upload_id,
        provider_name,
        elapsed,
    )
    return True
