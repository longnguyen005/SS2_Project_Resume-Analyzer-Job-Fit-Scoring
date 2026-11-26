from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CvUploadRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_description_id: UUID | None
    filename: str
    storage_url: str | None = None
    file_type: str
    file_size_bytes: int
    language: str | None = None
    status: str
    failure_reason: str | None = None
    failed_stage: str | None = None
    created_at: datetime
    updated_at: datetime


class CvHistoryAnalysisSummaryRead(BaseModel):
    overall_score: int | None
    grade: str | None
    analyzed_at: datetime | None
    analysis_provider: str | None = None
    jd_match_rate: int | None = None


class CvHistoryItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_description_id: UUID | None
    job_description_title: str | None = None
    filename: str
    file_type: str
    file_size_bytes: int
    status: str
    failure_reason: str | None = None
    failed_stage: str | None = None
    created_at: datetime
    updated_at: datetime
    analysis_summary: CvHistoryAnalysisSummaryRead | None = None


class CvReanalyzeRequest(BaseModel):
    job_description_id: UUID | None = None
    clear_job_description: bool = False


class CvStatusRead(BaseModel):
    id: UUID
    status: str
    failure_reason: str | None = None
    failed_stage: str | None = None
    updated_at: datetime


class CvResultBreakdownItem(BaseModel):
    title: str
    score: int
    status: str
    tone: str


class CvResultChartBar(BaseModel):
    label: str
    value: int


class CvResultLegendItem(BaseModel):
    label: str
    value: str
    tone: str


class CvResultSuggestion(BaseModel):
    title: str
    description: str
    priority: str
    tone: str


class CvAtsCheckItem(BaseModel):
    label: str
    status: Literal["pass", "warn"]
    detail: str


class CvResultRead(BaseModel):
    cv_id: UUID
    filename: str
    analyzed_at: datetime
    analysis_provider: str | None = None
    job_description_id: UUID | None = None
    job_description_title: str | None = None
    jd_match_rate: int | None = None
    matched_keywords: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    extracted_text_preview: str | None = None
    ats_checks: list[CvAtsCheckItem] = Field(default_factory=list)
    overall_score: int
    grade: str
    summary: str
    breakdown: list[CvResultBreakdownItem]
    skill_chart: list[CvResultChartBar]
    content_quality: list[CvResultLegendItem]
    strengths: list[str]
    improvements: list[str]
    suggestions: list[CvResultSuggestion]
