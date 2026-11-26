"""Ephemeral Instant Demo workspace provisioning and 24-hour cleanup."""

from __future__ import annotations

import asyncio
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import get_password_hash
from app.models import AnalysisResult, CategoryScore, CvUpload, JobDescription, Suggestion, User
from app.services.ai_response_normalizer import status_from_score
from app.services.keyword_matcher import extract_keyword_alignment
from app.services.storage import delete_stored_upload

DEMO_EMAIL_DOMAIN = "demo.resumeai.app"
DEMO_RETENTION_HOURS = 24

_FULLSTACK_JD_TEXT = (
    "We are seeking a Senior Fullstack Engineer to build and scale customer-facing web applications "
    "and async backend APIs. Requirements: Python, FastAPI, React, TypeScript, PostgreSQL, Redis, "
    "Docker, GitHub Actions, REST API design, System Design, Unit Testing, and AWS."
)

_BACKEND_JD_TEXT = (
    "Hiring a Backend Python Engineer for high-throughput data and workflow services. "
    "Requirements: Python, FastAPI, PostgreSQL, SQLAlchemy, Redis, Docker, Kubernetes, Kafka, "
    "Microservices, CI/CD, and Pytest."
)

_CV_V1_TEXT = (
    "Alex Rivera\n"
    "Email: alex.rivera@example.com | Phone: +1-555-319-4401 | github.com/alexrivera\n\n"
    "SUMMARY\n"
    "Fullstack developer with 3 years of experience building web applications with Python and React.\n\n"
    "EXPERIENCE\n"
    "Fullstack Developer — BrightPath Digital (2023 - Present)\n"
    "- Built internal dashboards and REST API endpoints using Python, FastAPI, and React.\n"
    "- Collaborated with product managers and designers to ship customer onboarding features.\n"
    "- Maintained PostgreSQL tables and assisted with production bug triage across 12,000+ monthly users.\n\n"
    "SKILLS\n"
    "Python, FastAPI, JavaScript, React, PostgreSQL, REST API, Git, HTML, CSS.\n\n"
    "EDUCATION\n"
    "B.S. in Computer Science, State Tech University (2022). Completed software engineering coursework, "
    "database systems lab, and team web development capstone."
)

_CV_V2_TEXT = (
    "Alex Rivera\n"
    "Email: alex.rivera@example.com | Phone: +1-555-319-4401 | github.com/alexrivera | linkedin.com/in/alexrivera\n\n"
    "SUMMARY\n"
    "Senior-leaning Fullstack Engineer with 4+ years of experience shipping React + TypeScript frontends "
    "and async Python FastAPI backends at scale.\n\n"
    "EXPERIENCE\n"
    "Fullstack Software Engineer — BrightPath Digital (2023 - Present)\n"
    "- Architected React + TypeScript client workflows and FastAPI REST API services handling 85,000+ daily requests.\n"
    "- Optimized PostgreSQL indexing and Redis caching layers, cutting p95 API latency by 44%.\n"
    "- Containerized services with Docker and automated Unit Testing + CI pipelines in GitHub Actions, reducing deploy regressions by 60%.\n"
    "- Led System Design reviews for multi-tenant billing and role-based access control across 4 engineering squads.\n\n"
    "SKILLS\n"
    "Python, FastAPI, TypeScript, JavaScript, React, PostgreSQL, Redis, Docker, GitHub Actions, REST API, System Design, Unit Testing, Vitest, Pytest, Git.\n\n"
    "EDUCATION\n"
    "B.S. in Computer Science, State Tech University (2022) — GPA 3.8/4.0."
)

_CV_BACKEND_TEXT = (
    "Alex Rivera\n"
    "Email: alex.rivera@example.com | Phone: +1-555-319-4401 | github.com/alexrivera\n\n"
    "SUMMARY\n"
    "Backend Python Engineer focused on resilient Microservices, async PostgreSQL persistence, and automated CI/CD.\n\n"
    "EXPERIENCE\n"
    "Backend Engineer — BrightPath Digital (2023 - Present)\n"
    "- Designed Python + FastAPI Microservices with SQLAlchemy 2.0 async sessions and PostgreSQL row-level locking for 110,000+ daily jobs.\n"
    "- Implemented Redis rate limiting and idempotency guards, reducing duplicate worker executions by 99.4%.\n"
    "- Packaged worker runtimes with Docker and enforced Pytest integration suites in CI/CD pipelines.\n\n"
    "SKILLS\n"
    "Python, FastAPI, PostgreSQL, SQLAlchemy, Redis, Docker, Microservices, CI/CD, Pytest, REST API, Linux, Git.\n\n"
    "EDUCATION\n"
    "B.S. in Computer Science, State Tech University (2022)."
)


async def purge_expired_demo_users(db: AsyncSession, *, now: datetime | None = None) -> int:
    current_time = now or datetime.now(timezone.utc)
    cutoff = current_time - timedelta(hours=DEMO_RETENTION_HOURS)

    result = await db.execute(
        select(User)
        .options(selectinload(User.cv_uploads))
        .where(
            User.email.like(f"demo-%@{DEMO_EMAIL_DOMAIN}"),
            User.created_at < cutoff,
        )
    )
    expired_users = list(result.scalars().all())
    if not expired_users:
        return 0

    stale_paths = [
        cv.storage_path
        for expired_user in expired_users
        for cv in expired_user.cv_uploads
        if cv.storage_path
    ]
    for expired_user in expired_users:
        await db.delete(expired_user)
    await db.commit()

    for path in stale_paths:
        await asyncio.to_thread(delete_stored_upload, path)

    return len(expired_users)


async def provision_ephemeral_demo_workspace(db: AsyncSession) -> User:
    now = datetime.now(timezone.utc)
    await purge_expired_demo_users(db, now=now)

    demo_user = User(
        email=f"demo-{uuid4().hex[:10]}@{DEMO_EMAIL_DOMAIN}",
        full_name="Alex Rivera (Demo)",
        hashed_password=get_password_hash(secrets.token_urlsafe(24)),
        is_active=True,
    )
    db.add(demo_user)
    await db.flush()

    jd_fullstack = JobDescription(
        user_id=demo_user.id,
        title="Senior Fullstack Engineer (React + FastAPI)",
        description_text=_FULLSTACK_JD_TEXT,
    )
    jd_backend = JobDescription(
        user_id=demo_user.id,
        title="Backend Python Engineer (Distributed Systems)",
        description_text=_BACKEND_JD_TEXT,
    )
    db.add_all([jd_fullstack, jd_backend])
    await db.flush()

    seed_specs = [
        {
            "filename": "Alex_Rivera_Backend_Platform_CV.pdf",
            "jd": jd_backend,
            "resume_text": _CV_BACKEND_TEXT,
            "file_size_bytes": 148_480,
            "created_at": now - timedelta(days=2),
            "overall_score": 85,
            "grade": "Very Good",
            "summary": "Strong Python, FastAPI, PostgreSQL, and Redis service ownership; adding Kubernetes and Kafka production exposure would close the remaining distributed-systems gap.",
            "breakdown": [("Skills", 86), ("Experience", 85), ("Education", 82), ("Resume Format", 86)],
            "skill_chart": [("Technical", 88), ("Leadership", 76), ("Communication", 82), ("Problem Solving", 86)],
            "content_quality": [("Strong", "64%", "green"), ("Good", "26%", "blue"), ("Needs Work", "10%", "orange")],
            "strengths": [
                "Clear async Python, FastAPI, SQLAlchemy, and PostgreSQL production evidence.",
                "Strong reliability metrics including 110,000+ daily jobs and 99.4% duplicate reduction.",
                "Clean single-column structure with machine-readable contact details.",
            ],
            "improvements": [
                "Add Kubernetes deployment or Helm manifest experience for container orchestration.",
                "Highlight event-streaming patterns such as Kafka or queue-backed consumers.",
                "Include team mentorship or cross-service architecture ownership details.",
            ],
            "suggestions": [
                ("Highlight Container Orchestration", "Add Kubernetes or multi-service deployment details alongside existing Docker workflows.", "High Priority"),
                ("Show Event-Driven Messaging", "Reference Kafka, Celery, or async message broker throughput if applicable.", "Medium Priority"),
                ("Expand Architecture Scope", "Note SLA targets and incident-response ownership for backend APIs.", "Low Priority"),
            ],
        },
        {
            "filename": "Alex_Rivera_Fullstack_CV_v1.pdf",
            "jd": jd_fullstack,
            "resume_text": _CV_V1_TEXT,
            "file_size_bytes": 132_096,
            "created_at": now - timedelta(days=1),
            "overall_score": 71,
            "grade": "Good",
            "summary": "Solid Python, FastAPI, and React foundation, but missing TypeScript, Docker, Redis, CI/CD, and quantified latency or delivery outcomes required by the Senior Fullstack target role.",
            "breakdown": [("Skills", 68), ("Experience", 70), ("Education", 78), ("Resume Format", 74)],
            "skill_chart": [("Technical", 70), ("Leadership", 62), ("Communication", 74), ("Problem Solving", 71)],
            "content_quality": [("Strong", "42%", "green"), ("Good", "33%", "blue"), ("Needs Work", "25%", "orange")],
            "strengths": [
                "Core Python, FastAPI, React, and PostgreSQL stack is present.",
                "Clear chronological work history and computer science degree.",
                "Readable section layout compatible with standard ATS parsers.",
            ],
            "improvements": [
                "Missing high-signal target keywords: TypeScript, Redis, Docker, GitHub Actions, Unit Testing, and AWS.",
                "Experience bullets describe responsibilities rather than quantified latency or conversion impact.",
                "No system design or automated testing evidence is cited.",
            ],
            "suggestions": [
                ("Add Missing Stack Keywords", "Incorporate TypeScript, Docker, Redis, and GitHub Actions where supported by your real project work.", "High Priority"),
                ("Quantify Engineering Outcomes", "Add p95 latency, request volume, or release cadence improvements to at least two bullets.", "High Priority"),
                ("Surface Testing & System Design", "Mention Vitest/Pytest suites and architectural ownership to match senior role expectations.", "Medium Priority"),
            ],
        },
        {
            "filename": "Alex_Rivera_Fullstack_CV_v2.pdf",
            "jd": jd_fullstack,
            "resume_text": _CV_V2_TEXT,
            "file_size_bytes": 156_672,
            "created_at": now - timedelta(hours=1),
            "overall_score": 89,
            "grade": "Very Good",
            "summary": "High-impact fullstack revision (+18 pts over v1) demonstrating TypeScript, React, FastAPI, Redis, Docker, GitHub Actions, System Design, and strong latency/reliability metrics; only AWS cloud specifics remain open.",
            "breakdown": [("Skills", 91), ("Experience", 90), ("Education", 84), ("Resume Format", 88)],
            "skill_chart": [("Technical", 92), ("Leadership", 84), ("Communication", 87), ("Problem Solving", 90)],
            "content_quality": [("Strong", "72%", "green"), ("Good", "20%", "blue"), ("Needs Work", "8%", "orange")],
            "strengths": [
                "Strong 92% keyword alignment across React, TypeScript, FastAPI, PostgreSQL, Redis, Docker, and GitHub Actions.",
                "Compelling quantified outcomes: 85,000+ daily requests, 44% p95 latency reduction, and 60% fewer deploy regressions.",
                "Demonstrates senior System Design leadership across 4 engineering squads.",
            ],
            "improvements": [
                "Add explicit AWS cloud infrastructure experience (ECS, S3, RDS, or IAM) to reach 100% JD coverage.",
                "Consider linking a live portfolio deployment or open-source repository.",
                "Specify frontend accessibility or Core Web Vitals metrics alongside API benchmarks.",
            ],
            "suggestions": [
                ("Close the AWS Cloud Gap", "Mention specific AWS services (e.g., ECS, RDS, S3, CloudFront) or cloud deployment topology.", "Medium Priority"),
                ("Add Frontend Performance Metrics", "Pair backend p95 latency wins with Lighthouse or bundle-size improvements.", "Low Priority"),
                ("Link Featured Production System", "Include a concise URL to a flagship live product or GitHub case study.", "Low Priority"),
            ],
        },
    ]

    for spec in seed_specs:
        jd_obj: JobDescription = spec["jd"]
        alignment = extract_keyword_alignment(spec["resume_text"], jd_obj.description_text)
        timestamp: datetime = spec["created_at"]

        cv_upload = CvUpload(
            user_id=demo_user.id,
            job_description_id=jd_obj.id,
            filename=spec["filename"],
            stored_filename=spec["filename"],
            storage_path="demo://seeded",
            storage_key=None,
            storage_url=None,
            file_type="pdf",
            file_size_bytes=spec["file_size_bytes"],
            extracted_text=spec["resume_text"],
            language="en",
            status="completed",
            failure_reason=None,
            failed_stage=None,
            created_at=timestamp,
            updated_at=timestamp,
        )
        db.add(cv_upload)
        await db.flush()

        analysis_result = AnalysisResult(
            cv_upload_id=cv_upload.id,
            job_description_id=jd_obj.id,
            overall_score=spec["overall_score"],
            raw_ai_response={
                "grade": spec["grade"],
                "summary": spec["summary"],
                "strengths": spec["strengths"],
                "improvements": spec["improvements"],
                "skill_chart": [{"label": label, "value": value} for label, value in spec["skill_chart"]],
                "content_quality": [
                    {"label": label, "value": value, "tone": tone}
                    for label, value, tone in spec["content_quality"]
                ],
                "matched_keywords": alignment.matched_keywords,
                "missing_keywords": alignment.missing_keywords,
                "jd_match_rate": alignment.jd_match_rate,
            },
            ai_provider="demo-seeded",
            token_usage=None,
            processing_time_seconds=0.42,
            created_at=timestamp,
            updated_at=timestamp,
        )
        db.add(analysis_result)
        await db.flush()

        for title, score in spec["breakdown"]:
            db.add(
                CategoryScore(
                    analysis_result_id=analysis_result.id,
                    category=title,
                    score=score,
                    feedback=status_from_score(score),
                )
            )

        for title, description, priority in spec["suggestions"]:
            db.add(
                Suggestion(
                    analysis_result_id=analysis_result.id,
                    category=title,
                    priority=priority,
                    suggestion_text=description,
                )
            )

    await db.commit()
    await db.refresh(demo_user)
    return demo_user
