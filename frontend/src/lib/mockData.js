import { Brain, Briefcase, History, Lightbulb } from "lucide-react";

// Static marketing content and interactive sample evaluation showcase (`/result?demo=sample`).

export const homeTrustPills = ["Free to use", "Instant results", "Secure & private"];

export const featureCards = [
  {
    icon: Brain,
    title: "AI Resume Score",
    description: "Get an instant comprehensive score based on industry standards and best practices.",
    accent: "blue",
  },
  {
    icon: Briefcase,
    title: "Job Fit Analysis",
    description: "Analyze how well your skills and experience match current job market demands.",
    accent: "purple",
  },
  {
    icon: Lightbulb,
    title: "Improvement Tips",
    description: "Receive AI-powered suggestions to enhance your resume and stand out to recruiters.",
    accent: "green",
  },
  {
    icon: History,
    title: "History Tracking",
    description: "Track your resume improvements over time with detailed analysis history.",
    accent: "orange",
  },
];

export const sampleReports = [
  {
    id: "fullstack",
    roleLabel: "Fullstack Web Engineer (88/100)",
    targetJd: "Fullstack Engineer — React, TypeScript, Node.js & PostgreSQL",
    data: {
      cv_id: "sample-fullstack",
      filename: "Nguyen_Thanh_Long_Fullstack_CV.pdf",
      analyzed_at: "2026-11-26T09:00:00.000Z",
      analysis_provider: "gemini-2.5-flash (sample)",
      job_description_title: "Fullstack Engineer — React, TypeScript, Node.js & PostgreSQL",
      jd_match_rate: 89,
      matched_keywords: ["React", "TypeScript", "Node.js", "PostgreSQL", "Docker", "REST API", "GitHub Actions", "Vitest"],
      missing_keywords: ["Kubernetes"],
      extracted_text_preview:
        "Nguyen Thanh Long | thanhlongnguyen101105@gmail.com | github.com/longnguyen005\nSUMMARY\nFullstack Web Developer building React + TypeScript workspaces and Node.js / FastAPI backends.\nEXPERIENCE\n- Shipped multi-palette presentation & planning platforms with PostgreSQL/MongoDB and CI pipelines.\nSKILLS\nReact, TypeScript, Node.js, FastAPI, PostgreSQL, Docker, GitHub Actions, Vitest.",
      ats_checks: [
        { label: "Contact Information", status: "pass", detail: "Email and GitHub profile URL detected cleanly." },
        { label: "Standard Section Headings", status: "pass", detail: "Recognized Summary, Experience, Skills, and Education." },
        { label: "Quantified Impact", status: "pass", detail: "Multiple test suite and latency benchmarks detected." },
        { label: "Parser Readability", status: "pass", detail: "Clean single-column text structure with zero OCR artifacts." },
      ],
      overall_score: 88,
      grade: "Excellent",
      summary:
        "Strong fullstack alignment across React/TypeScript workspaces, REST/SSE APIs, and relational database design. Adding production latency and throughput metrics on two project bullets would push this profile into the top 5%.",
      breakdown: [
        { title: "Skills", score: 91, status: "Excellent", tone: "navy" },
        { title: "Experience", score: 86, status: "Excellent", tone: "navy" },
        { title: "Education", score: 85, status: "Excellent", tone: "navy" },
        { title: "Resume Format", score: 90, status: "Excellent", tone: "navy" },
      ],
      skill_chart: [
        { label: "Technical", value: 92 },
        { label: "Leadership", value: 78 },
        { label: "Communication", value: 86 },
        { label: "Problem Solving", value: 90 },
      ],
      content_quality: [
        { label: "Strong", value: "62%", tone: "green" },
        { label: "Good", value: "26%", tone: "blue" },
        { label: "Needs Work", value: "12%", tone: "orange" },
      ],
      strengths: [
        "Direct hands-on match with React, TypeScript, Node.js, PostgreSQL, and Docker.",
        "Demonstrates fault-tolerant engineering (SSE cursor recovery, multi-key rotation, automated Vitest/CI).",
        "Clean single-column ATS hierarchy with scannable technical stack tags.",
      ],
      improvements: [
        "Quantify response-time or bundle-size reductions on customer-facing UI refactors.",
        "State team size or direct module ownership explicitly on collaborative repositories.",
      ],
      suggestions: [
        {
          title: "Quantify Production Performance Gains",
          description:
            "Add concrete before/after metrics (e.g., p95 API latency, CI runtime, or bundle size delta) to your top two project bullets.",
          priority: "High Priority",
          tone: "red",
        },
        {
          title: "Surface Cloud & Deployment Topology",
          description:
            "Mention reverse-proxy routing, database migrations (Alembic/Prisma), and zero-downtime health checks near the top summary.",
          priority: "Medium Priority",
          tone: "yellow",
        },
      ],
    },
  },
  {
    id: "backend",
    roleLabel: "Backend Python / FastAPI (91/100)",
    targetJd: "Backend Systems Engineer — Python, FastAPI, Async SQLAlchemy & Workers",
    data: {
      cv_id: "sample-backend",
      filename: "Senior_Backend_Python_Engineer_CV.pdf",
      analyzed_at: "2026-11-26T09:05:00.000Z",
      analysis_provider: "gemini-2.5-flash (sample)",
      job_description_title: "Backend Systems Engineer — Python, FastAPI, Async SQLAlchemy & Workers",
      jd_match_rate: 92,
      matched_keywords: ["Python", "FastAPI", "PostgreSQL", "SQLAlchemy", "Docker", "Redis", "CI/CD", "Pytest"],
      missing_keywords: ["Kafka"],
      extracted_text_preview:
        "Senior Backend Engineer | backend@example.com | github.com/backend-eng\nEXPERIENCE\n- Designed async FastAPI + SQLAlchemy 2.0 services with SELECT FOR UPDATE locking across 150,000+ daily jobs.\nSKILLS\nPython, FastAPI, PostgreSQL, SQLAlchemy, Redis, Docker, CI/CD, Pytest.",
      ats_checks: [
        { label: "Contact Information", status: "pass", detail: "Email and profile link detected cleanly." },
        { label: "Standard Section Headings", status: "pass", detail: "Standard ATS section hierarchy detected." },
        { label: "Quantified Impact", status: "pass", detail: "Throughput and reliability metrics detected." },
        { label: "Parser Readability", status: "pass", detail: "Clean machine-readable PDF text." },
      ],
      overall_score: 91,
      grade: "Excellent",
      summary:
        "Exceptional backend systems depth with decoupled worker pipelines, row-level PostgreSQL locking, and structured schema validation. Well-tailored for API and distributed data-processing roles.",
      breakdown: [
        { title: "Skills", score: 94, status: "Excellent", tone: "navy" },
        { title: "Experience", score: 90, status: "Excellent", tone: "navy" },
        { title: "Education", score: 88, status: "Excellent", tone: "navy" },
        { title: "Resume Format", score: 89, status: "Excellent", tone: "navy" },
      ],
      skill_chart: [
        { label: "Technical", value: 95 },
        { label: "Leadership", value: 84 },
        { label: "Communication", value: 85 },
        { label: "Problem Solving", value: 93 },
      ],
      content_quality: [
        { label: "Strong", value: "70%", tone: "green" },
        { label: "Good", value: "22%", tone: "blue" },
        { label: "Needs Work", value: "8%", tone: "orange" },
      ],
      strengths: [
        "Clear ownership of async FastAPI services, SQLAlchemy 2.0 migrations, and multi-worker queues.",
        "Highlights idempotency, retry backoff, and OCR fallback engineering.",
        "Strong alignment with backend reliability and observability keywords.",
      ],
      improvements: [
        "Include throughput benchmarks (requests/sec or documents/minute processed).",
        "Add one cross-functional API contract alignment example with frontend consumers.",
      ],
      suggestions: [
        {
          title: "Add Queue Throughput & SLA Metrics",
          description:
            "Specify peak concurrent jobs, p99 worker duration, and dead-letter recovery rates.",
          priority: "Medium Priority",
          tone: "yellow",
        },
        {
          title: "Group Security Controls Together",
          description:
            "Consolidate JWT rotation, OAuth callback hardening, and least-privilege DB roles into a dedicated bullet.",
          priority: "Low Priority",
          tone: "blue",
        },
      ],
    },
  },
  {
    id: "junior",
    roleLabel: "Junior Frontend (Needs Metrics · 68/100)",
    targetJd: "Frontend Developer — React, TypeScript, Testing & Accessibility",
    data: {
      cv_id: "sample-junior",
      filename: "Frontend_Graduate_Resume_Draft.pdf",
      analyzed_at: "2026-11-26T09:10:00.000Z",
      analysis_provider: "gemini-2.5-flash (sample)",
      job_description_title: "Frontend Developer — React, TypeScript, Testing & Accessibility",
      jd_match_rate: 43,
      matched_keywords: ["React", "JavaScript", "CSS"],
      missing_keywords: ["TypeScript", "Vitest", "Playwright", "Unit Testing"],
      extracted_text_preview:
        "Frontend Graduate | grad@example.com\nPROJECTS\n- Responsible for building UI pages in React and CSS for university portal.\nSKILLS\nReact, JavaScript, HTML, CSS.",
      ats_checks: [
        { label: "Contact Information", status: "warn", detail: "Email found, but phone or GitHub/LinkedIn link is missing." },
        { label: "Standard Section Headings", status: "warn", detail: "Add an explicit Experience section alongside Projects." },
        { label: "Quantified Impact", status: "warn", detail: "Fewer than 2 quantified metrics found in bullet points." },
        { label: "Parser Readability", status: "pass", detail: "Selectable plain text extracted." },
      ],
      overall_score: 68,
      grade: "Fair",
      summary:
        "Shows foundational React component experience, but several bullets describe generic responsibilities without outcomes, automated testing, or TypeScript strictness required by the target JD.",
      breakdown: [
        { title: "Skills", score: 70, status: "Good", tone: "navy" },
        { title: "Experience", score: 62, status: "Fair", tone: "navy" },
        { title: "Education", score: 76, status: "Good", tone: "navy" },
        { title: "Resume Format", score: 68, status: "Fair", tone: "navy" },
      ],
      skill_chart: [
        { label: "Technical", value: 71 },
        { label: "Leadership", value: 54 },
        { label: "Communication", value: 69 },
        { label: "Problem Solving", value: 66 },
      ],
      content_quality: [
        { label: "Strong", value: "28%", tone: "green" },
        { label: "Good", value: "34%", tone: "blue" },
        { label: "Needs Work", value: "38%", tone: "orange" },
      ],
      strengths: [
        "Includes live deployed project links and clean educational timeline.",
        "Demonstrates responsive layout fundamentals with modern React hooks.",
      ],
      improvements: [
        "Replace passive 'Responsible for building UI' phrasing with concrete engineering outcomes.",
        "Add TypeScript, unit/component testing (Vitest/Testing Library), and WCAG accessibility evidence.",
        "Standardize date formats across project entries.",
      ],
      suggestions: [
        {
          title: "Add Automated Test & TypeScript Evidence",
          description:
            "The target JD explicitly screens for TypeScript and component testing; highlight test suites and CI checks in your flagship project.",
          priority: "High Priority",
          tone: "red",
        },
        {
          title: "Rewrite Task Lists into Impact Bullets",
          description:
            "Use Action + Technical Mechanism + Result structure instead of listing page names.",
          priority: "High Priority",
          tone: "red",
        },
      ],
    },
  },
];
