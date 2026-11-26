import { getCvStatusLabel, isCompletedCvStatus, normalizeCvStatus } from "./cvStatusModel";

export function formatCvDate(value) {
  return new Date(value).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatCvDateTime(value) {
  return new Date(value).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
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
  return {
    id: item.id,
    file: item.filename,
    size: formatFileSize(item.file_size_bytes),
    date: formatCvDate(item.created_at),
    score: item.analysis_summary?.overall_score ?? "-",
    grade: item.analysis_summary?.grade ?? "Pending",
    status,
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
