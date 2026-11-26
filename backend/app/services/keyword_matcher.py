"""Deterministic ATS keyword alignment and resume parser diagnostics.

This pure module verifies every reported keyword against ``resume_text`` so LLM
hallucinations can never appear inside ``matched_keywords``.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

CANONICAL_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Python", ("python",)),
    ("FastAPI", ("fastapi", "fast api")),
    ("Django", ("django",)),
    ("Flask", ("flask",)),
    ("JavaScript", ("javascript", "ecmascript")),
    ("TypeScript", ("typescript",)),
    ("React", ("react", "react.js", "reactjs")),
    ("Next.js", ("next.js", "nextjs")),
    ("Vue", ("vue", "vue.js", "vuejs")),
    ("Angular", ("angular",)),
    ("Node.js", ("node.js", "nodejs", "node js")),
    ("Express", ("express", "express.js", "expressjs")),
    ("PostgreSQL", ("postgresql", "postgres", "psql")),
    ("MySQL", ("mysql",)),
    ("MongoDB", ("mongodb", "mongo")),
    ("Redis", ("redis",)),
    ("SQLAlchemy", ("sqlalchemy",)),
    ("Alembic", ("alembic",)),
    ("GraphQL", ("graphql",)),
    ("REST API", ("rest api", "rest apis", "restful api", "restful apis")),
    ("gRPC", ("grpc",)),
    ("WebSockets", ("websockets", "websocket")),
    ("Docker", ("docker",)),
    ("Kubernetes", ("kubernetes", "k8s")),
    ("Terraform", ("terraform",)),
    ("AWS", ("aws", "amazon web services")),
    ("GCP", ("gcp", "google cloud")),
    ("Azure", ("azure",)),
    ("CI/CD", ("ci/cd", "ci cd", "continuous integration", "continuous delivery")),
    ("GitHub Actions", ("github actions", "github action")),
    ("Git", ("git",)),
    ("Linux", ("linux",)),
    ("Nginx", ("nginx",)),
    ("Microservices", ("microservices", "microservice")),
    ("System Design", ("system design", "distributed systems")),
    ("Kafka", ("kafka",)),
    ("RabbitMQ", ("rabbitmq",)),
    ("Celery", ("celery",)),
    ("OAuth 2.0", ("oauth 2.0", "oauth2", "oauth")),
    ("JWT", ("jwt", "json web token", "json web tokens")),
    ("Tailwind CSS", ("tailwind css", "tailwindcss", "tailwind")),
    ("HTML", ("html", "html5")),
    ("CSS", ("css", "css3")),
    ("SQL", ("sql",)),
    ("Java", ("java",)),
    ("Spring Boot", ("spring boot",)),
    ("Golang", ("golang",)),
    ("C#", ("c#", "csharp")),
    (".NET", (".net", "dotnet", "asp.net")),
    ("C++", ("c++",)),
    ("Unit Testing", ("unit testing", "unit tests", "unit test")),
    ("Pytest", ("pytest",)),
    ("Vitest", ("vitest",)),
    ("Jest", ("jest",)),
    ("Playwright", ("playwright",)),
    ("Cypress", ("cypress",)),
    ("TDD", ("tdd", "test-driven development", "test driven development")),
    ("Agile", ("agile", "scrum")),
    ("OpenAI", ("openai",)),
    ("LLM", ("llm", "llms", "large language model", "large language models")),
    ("OCR", ("ocr", "tesseract")),
)

_ALIAS_TO_CANONICAL: dict[str, tuple[str, tuple[str, ...]]] = {}
for _canonical, _aliases in CANONICAL_KEYWORDS:
    _ALIAS_TO_CANONICAL[_canonical.lower()] = (_canonical, _aliases)
    for _alias in _aliases:
        _ALIAS_TO_CANONICAL[_alias.lower()] = (_canonical, _aliases)

_FALLBACK_STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "you",
        "our",
        "are",
        "will",
        "have",
        "from",
        "that",
        "this",
        "your",
        "role",
        "team",
        "work",
        "years",
        "year",
        "experience",
        "looking",
        "hiring",
        "senior",
        "junior",
        "engineer",
        "developer",
        "software",
        "fullstack",
        "full-stack",
        "backend",
        "frontend",
        "strong",
        "build",
        "building",
        "ability",
        "using",
        "plus",
        "nice",
        "must",
        "requirements",
        "responsibilities",
        "preferred",
        "qualifications",
        "seeking",
        "skilled",
        "built",
        "remote",
        "hybrid",
        "location",
        "about",
        "company",
        "candidate",
        "bachelor",
        "master",
        "computer",
        "science",
        "university",
        "english",
        "bonus",
        "minimum",
        "join",
        "apply",
        "working",
        "collaborate",
        "design",
        "develop",
        "maintain",
        "ensure",
        "deliver",
        "optimize",
        "scale",
        "support",
        "manage",
        "lead",
        "partner",
        "drive",
    }
)

_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")
_PROFILE_LINK_RE = re.compile(r"(?:linkedin\.com/|github\.com/|gitlab\.com/|portfolio)", re.IGNORECASE)
_METRIC_RE = re.compile(
    r"(?:\b\d+(?:\.\d+)?\s*%|\$\s*\d+|\b\d[\d,]*\+\s*[A-Za-z]+|\b\d+(?:\.\d+)?x\b|"
    r"\b(?:reduced|increased|improved|cut|scaled|serving|handling|saved|grew)\b[^.\n]{0,40}\b\d+)",
    re.IGNORECASE,
)
_SECTION_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("Experience", re.compile(r"\b(?:experience|employment|work history)\b", re.IGNORECASE)),
    ("Skills", re.compile(r"\b(?:skills|technologies|tech stack|competencies)\b", re.IGNORECASE)),
    ("Education", re.compile(r"\b(?:education|academic|university|b\.?s\.?|bachelor|master)\b", re.IGNORECASE)),
    ("Projects / Summary", re.compile(r"\b(?:projects|summary|profile|objective|certifications)\b", re.IGNORECASE)),
)


@dataclass(slots=True)
class KeywordAlignment:
    matched_keywords: list[str]
    missing_keywords: list[str]
    jd_match_rate: int | None


def canonicalize_keyword(raw_keyword: str) -> tuple[str, tuple[str, ...]]:
    cleaned = " ".join(str(raw_keyword or "").strip().split())
    if not cleaned:
        return "", ()
    mapped = _ALIAS_TO_CANONICAL.get(cleaned.lower())
    if mapped is not None:
        return mapped
    return cleaned, (cleaned.lower(),)


def _contains_alias(text: str, alias: str) -> bool:
    if not text or not alias:
        return False
    pattern = re.compile(rf"(?<![A-Za-z0-9]){re.escape(alias)}(?![A-Za-z0-9])", re.IGNORECASE)
    return bool(pattern.search(text))


def text_contains_keyword(text: str, raw_keyword: str) -> bool:
    _, aliases = canonicalize_keyword(raw_keyword)
    if not aliases:
        return False
    return any(_contains_alias(text, alias) for alias in aliases)


def extract_keyword_alignment(
    resume_text: str,
    job_description_text: str | None = None,
    llm_matched: list[str] | None = None,
    llm_missing: list[str] | None = None,
) -> KeywordAlignment:
    clean_resume = resume_text or ""
    clean_jd = (job_description_text or "").strip()

    if not clean_jd:
        detected: list[str] = []
        seen: set[str] = set()
        for canonical, aliases in CANONICAL_KEYWORDS:
            if canonical.lower() not in seen and any(_contains_alias(clean_resume, alias) for alias in aliases):
                seen.add(canonical.lower())
                detected.append(canonical)
        for item in llm_matched or []:
            canonical, aliases = canonicalize_keyword(item)
            if canonical and canonical.lower() not in seen and any(_contains_alias(clean_resume, a) for a in aliases):
                seen.add(canonical.lower())
                detected.append(canonical)
        return KeywordAlignment(
            matched_keywords=detected[:12],
            missing_keywords=[],
            jd_match_rate=None,
        )

    candidates: list[tuple[str, tuple[str, ...]]] = []
    seen_targets: set[str] = set()

    for canonical, aliases in CANONICAL_KEYWORDS:
        if any(_contains_alias(clean_jd, alias) for alias in aliases):
            seen_targets.add(canonical.lower())
            candidates.append((canonical, aliases))

    for raw_item in [*(llm_matched or []), *(llm_missing or [])]:
        canonical, aliases = canonicalize_keyword(raw_item)
        if not canonical or canonical.lower() in seen_targets:
            continue
        if any(_contains_alias(clean_jd, alias) for alias in aliases):
            seen_targets.add(canonical.lower())
            candidates.append((canonical, aliases))

    if len(candidates) < 12:
        for token_match in re.finditer(r"\b[A-Z][A-Za-z0-9+#./-]{2,20}\b", clean_jd):
            token = token_match.group(0).rstrip(".,;:")
            lowered = token.lower()
            if lowered in _FALLBACK_STOPWORDS or lowered in seen_targets:
                continue
            canonical, aliases = canonicalize_keyword(token)
            if canonical and canonical.lower() not in seen_targets:
                seen_targets.add(canonical.lower())
                candidates.append((canonical, aliases))
            if len(candidates) >= 16:
                break

    capped_candidates = candidates[:20]
    matched: list[str] = []
    missing: list[str] = []
    for canonical, aliases in capped_candidates:
        if any(_contains_alias(clean_resume, alias) for alias in aliases):
            matched.append(canonical)
        else:
            missing.append(canonical)

    total = len(matched) + len(missing)
    match_rate = round((len(matched) / total) * 100) if total > 0 else None

    return KeywordAlignment(
        matched_keywords=matched,
        missing_keywords=missing,
        jd_match_rate=match_rate,
    )


def evaluate_ats_checks(resume_text: str, filename: str = "") -> list[dict[str, str]]:
    text = (resume_text or "").strip()
    words = [token for token in text.split() if token.strip()]
    word_count = len(words)

    has_email = bool(_EMAIL_RE.search(text))
    has_phone_or_link = bool(_PHONE_RE.search(text) or _PROFILE_LINK_RE.search(text))
    if has_email and has_phone_or_link:
        contact_check = {
            "label": "Contact Information",
            "status": "pass",
            "detail": "Email and direct phone or profile link detected cleanly.",
        }
    else:
        missing_bits = []
        if not has_email:
            missing_bits.append("email address")
        if not has_phone_or_link:
            missing_bits.append("phone or GitHub/LinkedIn URL")
        contact_check = {
            "label": "Contact Information",
            "status": "warn",
            "detail": f"Missing machine-readable {' and '.join(missing_bits)} in plain text.",
        }

    found_sections = [name for name, pattern in _SECTION_PATTERNS if pattern.search(text)]
    if len(found_sections) >= 3:
        section_check = {
            "label": "Standard Section Headings",
            "status": "pass",
            "detail": f"Recognized standard ATS headings ({', '.join(found_sections)}).",
        }
    else:
        section_check = {
            "label": "Standard Section Headings",
            "status": "warn",
            "detail": "Use explicit Experience, Skills, and Education headings so ATS parsers segment roles accurately.",
        }

    metric_hits = _METRIC_RE.findall(text)
    if len(metric_hits) >= 2:
        metric_check = {
            "label": "Quantified Impact",
            "status": "pass",
            "detail": f"Detected {len(metric_hits)} measurable impact signals (%, scale, or outcome metrics).",
        }
    else:
        metric_check = {
            "label": "Quantified Impact",
            "status": "warn",
            "detail": "Fewer than 2 quantified metrics found; add percentages, latency, users, or delivery numbers.",
        }

    has_garbled_chars = "\ufffd" in text
    if word_count >= 80 and not has_garbled_chars:
        ext = filename.rsplit(".", 1)[-1].upper() if "." in filename else "Document"
        readability_check = {
            "label": "Parser Readability",
            "status": "pass",
            "detail": f"Extracted {word_count} clean words from {ext} with zero garbled character artifacts.",
        }
    else:
        readability_check = {
            "label": "Parser Readability",
            "status": "warn",
            "detail": f"Only {word_count} clean words extracted; avoid multi-column tables or image-only text.",
        }

    return [contact_check, section_check, metric_check, readability_check]
