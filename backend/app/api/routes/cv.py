from __future__ import annotations

import asyncio
import logging
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db
from app.core.config import settings
from app.db.session import async_session_factory
from app.models import CvUpload, User
from app.schemas.common import APIResponse
from app.schemas.cv_public import (
    CvHistoryItemRead,
    CvReanalyzeRequest,
    CvResultRead,
    CvStatusRead,
    CvUploadRead,
)
from app.services.cv_persistence import (
    build_cv_history_reads,
    build_cv_result_read,
    build_cv_status_read,
    build_cv_upload_read,
)
from app.services.cv_queries import (
    ensure_job_description_owned_by_user,
    get_latest_analysis_result,
    get_user_cv_upload,
    list_user_cv_uploads,
)
from app.services.cv_state import CvStatus, create_cv_upload_record, utc_now
from app.services.inline_pipeline import run_inline_cv_pipeline
from app.services.storage import StorageServiceError, delete_stored_upload, save_upload
from app.services.workflow_trigger import trigger_cv_analysis_workflow_by_id

router = APIRouter()
logger = logging.getLogger(__name__)


@router.post("/upload", response_model=APIResponse[CvUploadRead], status_code=status.HTTP_201_CREATED)
async def upload_cv(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    job_description_id: UUID | None = Form(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[CvUploadRead]:
    if not settings.processing_is_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="n8n processing is enabled but not fully configured.",
        )

    if job_description_id is not None:
        await ensure_job_description_owned_by_user(db, job_description_id, current_user.id)

    try:
        stored_upload = await save_upload(file, str(current_user.id))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except StorageServiceError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    file_type = (file.filename or "").split(".")[-1].lower()
    cv_upload = await create_cv_upload_record(
        db,
        user_id=current_user.id,
        job_description_id=job_description_id,
        filename=file.filename or stored_upload.stored_filename,
        stored_upload=stored_upload,
        file_type=file_type,
    )

    logger.info(
        "event=cv_upload_created cv_upload_id=%s user_id=%s filename=%s file_type=%s file_size_bytes=%s jd_id=%s",
        cv_upload.id,
        current_user.id,
        cv_upload.filename,
        cv_upload.file_type,
        cv_upload.file_size_bytes,
        job_description_id,
    )

    if settings.pipeline_mode == "inline":
        background_tasks.add_task(_trigger_inline_processing, cv_upload.id)
    else:
        background_tasks.add_task(_trigger_n8n_processing, cv_upload.id)

    return APIResponse(
        message="CV uploaded successfully. Analysis has started in the background.",
        data=build_cv_upload_read(cv_upload),
    )


@router.get("", response_model=APIResponse[list[CvHistoryItemRead]])
async def list_cv_uploads(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[list[CvHistoryItemRead]]:
    items = build_cv_history_reads(await list_user_cv_uploads(db, current_user.id))
    return APIResponse(message="CV uploads retrieved successfully.", data=items)


@router.get("/{cv_id}", response_model=APIResponse[CvUploadRead])
async def get_cv_upload(
    cv_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[CvUploadRead]:
    cv_upload = await get_user_cv_upload(db, cv_id, current_user.id)
    if cv_upload is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV upload not found")
    return APIResponse(message="CV upload retrieved successfully.", data=build_cv_upload_read(cv_upload))


@router.get("/{cv_id}/status", response_model=APIResponse[CvStatusRead])
async def get_cv_status(
    cv_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[CvStatusRead]:
    cv_upload = await get_user_cv_upload(db, cv_id, current_user.id)
    if cv_upload is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV upload not found")

    return APIResponse(
        message="CV status retrieved successfully.",
        data=build_cv_status_read(cv_upload),
    )


@router.get("/{cv_id}/result", response_model=APIResponse[CvResultRead])
async def get_cv_result(
    cv_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[CvResultRead]:
    cv_upload = await get_user_cv_upload(db, cv_id, current_user.id, include_analysis_details=True)
    if cv_upload is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV upload not found")

    if cv_upload.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=cv_upload.failure_reason or "CV analysis is not completed yet",
        )

    analysis_result = get_latest_analysis_result(cv_upload)
    if analysis_result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV analysis result not found")

    return APIResponse(
        message="CV result retrieved successfully.",
        data=build_cv_result_read(cv_upload, analysis_result),
    )


@router.post("/{cv_id}/reanalyze", response_model=APIResponse[CvUploadRead], status_code=status.HTTP_202_ACCEPTED)
async def reanalyze_cv(
    cv_id: UUID,
    background_tasks: BackgroundTasks,
    payload: CvReanalyzeRequest | None = Body(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[CvUploadRead]:
    if not settings.processing_is_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="n8n processing is enabled but not fully configured.",
        )

    cv_upload = await get_user_cv_upload(db, cv_id, current_user.id, for_update=True)
    if cv_upload is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV upload not found")

    if _is_actively_processing(cv_upload):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="CV analysis is currently in progress. Please wait for it to finish.",
        )

    if payload is not None:
        if payload.clear_job_description:
            cv_upload.job_description_id = None
        elif payload.job_description_id is not None:
            await ensure_job_description_owned_by_user(db, payload.job_description_id, current_user.id)
            cv_upload.job_description_id = payload.job_description_id

    cv_upload.status = CvStatus.PENDING
    cv_upload.failure_reason = None
    cv_upload.failed_stage = None
    cv_upload.updated_at = utc_now()
    await db.commit()
    await db.refresh(cv_upload)

    if settings.pipeline_mode == "inline":
        background_tasks.add_task(_trigger_inline_processing, cv_upload.id)
    else:
        background_tasks.add_task(_trigger_n8n_processing, cv_upload.id)

    return APIResponse(
        message="CV re-analysis has started in the background.",
        data=build_cv_upload_read(cv_upload),
    )


@router.delete("/{cv_id}", response_model=APIResponse[dict[str, str]])
async def delete_cv_upload(
    cv_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> APIResponse[dict[str, str]]:
    cv_upload = await get_user_cv_upload(db, cv_id, current_user.id, for_update=True)
    if cv_upload is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CV upload not found")

    if _is_actively_processing(cv_upload):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a CV while analysis is actively in progress.",
        )

    deleted_id = str(cv_upload.id)
    storage_path = getattr(cv_upload, "storage_path", None)
    await db.delete(cv_upload)
    await db.commit()
    await asyncio.to_thread(delete_stored_upload, storage_path)

    return APIResponse(
        message="CV deleted successfully.",
        data={"id": deleted_id},
    )


def _is_actively_processing(cv_upload: CvUpload) -> bool:
    if cv_upload.status != CvStatus.PROCESSING:
        return False
    updated_at = getattr(cv_upload, "updated_at", None)
    if updated_at is None:
        return True
    age_seconds = max((utc_now() - updated_at).total_seconds(), 0)
    return age_seconds < settings.n8n_processing_claim_ttl_seconds


async def _trigger_n8n_processing(cv_upload_id: UUID) -> None:
    async with async_session_factory() as db:
        await trigger_cv_analysis_workflow_by_id(db, cv_upload_id)


async def _trigger_inline_processing(cv_upload_id: UUID) -> None:
    async with async_session_factory() as db:
        await run_inline_cv_pipeline(db, cv_upload_id)
