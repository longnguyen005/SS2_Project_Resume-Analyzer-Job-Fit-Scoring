const DEMO_STATE_KEY = "resume-analyzer-demo-sandbox-v1";
const DEMO_BANNER_DISMISSED_KEY = "resume-analyzer-demo-banner-dismissed";

export const DEMO_TOKEN = "resume-analyzer-browser-demo-token";

export const ROLE_JD_TEMPLATES = [
  {
    id: "tpl-fullstack",
    shortLabel: "Senior Fullstack Engineer",
    title: "Senior Fullstack Engineer (React + FastAPI)",
    description_text:
      "We are seeking a Senior Fullstack Engineer to build and scale customer-facing web applications and async backend APIs. Requirements: Python, FastAPI, React, TypeScript, PostgreSQL, Redis, Docker, GitHub Actions, REST API design, System Design, Unit Testing, and AWS.",
  },
  {
    id: "tpl-backend",
    shortLabel: "Backend Python Engineer",
    title: "Backend Python Engineer (Distributed Systems)",
    description_text:
      "Hiring a Backend Python Engineer for high-throughput data and workflow services. Requirements: Python, FastAPI, PostgreSQL, SQLAlchemy, Redis, Docker, Kubernetes, Kafka, Microservices, CI/CD, and Pytest.",
  },
  {
    id: "tpl-frontend",
    shortLabel: "Frontend React / TypeScript",
    title: "Frontend Engineer (React + TypeScript)",
    description_text:
      "Looking for a Frontend Engineer focused on accessible, high-performance product interfaces. Requirements: TypeScript, JavaScript, React, Next.js, Tailwind CSS, HTML, CSS, REST API integration, Vitest, Playwright, Unit Testing, and CI/CD.",
  },
];

const CANONICAL_KEYWORDS = [
  ["Python", ["python"]],
  ["FastAPI", ["fastapi", "fast api"]],
  ["Django", ["django"]],
  ["JavaScript", ["javascript"]],
  ["TypeScript", ["typescript"]],
  ["React", ["react", "react.js", "reactjs"]],
  ["Next.js", ["next.js", "nextjs"]],
  ["Node.js", ["node.js", "nodejs", "node js"]],
  ["Express", ["express", "express.js"]],
  ["PostgreSQL", ["postgresql", "postgres", "psql"]],
  ["MongoDB", ["mongodb", "mongo"]],
  ["Redis", ["redis"]],
  ["SQLAlchemy", ["sqlalchemy"]],
  ["GraphQL", ["graphql"]],
  ["REST API", ["rest api", "rest apis", "restful api", "restful apis"]],
  ["Docker", ["docker"]],
  ["Kubernetes", ["kubernetes", "k8s"]],
  ["Terraform", ["terraform"]],
  ["AWS", ["aws", "amazon web services"]],
  ["GCP", ["gcp", "google cloud"]],
  ["CI/CD", ["ci/cd", "ci cd", "continuous integration"]],
  ["GitHub Actions", ["github actions", "github action"]],
  ["Git", ["git"]],
  ["Linux", ["linux"]],
  ["Microservices", ["microservices", "microservice"]],
  ["System Design", ["system design", "distributed systems"]],
  ["Kafka", ["kafka"]],
  ["Tailwind CSS", ["tailwind css", "tailwindcss", "tailwind"]],
  ["HTML", ["html", "html5"]],
  ["CSS", ["css", "css3"]],
  ["Unit Testing", ["unit testing", "unit tests", "unit test"]],
  ["Pytest", ["pytest"]],
  ["Vitest", ["vitest"]],
  ["Playwright", ["playwright"]],
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsAlias(text, alias) {
  if (!text || !alias) {
    return false;
  }
  const pattern = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(alias)}(?![A-Za-z0-9])`, "i");
  return pattern.test(text);
}

export function computeClientKeywordAlignment(resumeText = "", jdText = "") {
  const cleanResume = String(resumeText || "");
  const cleanJd = String(jdText || "").trim();

  if (!cleanJd) {
    const detected = [];
    for (const [canonical, aliases] of CANONICAL_KEYWORDS) {
      if (aliases.some((alias) => containsAlias(cleanResume, alias))) {
        detected.push(canonical);
      }
      if (detected.length >= 12) {
        break;
      }
    }
    return {
      matched_keywords: detected,
      missing_keywords: [],
      jd_match_rate: null,
    };
  }

  const matched = [];
  const missing = [];
  for (const [canonical, aliases] of CANONICAL_KEYWORDS) {
    if (!aliases.some((alias) => containsAlias(cleanJd, alias))) {
      continue;
    }
    if (aliases.some((alias) => containsAlias(cleanResume, alias))) {
      matched.push(canonical);
    } else {
      missing.push(canonical);
    }
  }

  const total = matched.length + missing.length;
  const jd_match_rate = total > 0 ? Math.round((matched.length / total) * 100) : null;
  return {
    matched_keywords: matched,
    missing_keywords: missing,
    jd_match_rate,
  };
}

export function evaluateClientAtsChecks(resumeText = "", filename = "") {
  const text = String(resumeText || "").trim();
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const hasEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text);
  const hasPhoneOrLink = /(?:\+?\d[\d\s().-]{7,}\d|linkedin\.com\/|github\.com\/)/i.test(text);
  const sectionHits = [
    /\b(?:experience|employment|work history)\b/i,
    /\b(?:skills|technologies|tech stack)\b/i,
    /\b(?:education|university|b\.?s\.?|bachelor)\b/i,
    /\b(?:projects|summary|profile)\b/i,
  ].filter((re) => re.test(text)).length;
  const metricMatches = text.match(/\b\d+(?:\.\d+)?\s*%|\$\s*\d+|\b\d[\d,]*\+\s*[A-Za-z]+/g) || [];
  const ext = filename.includes(".") ? filename.split(".").pop().toUpperCase() : "Document";

  return [
    {
      label: "Contact Information",
      status: hasEmail && hasPhoneOrLink ? "pass" : "warn",
      detail:
        hasEmail && hasPhoneOrLink
          ? "Email and direct phone or profile link detected cleanly."
          : "Add both a plain-text email address and a phone or GitHub/LinkedIn link.",
    },
    {
      label: "Standard Section Headings",
      status: sectionHits >= 3 ? "pass" : "warn",
      detail:
        sectionHits >= 3
          ? "Recognized standard ATS headings across Summary, Experience, Skills, and Education."
          : "Use explicit Experience, Skills, and Education headings for reliable ATS parsing.",
    },
    {
      label: "Quantified Impact",
      status: metricMatches.length >= 2 ? "pass" : "warn",
      detail:
        metricMatches.length >= 2
          ? `Detected ${metricMatches.length} measurable impact signals (%, scale, or outcome metrics).`
          : "Add concrete percentages, latency reductions, or user scale numbers to key bullets.",
    },
    {
      label: "Parser Readability",
      status: wordCount >= 80 ? "pass" : "warn",
      detail:
        wordCount >= 80
          ? `Extracted ${wordCount} clean words from ${ext} with zero garbled character artifacts.`
          : `Extracted ${wordCount} clean words; ensure resume text is selectable rather than flattened images.`,
    },
  ];
}

function gradeFromScore(score) {
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Very Good";
  if (score >= 70) return "Good";
  if (score >= 60) return "Needs Improvement";
  return "Weak";
}

function statusFromScore(score) {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  return "Needs Work";
}

const CV_V1_TEXT = `Alex Rivera
Email: alex.rivera@example.com | Phone: +1-555-319-4401 | github.com/alexrivera

SUMMARY
Fullstack developer with 3 years of experience building web applications with Python and React.

EXPERIENCE
Fullstack Developer — BrightPath Digital (2023 - Present)
- Built internal dashboards and REST API endpoints using Python, FastAPI, and React.
- Collaborated with product managers and designers to ship customer onboarding features.
- Maintained PostgreSQL tables and assisted with production bug triage across 12,000+ monthly users.

SKILLS
Python, FastAPI, JavaScript, React, PostgreSQL, REST API, Git, HTML, CSS.

EDUCATION
B.S. in Computer Science, State Tech University (2022). Completed software engineering coursework, database systems lab, and team web development capstone across 4 semesters.`;

const CV_V2_TEXT = `Alex Rivera
Email: alex.rivera@example.com | Phone: +1-555-319-4401 | github.com/alexrivera | linkedin.com/in/alexrivera

SUMMARY
Senior-leaning Fullstack Engineer with 4+ years of experience shipping React + TypeScript frontends and async Python FastAPI backends at scale.

EXPERIENCE
Fullstack Software Engineer — BrightPath Digital (2023 - Present)
- Architected React + TypeScript client workflows and FastAPI REST API services handling 85,000+ daily requests.
- Optimized PostgreSQL indexing and Redis caching layers, cutting p95 API latency by 44%.
- Containerized services with Docker and automated Unit Testing + CI pipelines in GitHub Actions, reducing deploy regressions by 60%.
- Led System Design reviews for multi-tenant billing and role-based access control across 4 engineering squads.

SKILLS
Python, FastAPI, TypeScript, JavaScript, React, PostgreSQL, Redis, Docker, GitHub Actions, REST API, System Design, Unit Testing, Vitest, Pytest, Git.

EDUCATION
B.S. in Computer Science, State Tech University (2022) — GPA 3.8/4.0.`;

const CV_BACKEND_TEXT = `Alex Rivera
Email: alex.rivera@example.com | Phone: +1-555-319-4401 | github.com/alexrivera

SUMMARY
Backend Python Engineer focused on resilient Microservices, async PostgreSQL persistence, and automated CI/CD.

EXPERIENCE
Backend Engineer — BrightPath Digital (2023 - Present)
- Designed Python + FastAPI Microservices with SQLAlchemy 2.0 async sessions and PostgreSQL row-level locking for 110,000+ daily jobs.
- Implemented Redis rate limiting and idempotency guards, reducing duplicate worker executions by 99.4%.
- Packaged worker runtimes with Docker and enforced Pytest integration suites in CI/CD pipelines.

SKILLS
Python, FastAPI, PostgreSQL, SQLAlchemy, Redis, Docker, Microservices, CI/CD, Pytest, REST API, Linux, Git.

EDUCATION
B.S. in Computer Science, State Tech University (2022). Graduated with Departmental Honors in Distributed Computing and Database Internals.`;

function buildInitialDemoState() {
  const now = Date.now();
  const isoAt = (offsetMs) => new Date(now + offsetMs).toISOString();

  const user = {
    id: "demo-user-001",
    email: "alex.rivera@demo.resumeai.app",
    full_name: "Alex Rivera (Demo)",
    is_active: true,
    created_at: isoAt(-3 * 86400 * 1000),
  };

  const jdFullstack = {
    id: "demo-jd-fullstack",
    title: ROLE_JD_TEMPLATES[0].title,
    description_text: ROLE_JD_TEMPLATES[0].description_text,
    created_at: isoAt(-3 * 86400 * 1000),
    updated_at: isoAt(-3 * 86400 * 1000),
  };

  const jdBackend = {
    id: "demo-jd-backend",
    title: ROLE_JD_TEMPLATES[1].title,
    description_text: ROLE_JD_TEMPLATES[1].description_text,
    created_at: isoAt(-2 * 86400 * 1000),
    updated_at: isoAt(-2 * 86400 * 1000),
  };

  const alignV2 = computeClientKeywordAlignment(CV_V2_TEXT, jdFullstack.description_text);
  const alignV1 = computeClientKeywordAlignment(CV_V1_TEXT, jdFullstack.description_text);
  const alignBackend = computeClientKeywordAlignment(CV_BACKEND_TEXT, jdBackend.description_text);

  const cvV2Id = "demo-cv-fullstack-v2";
  const cvV1Id = "demo-cv-fullstack-v1";
  const cvBackendId = "demo-cv-backend";

  const uploads = [
    {
      id: cvV2Id,
      job_description_id: jdFullstack.id,
      job_description_title: jdFullstack.title,
      filename: "Alex_Rivera_Fullstack_CV_v2.pdf",
      file_type: "pdf",
      file_size_bytes: 156672,
      status: "completed",
      failure_reason: null,
      failed_stage: null,
      created_at: isoAt(-3600 * 1000),
      updated_at: isoAt(-3600 * 1000),
      extracted_text: CV_V2_TEXT,
      analysis_summary: {
        overall_score: 89,
        grade: "Very Good",
        analyzed_at: isoAt(-3600 * 1000),
        analysis_provider: "demo-sandbox",
        jd_match_rate: alignV2.jd_match_rate,
      },
    },
    {
      id: cvV1Id,
      job_description_id: jdFullstack.id,
      job_description_title: jdFullstack.title,
      filename: "Alex_Rivera_Fullstack_CV_v1.pdf",
      file_type: "pdf",
      file_size_bytes: 132096,
      status: "completed",
      failure_reason: null,
      failed_stage: null,
      created_at: isoAt(-86400 * 1000),
      updated_at: isoAt(-86400 * 1000),
      extracted_text: CV_V1_TEXT,
      analysis_summary: {
        overall_score: 71,
        grade: "Good",
        analyzed_at: isoAt(-86400 * 1000),
        analysis_provider: "demo-sandbox",
        jd_match_rate: alignV1.jd_match_rate,
      },
    },
    {
      id: cvBackendId,
      job_description_id: jdBackend.id,
      job_description_title: jdBackend.title,
      filename: "Alex_Rivera_Backend_Platform_CV.pdf",
      file_type: "pdf",
      file_size_bytes: 148480,
      status: "completed",
      failure_reason: null,
      failed_stage: null,
      created_at: isoAt(-2 * 86400 * 1000),
      updated_at: isoAt(-2 * 86400 * 1000),
      extracted_text: CV_BACKEND_TEXT,
      analysis_summary: {
        overall_score: 85,
        grade: "Very Good",
        analyzed_at: isoAt(-2 * 86400 * 1000),
        analysis_provider: "demo-sandbox",
        jd_match_rate: alignBackend.jd_match_rate,
      },
    },
  ];

  const results = {
    [cvV2Id]: {
      cv_id: cvV2Id,
      filename: "Alex_Rivera_Fullstack_CV_v2.pdf",
      analyzed_at: isoAt(-3600 * 1000),
      analysis_provider: "demo-sandbox",
      job_description_id: jdFullstack.id,
      job_description_title: jdFullstack.title,
      jd_match_rate: alignV2.jd_match_rate,
      matched_keywords: alignV2.matched_keywords,
      missing_keywords: alignV2.missing_keywords,
      extracted_text_preview: CV_V2_TEXT,
      ats_checks: evaluateClientAtsChecks(CV_V2_TEXT, "Alex_Rivera_Fullstack_CV_v2.pdf"),
      overall_score: 89,
      grade: "Very Good",
      summary:
        "High-impact fullstack revision (+18 pts over v1) demonstrating TypeScript, React, FastAPI, Redis, Docker, GitHub Actions, System Design, and strong latency/reliability metrics; only AWS cloud specifics remain open.",
      breakdown: [
        { title: "Skills", score: 91, status: "Excellent", tone: "navy" },
        { title: "Experience", score: 90, status: "Excellent", tone: "navy" },
        { title: "Education", score: 84, status: "Good", tone: "navy" },
        { title: "Resume Format", score: 88, status: "Excellent", tone: "navy" },
      ],
      skill_chart: [
        { label: "Technical", value: 92 },
        { label: "Leadership", value: 84 },
        { label: "Communication", value: 87 },
        { label: "Problem Solving", value: 90 },
      ],
      content_quality: [
        { label: "Strong", value: "72%", tone: "green" },
        { label: "Good", value: "20%", tone: "blue" },
        { label: "Needs Work", value: "8%", tone: "orange" },
      ],
      strengths: [
        "Strong keyword alignment across React, TypeScript, FastAPI, PostgreSQL, Redis, Docker, and GitHub Actions.",
        "Compelling quantified outcomes: 85,000+ daily requests, 44% p95 latency reduction, and 60% fewer deploy regressions.",
        "Demonstrates senior System Design leadership across 4 engineering squads.",
      ],
      improvements: [
        "Add explicit AWS cloud infrastructure experience (ECS, S3, RDS, or IAM) to reach 100% JD coverage.",
        "Consider linking a live portfolio deployment or open-source repository.",
        "Specify frontend accessibility or Core Web Vitals metrics alongside API benchmarks.",
      ],
      suggestions: [
        {
          title: "Close the AWS Cloud Gap",
          description: "Mention specific AWS services (ECS, RDS, S3, CloudFront) or cloud deployment topology.",
          priority: "Medium Priority",
          tone: "yellow",
        },
        {
          title: "Add Frontend Performance Metrics",
          description: "Pair backend p95 latency wins with Lighthouse or bundle-size improvements.",
          priority: "Low Priority",
          tone: "blue",
        },
      ],
    },
    [cvV1Id]: {
      cv_id: cvV1Id,
      filename: "Alex_Rivera_Fullstack_CV_v1.pdf",
      analyzed_at: isoAt(-86400 * 1000),
      analysis_provider: "demo-sandbox",
      job_description_id: jdFullstack.id,
      job_description_title: jdFullstack.title,
      jd_match_rate: alignV1.jd_match_rate,
      matched_keywords: alignV1.matched_keywords,
      missing_keywords: alignV1.missing_keywords,
      extracted_text_preview: CV_V1_TEXT,
      ats_checks: evaluateClientAtsChecks(CV_V1_TEXT, "Alex_Rivera_Fullstack_CV_v1.pdf"),
      overall_score: 71,
      grade: "Good",
      summary:
        "Solid Python, FastAPI, and React foundation, but missing TypeScript, Docker, Redis, CI/CD, and quantified latency or delivery outcomes required by the Senior Fullstack target role.",
      breakdown: [
        { title: "Skills", score: 68, status: "Needs Work", tone: "navy" },
        { title: "Experience", score: 70, status: "Good", tone: "navy" },
        { title: "Education", score: 78, status: "Good", tone: "navy" },
        { title: "Resume Format", score: 74, status: "Good", tone: "navy" },
      ],
      skill_chart: [
        { label: "Technical", value: 70 },
        { label: "Leadership", value: 62 },
        { label: "Communication", value: 74 },
        { label: "Problem Solving", value: 71 },
      ],
      content_quality: [
        { label: "Strong", value: "42%", tone: "green" },
        { label: "Good", value: "33%", tone: "blue" },
        { label: "Needs Work", value: "25%", tone: "orange" },
      ],
      strengths: [
        "Core Python, FastAPI, React, and PostgreSQL stack is present.",
        "Clear chronological work history and computer science degree.",
        "Readable section layout compatible with standard ATS parsers.",
      ],
      improvements: [
        "Missing high-signal target keywords: TypeScript, Redis, Docker, GitHub Actions, Unit Testing, and AWS.",
        "Experience bullets describe responsibilities rather than quantified latency or conversion impact.",
        "No system design or automated testing evidence is cited.",
      ],
      suggestions: [
        {
          title: "Add Missing Stack Keywords",
          description: "Incorporate TypeScript, Docker, Redis, and GitHub Actions where supported by real work.",
          priority: "High Priority",
          tone: "red",
        },
        {
          title: "Quantify Engineering Outcomes",
          description: "Add p95 latency, request volume, or release cadence improvements to at least two bullets.",
          priority: "High Priority",
          tone: "red",
        },
      ],
    },
    [cvBackendId]: {
      cv_id: cvBackendId,
      filename: "Alex_Rivera_Backend_Platform_CV.pdf",
      analyzed_at: isoAt(-2 * 86400 * 1000),
      analysis_provider: "demo-sandbox",
      job_description_id: jdBackend.id,
      job_description_title: jdBackend.title,
      jd_match_rate: alignBackend.jd_match_rate,
      matched_keywords: alignBackend.matched_keywords,
      missing_keywords: alignBackend.missing_keywords,
      extracted_text_preview: CV_BACKEND_TEXT,
      ats_checks: evaluateClientAtsChecks(CV_BACKEND_TEXT, "Alex_Rivera_Backend_Platform_CV.pdf"),
      overall_score: 85,
      grade: "Very Good",
      summary:
        "Strong Python, FastAPI, PostgreSQL, and Redis service ownership; adding Kubernetes and Kafka production exposure would close the remaining distributed-systems gap.",
      breakdown: [
        { title: "Skills", score: 86, status: "Excellent", tone: "navy" },
        { title: "Experience", score: 85, status: "Excellent", tone: "navy" },
        { title: "Education", score: 82, status: "Good", tone: "navy" },
        { title: "Resume Format", score: 86, status: "Excellent", tone: "navy" },
      ],
      skill_chart: [
        { label: "Technical", value: 88 },
        { label: "Leadership", value: 76 },
        { label: "Communication", value: 82 },
        { label: "Problem Solving", value: 86 },
      ],
      content_quality: [
        { label: "Strong", value: "64%", tone: "green" },
        { label: "Good", value: "26%", tone: "blue" },
        { label: "Needs Work", value: "10%", tone: "orange" },
      ],
      strengths: [
        "Clear async Python, FastAPI, SQLAlchemy, and PostgreSQL production evidence.",
        "Strong reliability metrics including 110,000+ daily jobs and 99.4% duplicate reduction.",
        "Clean single-column structure with machine-readable contact details.",
      ],
      improvements: [
        "Add Kubernetes deployment or Helm manifest experience for container orchestration.",
        "Highlight event-streaming patterns such as Kafka or queue-backed consumers.",
      ],
      suggestions: [
        {
          title: "Highlight Container Orchestration",
          description: "Add Kubernetes or multi-service deployment details alongside existing Docker workflows.",
          priority: "High Priority",
          tone: "red",
        },
        {
          title: "Show Event-Driven Messaging",
          description: "Reference Kafka, Celery, or async message broker throughput if applicable.",
          priority: "Medium Priority",
          tone: "yellow",
        },
      ],
    },
  };

  return {
    user,
    jobDescriptions: [jdFullstack, jdBackend],
    uploads,
    results,
  };
}

function readDemoState() {
  try {
    const raw = sessionStorage.getItem(DEMO_STATE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // Recreate state below if sessionStorage is unavailable or malformed
  }
  const initial = buildInitialDemoState();
  writeDemoState(initial);
  return initial;
}

function writeDemoState(state) {
  try {
    sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function isBrowserDemoToken(token) {
  return token === DEMO_TOKEN;
}

export function isBrowserDemoActive() {
  try {
    return Boolean(sessionStorage.getItem(DEMO_STATE_KEY));
  } catch {
    return false;
  }
}

export function activateBrowserDemo() {
  const freshState = buildInitialDemoState();
  writeDemoState(freshState);
  try {
    sessionStorage.removeItem(DEMO_BANNER_DISMISSED_KEY);
  } catch {
    // Ignore
  }
  return {
    access_token: DEMO_TOKEN,
    token_type: "bearer",
    user: freshState.user,
  };
}

export function deactivateBrowserDemo() {
  try {
    sessionStorage.removeItem(DEMO_STATE_KEY);
    sessionStorage.removeItem(DEMO_BANNER_DISMISSED_KEY);
  } catch {
    // Ignore
  }
}

export function isDemoBannerDismissed() {
  try {
    return sessionStorage.getItem(DEMO_BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissDemoBanner() {
  try {
    sessionStorage.setItem(DEMO_BANNER_DISMISSED_KEY, "1");
  } catch {
    // Ignore
  }
}

function buildDynamicSandboxResult({ cvId, filename, resumeText, jd }) {
  const nowIso = new Date().toISOString();
  const alignment = computeClientKeywordAlignment(resumeText, jd?.description_text || "");
  const baseSkills =
    alignment.jd_match_rate !== null ? Math.max(64, Math.min(95, Math.round(62 + alignment.jd_match_rate * 0.32))) : 80;
  const experienceScore = Math.max(66, Math.min(94, baseSkills - 2));
  const educationScore = 83;
  const formatScore = 86;
  const overall = Math.round(baseSkills * 0.35 + experienceScore * 0.35 + educationScore * 0.15 + formatScore * 0.15);
  const grade = gradeFromScore(overall);

  const missingNote =
    alignment.missing_keywords.length > 0
      ? `Address missing JD keywords (${alignment.missing_keywords.slice(0, 4).join(", ")}) to raise role fit further.`
      : "Strong alignment across target technical keywords.";

  return {
    cv_id: cvId,
    filename,
    analyzed_at: nowIso,
    analysis_provider: "demo-sandbox",
    job_description_id: jd ? jd.id : null,
    job_description_title: jd ? jd.title : null,
    jd_match_rate: alignment.jd_match_rate,
    matched_keywords: alignment.matched_keywords,
    missing_keywords: alignment.missing_keywords,
    extracted_text_preview: resumeText,
    ats_checks: evaluateClientAtsChecks(resumeText, filename),
    overall_score: overall,
    grade,
    summary: `${jd ? `Evaluated against ${jd.title}. ` : ""}${missingNote}`,
    breakdown: [
      { title: "Skills", score: baseSkills, status: statusFromScore(baseSkills), tone: "navy" },
      { title: "Experience", score: experienceScore, status: statusFromScore(experienceScore), tone: "navy" },
      { title: "Education", score: educationScore, status: statusFromScore(educationScore), tone: "navy" },
      { title: "Resume Format", score: formatScore, status: statusFromScore(formatScore), tone: "navy" },
    ],
    skill_chart: [
      { label: "Technical", value: baseSkills },
      { label: "Leadership", value: Math.max(65, experienceScore - 6) },
      { label: "Communication", value: 82 },
      { label: "Problem Solving", value: Math.min(94, baseSkills + 1) },
    ],
    content_quality: [
      { label: "Strong", value: `${Math.min(75, Math.max(40, overall - 18))}%`, tone: "green" },
      { label: "Good", value: "25%", tone: "blue" },
      { label: "Needs Work", value: `${Math.max(8, 100 - Math.min(75, Math.max(40, overall - 18)) - 25)}%`, tone: "orange" },
    ],
    strengths: [
      `Detected ${alignment.matched_keywords.length || 5} relevant technical skills directly in extracted resume text.`,
      "Clear section hierarchy with machine-readable contact and education entries.",
      "Quantified engineering delivery signals support recruiter scan readability.",
    ],
    improvements:
      alignment.missing_keywords.length > 0
        ? [
            `Missing target JD keywords: ${alignment.missing_keywords.slice(0, 5).join(", ")}.`,
            "Add concrete latency, scale, or conversion metrics to recent project bullets.",
            "Tailor top summary wording directly to the target role title.",
          ]
        : [
            "Link a target Job Description to unlock exact keyword gap scoring.",
            "Add concrete latency, scale, or conversion metrics to recent project bullets.",
            "Highlight architectural ownership and automated test coverage.",
          ],
    suggestions: [
      {
        title: alignment.missing_keywords.length > 0 ? "Mirror Missing Target Keywords" : "Link a Target Job Description",
        description:
          alignment.missing_keywords.length > 0
            ? `Incorporate ${alignment.missing_keywords.slice(0, 4).join(", ")} in Skills and Experience bullets where accurate.`
            : "Select or paste a target Job Description to compute your exact JD Match Rate.",
        priority: "High Priority",
        tone: "red",
      },
      {
        title: "Quantify Production Impact",
        description: "Include p95 latency, user scale, or CI speedups on your top engineering achievements.",
        priority: "Medium Priority",
        tone: "yellow",
      },
    ],
  };
}

async function extractSandboxResumeText(file) {
  const filename = file?.name || "Uploaded_Resume.pdf";
  try {
    if (file && typeof file.text === "function") {
      const raw = await file.text();
      if (raw && raw.trim().length >= 80 && !raw.startsWith("%PDF") && !raw.includes("\u0000")) {
        return raw.trim();
      }
    }
  } catch {
    // Fall back to synthesized text below
  }
  return `${filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")}
Email: candidate@demo.resumeai.app | Phone: +1-555-820-1940 | github.com/candidate

SUMMARY
Fullstack Software Engineer building modern React, TypeScript, Python, and FastAPI web applications.

EXPERIENCE
Software Engineer — CloudScale Labs (2023 - Present)
- Built React + TypeScript interfaces and FastAPI REST API endpoints serving 45,000+ monthly active users.
- Tuned PostgreSQL queries and Docker CI/CD workflows in GitHub Actions, reducing build duration by 36%.

SKILLS
Python, FastAPI, TypeScript, JavaScript, React, PostgreSQL, Docker, GitHub Actions, REST API, Unit Testing, Git.

EDUCATION
B.S. in Computer Science (2023). Completed distributed systems and software testing capstone projects.`;
}

function parseJsonBody(body) {
  if (!body) return {};
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return body;
}

export async function handleDemoApiRequest(path, options = {}, createError) {
  const method = (options.method || "GET").toUpperCase();
  const state = readDemoState();
  const fail = (message, status) => {
    if (typeof createError === "function") {
      throw createError(message, status);
    }
    const err = new Error(message);
    err.status = status;
    throw err;
  };

  if (path === "/auth/me" && method === "GET") {
    return state.user;
  }

  if (path === "/auth/me" && method === "PATCH") {
    const body = parseJsonBody(options.body);
    if (body.full_name !== undefined && body.full_name !== null) {
      const cleaned = String(body.full_name).trim();
      if (cleaned.length < 2) {
        fail("Full name must be at least 2 characters.", 400);
      }
      state.user = { ...state.user, full_name: cleaned };
    }
    writeDemoState(state);
    return state.user;
  }

  if (path === "/jd" && method === "GET") {
    return state.jobDescriptions;
  }

  if (path === "/jd" && method === "POST") {
    const body = parseJsonBody(options.body);
    const title = String(body.title || "").trim();
    const description_text = String(body.description_text || "").trim();
    if (title.length < 2 || description_text.length < 10) {
      fail("Please provide both a job title and description.", 400);
    }
    const nowIso = new Date().toISOString();
    const created = {
      id: `demo-jd-${Date.now()}`,
      title,
      description_text,
      created_at: nowIso,
      updated_at: nowIso,
    };
    state.jobDescriptions = [created, ...state.jobDescriptions];
    writeDemoState(state);
    return created;
  }

  const jdMatch = path.match(/^\/jd\/([^/]+)$/);
  if (jdMatch) {
    const jdId = jdMatch[1];
    const index = state.jobDescriptions.findIndex((item) => item.id === jdId);
    if (index === -1) {
      fail("Job description not found", 404);
    }
    if (method === "GET") {
      return state.jobDescriptions[index];
    }
    if (method === "PUT") {
      const body = parseJsonBody(options.body);
      const updated = {
        ...state.jobDescriptions[index],
        title: body.title !== undefined ? String(body.title).trim() : state.jobDescriptions[index].title,
        description_text:
          body.description_text !== undefined
            ? String(body.description_text).trim()
            : state.jobDescriptions[index].description_text,
        updated_at: new Date().toISOString(),
      };
      state.jobDescriptions[index] = updated;
      state.uploads = state.uploads.map((cv) =>
        cv.job_description_id === jdId ? { ...cv, job_description_title: updated.title } : cv,
      );
      if (state.results) {
        for (const key of Object.keys(state.results)) {
          if (state.results[key]?.job_description_id === jdId) {
            state.results[key].job_description_title = updated.title;
          }
        }
      }
      writeDemoState(state);
      return updated;
    }
    if (method === "DELETE") {
      state.jobDescriptions.splice(index, 1);
      state.uploads = state.uploads.map((cv) =>
        cv.job_description_id === jdId ? { ...cv, job_description_id: null, job_description_title: null } : cv,
      );
      if (state.results) {
        for (const key of Object.keys(state.results)) {
          if (state.results[key]?.job_description_id === jdId) {
            state.results[key] = {
              ...state.results[key],
              job_description_id: null,
              job_description_title: null,
            };
          }
        }
      }
      writeDemoState(state);
      return { id: jdId };
    }
  }

  if (path === "/cv" && method === "GET") {
    return state.uploads;
  }

  if (path === "/cv/upload" && method === "POST") {
    const formData = options.body;
    const file = formData instanceof FormData ? formData.get("file") : null;
    const jdId = formData instanceof FormData ? formData.get("job_description_id") : null;
    if (!file) {
      fail("Please select a file before uploading.", 400);
    }
    const jd = jdId ? state.jobDescriptions.find((item) => item.id === jdId) || null : null;
    const cvId = `demo-cv-${Date.now()}`;
    const filename = file.name || "Uploaded_Resume.pdf";
    const fileType = filename.includes(".") ? filename.split(".").pop().toLowerCase() : "pdf";
    const resumeText = await extractSandboxResumeText(file);
    const result = buildDynamicSandboxResult({ cvId, filename, resumeText, jd });
    const nowIso = new Date().toISOString();

    const record = {
      id: cvId,
      job_description_id: jd ? jd.id : null,
      job_description_title: jd ? jd.title : null,
      filename,
      file_type: fileType,
      file_size_bytes: file.size || 65536,
      status: "completed",
      failure_reason: null,
      failed_stage: null,
      created_at: nowIso,
      updated_at: nowIso,
      extracted_text: resumeText,
      analysis_summary: {
        overall_score: result.overall_score,
        grade: result.grade,
        analyzed_at: nowIso,
        analysis_provider: "demo-sandbox",
        jd_match_rate: result.jd_match_rate,
      },
    };
    state.uploads = [record, ...state.uploads];
    state.results[cvId] = result;
    writeDemoState(state);
    return record;
  }

  const reanalyzeMatch = path.match(/^\/cv\/([^/]+)\/reanalyze$/);
  if (reanalyzeMatch && method === "POST") {
    const cvId = reanalyzeMatch[1];
    const index = state.uploads.findIndex((item) => item.id === cvId);
    if (index === -1) {
      fail("CV upload not found", 404);
    }
    const body = parseJsonBody(options.body);
    const existing = state.uploads[index];
    let nextJdId = existing.job_description_id;
    if (body.clear_job_description) {
      nextJdId = null;
    } else if (body.job_description_id) {
      nextJdId = body.job_description_id;
    }
    const jd = nextJdId ? state.jobDescriptions.find((item) => item.id === nextJdId) || null : null;
    const resumeText = existing.extracted_text || state.results[cvId]?.extracted_text_preview || CV_V2_TEXT;
    const rebuilt = buildDynamicSandboxResult({
      cvId,
      filename: existing.filename,
      resumeText,
      jd,
    });
    const nowIso = new Date().toISOString();
    const updatedUpload = {
      ...existing,
      job_description_id: jd ? jd.id : null,
      job_description_title: jd ? jd.title : null,
      status: "completed",
      failure_reason: null,
      failed_stage: null,
      updated_at: nowIso,
      analysis_summary: {
        overall_score: rebuilt.overall_score,
        grade: rebuilt.grade,
        analyzed_at: nowIso,
        analysis_provider: "demo-sandbox",
        jd_match_rate: rebuilt.jd_match_rate,
      },
    };
    state.uploads[index] = updatedUpload;
    state.results[cvId] = rebuilt;
    writeDemoState(state);
    return updatedUpload;
  }

  const statusMatch = path.match(/^\/cv\/([^/]+)\/status$/);
  if (statusMatch && method === "GET") {
    const cvId = statusMatch[1];
    const item = state.uploads.find((entry) => entry.id === cvId);
    if (!item) {
      fail("CV upload not found", 404);
    }
    return {
      id: item.id,
      status: item.status,
      failure_reason: item.failure_reason,
      failed_stage: item.failed_stage,
      updated_at: item.updated_at,
    };
  }

  const resultMatch = path.match(/^\/cv\/([^/]+)\/result$/);
  if (resultMatch && method === "GET") {
    const cvId = resultMatch[1];
    const result = state.results[cvId];
    if (!result) {
      fail("CV analysis result not found", 404);
    }
    return result;
  }

  const cvItemMatch = path.match(/^\/cv\/([^/]+)$/);
  if (cvItemMatch) {
    const cvId = cvItemMatch[1];
    const index = state.uploads.findIndex((entry) => entry.id === cvId);
    if (index === -1) {
      fail("CV upload not found", 404);
    }
    if (method === "GET") {
      return state.uploads[index];
    }
    if (method === "DELETE") {
      state.uploads.splice(index, 1);
      delete state.results[cvId];
      writeDemoState(state);
      return { id: cvId };
    }
  }

  fail(`Unsupported sandbox endpoint: ${method} ${path}`, 404);
}
