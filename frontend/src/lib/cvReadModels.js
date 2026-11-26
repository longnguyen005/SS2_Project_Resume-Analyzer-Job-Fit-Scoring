import { getCvStatusLabel, isCompletedCvStatus, normalizeCvStatus } from "./cvStatusModel";

export function formatCvDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export function formatCvDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatFileSize(size) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildHistoryRowViewModel(item) {
  const status = normalizeCvStatus(item.status);
  const rawMatchRate = item.analysis_summary?.jd_match_rate;
  return {
    id: item.id,
    file: item.filename,
    size: formatFileSize(item.file_size_bytes),
    date: formatCvDate(item.created_at),
    jobDescriptionTitle: item.job_description_title || null,
    jdMatchRate: typeof rawMatchRate === "number" ? rawMatchRate : null,
    score: item.analysis_summary?.overall_score ?? "-",
    grade: item.analysis_summary?.grade ?? "Pending",
    status,
    failureReason: item.failure_reason || null,
    statusLabel: getCvStatusLabel(status),
    canViewResult: isCompletedCvStatus(status),
  };
}

export function calculateAverageScore(items) {
  const scoredItems = items.filter((item) => typeof item.analysis_summary?.overall_score === "number");

  if (scoredItems.length === 0) {
    return "-";
  }

  const total = scoredItems.reduce((sum, item) => sum + item.analysis_summary.overall_score, 0);
  return Math.round(total / scoredItems.length).toString();
}

export function normalizeResultData(data) {
  return {
    cv_id: data.cv_id,
    filename: data.filename || "uploaded-resume.pdf",
    analyzed_at: data.analyzed_at,
    analysis_provider: data.analysis_provider || null,
    job_description_id: data.job_description_id || null,
    job_description_title: data.job_description_title || null,
    jd_match_rate: typeof data.jd_match_rate === "number" ? data.jd_match_rate : null,
    matched_keywords: Array.isArray(data.matched_keywords) ? data.matched_keywords : [],
    missing_keywords: Array.isArray(data.missing_keywords) ? data.missing_keywords : [],
    extracted_text_preview: data.extracted_text_preview || null,
    ats_checks: Array.isArray(data.ats_checks) ? data.ats_checks : [],
    overall_score: Number(data.overall_score || 0),
    grade: data.grade || "Pending",
    summary: data.summary || "Result summary is not available yet.",
    breakdown: Array.isArray(data.breakdown) ? data.breakdown : [],
    skill_chart: Array.isArray(data.skill_chart) ? data.skill_chart : [],
    content_quality: Array.isArray(data.content_quality) ? data.content_quality : [],
    strengths: Array.isArray(data.strengths) ? data.strengths : [],
    improvements: Array.isArray(data.improvements) ? data.improvements : [],
    suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
  };
}

export function buildVersionComparisonModel(baselineRaw, revisedRaw) {
  const baseline = normalizeResultData(baselineRaw);
  const revised = normalizeResultData(revisedRaw);
  const scoreDelta = revised.overall_score - baseline.overall_score;
  const formattedScoreDelta = `${scoreDelta >= 0 ? "+" : ""}${scoreDelta} pts`;

  const hasBaselineMatch = typeof baseline.jd_match_rate === "number" && Number.isFinite(baseline.jd_match_rate);
  const hasRevisedMatch = typeof revised.jd_match_rate === "number" && Number.isFinite(revised.jd_match_rate);
  const baselineMatchText = hasBaselineMatch ? `${baseline.jd_match_rate}%` : "N/A";
  const revisedMatchText = hasRevisedMatch ? `${revised.jd_match_rate}%` : "N/A";

  let matchDeltaText = "N/A";
  if (hasBaselineMatch && hasRevisedMatch) {
    const matchDelta = revised.jd_match_rate - baseline.jd_match_rate;
    matchDeltaText = `${matchDelta >= 0 ? "+" : ""}${matchDelta}%`;
  }

  const baselineCategoryMap = new Map(
    baseline.breakdown.map((item) => [item.title, Number(item.score || 0)]),
  );
  const categoryDeltas = revised.breakdown.map((item) => {
    const prevScore = baselineCategoryMap.has(item.title) ? baselineCategoryMap.get(item.title) : null;
    const nextScore = Number(item.score || 0);
    const delta = prevScore !== null ? nextScore - prevScore : null;
    return {
      title: item.title,
      baselineScore: prevScore,
      revisedScore: nextScore,
      delta,
      deltaLabel: delta === null ? "N/A" : `${delta >= 0 ? "+" : ""}${delta}`,
    };
  });

  const baselineKeywordsLower = new Set(baseline.matched_keywords.map((kw) => kw.toLowerCase()));
  const keywordsGained = revised.matched_keywords.filter((kw) => !baselineKeywordsLower.has(kw.toLowerCase()));

  return {
    baseline,
    revised,
    scoreDelta,
    formattedScoreDelta,
    baselineMatchText,
    revisedMatchText,
    matchDeltaText,
    categoryDeltas,
    keywordsGained,
    remainingMissingKeywords: revised.missing_keywords,
  };
}

export function formatAnalysisProviderLabel(provider) {
  return provider || "Unknown";
}

const TONE_COLOR_MAP = {
  green: "var(--green)",
  blue: "var(--blue)",
  orange: "var(--orange)",
  red: "#ef4444",
};

export function buildContentQualityGradient(contentQuality = []) {
  if (!Array.isArray(contentQuality) || contentQuality.length === 0) {
    return "conic-gradient(var(--green) 0deg 216deg, var(--blue) 216deg 306deg, var(--orange) 306deg 360deg)";
  }

  const parsed = contentQuality.map((item) => {
    const raw = Number.parseFloat(String(item?.value ?? "0").replace("%", ""));
    return {
      color: TONE_COLOR_MAP[item?.tone] || "var(--blue)",
      weight: Number.isFinite(raw) && raw > 0 ? raw : 0,
    };
  });

  const total = parsed.reduce((sum, item) => sum + item.weight, 0);
  if (total <= 0) {
    return "conic-gradient(#e4ebfb 0deg 360deg)";
  }

  let cursor = 0;
  const stops = parsed.map((item, idx) => {
    const start = Math.round(cursor * 100) / 100;
    cursor += (item.weight / total) * 360;
    const end = idx === parsed.length - 1 ? 360 : Math.round(cursor * 100) / 100;
    return `${item.color} ${start}deg ${end}deg`;
  });

  return `conic-gradient(${stops.join(", ")})`;
}
