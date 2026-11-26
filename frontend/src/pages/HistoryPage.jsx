import { useEffect, useMemo, useState } from "react";
import { createSearchParams, useNavigate } from "react-router-dom";
import { ArrowRight, Clock3, FileText, Files, GitCompare, Upload } from "lucide-react";
import HistoryRow from "../components/HistoryRow/HistoryRow";
import LoadingSpinner from "../components/LoadingSpinner";
import MetricTile from "../components/MetricTile/MetricTile";
import TopNav from "../components/TopNav/TopNav";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import {
  buildHistoryRowViewModel,
  buildVersionComparisonModel,
  calculateAverageScore,
  formatCvDate,
} from "../lib/cvReadModels";
import { isCompletedCvStatus, normalizeCvStatus } from "../lib/cvStatusModel";

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "processing", label: "In Progress" },
  { id: "failed", label: "Failed" },
];

export default function HistoryPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [uploads, setUploads] = useState([]);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyCvId, setBusyCvId] = useState(null);

  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [comparisonModel, setComparisonModel] = useState(null);
  const [isComparing, setIsComparing] = useState(false);

  useEffect(() => {
    loadUploads();
  }, []);

  async function loadUploads() {
    setIsLoading(true);
    setMessage("");

    try {
      const data = await apiRequest("/cv");
      setUploads(Array.isArray(data) ? data : []);
    } catch (error) {
      handleProtectedPageError(error, "Unable to load upload history.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleProtectedPageError(error, fallbackMessage) {
    if (error.status === 401) {
      logout();
      navigate("/login", { replace: true });
      return;
    }

    setMessage(error.message || fallbackMessage);
  }

  const completedUploads = useMemo(
    () => uploads.filter((item) => isCompletedCvStatus(item.status)),
    [uploads],
  );
  const latestCompletedUpload = completedUploads[0] || null;

  useEffect(() => {
    if (completedUploads.length < 2 && selectedCompareIds.length > 0) {
      setSelectedCompareIds([]);
    }
  }, [completedUploads.length, selectedCompareIds.length]);

  useEffect(() => {
    if (selectedCompareIds.length !== 2) {
      setComparisonModel(null);
      return;
    }

    const firstMeta = uploads.find((item) => item.id === selectedCompareIds[0]);
    const secondMeta = uploads.find((item) => item.id === selectedCompareIds[1]);
    if (!firstMeta || !secondMeta) {
      setComparisonModel(null);
      return;
    }

    const ordered = [firstMeta, secondMeta].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );

    let cancelled = false;
    setIsComparing(true);
    Promise.all([
      apiRequest(`/cv/${ordered[0].id}/result`),
      apiRequest(`/cv/${ordered[1].id}/result`),
    ])
      .then(([baselineRes, revisedRes]) => {
        if (!cancelled) {
          setComparisonModel(buildVersionComparisonModel(baselineRes, revisedRes));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          handleProtectedPageError(error, "Unable to load CV comparison details.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsComparing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCompareIds, uploads]);

  function handleToggleCompare(cvId) {
    setSelectedCompareIds((prev) => {
      if (prev.includes(cvId)) {
        return prev.filter((id) => id !== cvId);
      }
      if (prev.length >= 2) {
        return [prev[1], cvId];
      }
      return [...prev, cvId];
    });
  }

  function handleCompareLatestTwo() {
    if (completedUploads.length < 2) {
      return;
    }
    setSelectedCompareIds([completedUploads[1].id, completedUploads[0].id]);
  }

  async function handleRetryCv(item) {
    setBusyCvId(item.id);
    setMessage("");
    try {
      await apiRequest(`/cv/${item.id}/reanalyze`, { method: "POST" });
      navigate({
        pathname: "/processing",
        search: createSearchParams({ cvId: item.id }).toString(),
      });
    } catch (error) {
      handleProtectedPageError(error, "Unable to retry CV analysis.");
    } finally {
      setBusyCvId(null);
    }
  }

  async function handleDeleteCv(item) {
    setBusyCvId(item.id);
    setMessage("");
    try {
      await apiRequest(`/cv/${item.id}`, { method: "DELETE" });
      setUploads((prev) => prev.filter((entry) => entry.id !== item.id));
      setSelectedCompareIds((prev) => prev.filter((id) => id !== item.id));
    } catch (error) {
      handleProtectedPageError(error, "Unable to delete CV upload.");
    } finally {
      setBusyCvId(null);
    }
  }

  const filteredUploads = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return uploads.filter((item) => {
      const normalizedStatus = normalizeCvStatus(item.status);
      if (statusFilter === "completed" && normalizedStatus !== "completed") return false;
      if (statusFilter === "failed" && normalizedStatus !== "failed") return false;
      if (
        statusFilter === "processing" &&
        normalizedStatus !== "processing" &&
        normalizedStatus !== "pending"
      ) {
        return false;
      }

      if (!query) return true;
      const haystack = `${item.filename || ""} ${item.job_description_title || ""}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [searchQuery, statusFilter, uploads]);

  const metrics = [
    {
      icon: <FileText size={18} strokeWidth={2.2} />,
      label: "Total Uploads",
      value: String(uploads.length),
      note: "Resumes stored in your pipeline",
      accent: "blue",
    },
    {
      icon: <Clock3 size={18} strokeWidth={2.2} />,
      label: "Completed",
      value: String(completedUploads.length),
      note: "Analyses ready to review",
      accent: "orange",
    },
    {
      icon: <Files size={18} strokeWidth={2.2} />,
      label: "Average Score",
      value: calculateAverageScore(uploads),
      note: "Across completed resume analyses",
      accent: "purple",
    },
    {
      icon: <Upload size={18} strokeWidth={2.2} />,
      label: "Latest Upload",
      value: uploads[0] ? formatCvDate(uploads[0].created_at) : "-",
      note: uploads[0]?.filename || "No uploads yet",
      accent: "green",
    },
  ];

  return (
    <div className="site-page">
      <TopNav
        actions={[
          { label: "Dashboard", to: "/dashboard", variant: "ghost" },
          { label: "Upload New Resume", to: "/upload", variant: "primary" },
        ]}
        compact
      />
      <main className="section-spacer">
        <div className="shell report-shell">
          <div className="page-intro">
            <h1>Resume History</h1>
            <p>Track your resume iterations, compare score progression, and manage completed reports.</p>
          </div>

          <div className="metric-grid">
            {metrics.map((item) => (
              <MetricTile key={item.label} {...item} />
            ))}
          </div>

          <section className="journey-card">
            <div className="journey-header">
              <div>
                <h2>Your Progress Journey</h2>
                <p>
                  {completedUploads.length > 0
                    ? `You have ${completedUploads.length} completed analyses. Latest score: ${latestCompletedUpload?.analysis_summary?.overall_score ?? "-"} / 100.`
                    : "Upload a resume to start building your analysis history."}
                </p>
              </div>
              {completedUploads.length >= 2 ? (
                <div className="hero-actions">
                  <button
                    type="button"
                    className="nav-button primary"
                    onClick={handleCompareLatestTwo}
                  >
                    <GitCompare size={16} strokeWidth={2.2} />
                    Compare Latest 2 Versions
                  </button>
                  {selectedCompareIds.length > 0 ? (
                    <button
                      type="button"
                      className="nav-button secondary"
                      onClick={() => setSelectedCompareIds([])}
                    >
                      Clear Comparison
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          {isComparing ? (
            <section className="comparison-panel">
              <LoadingSpinner inline label="Comparing selected resume versions..." size={18} />
            </section>
          ) : null}

          {!isComparing && comparisonModel ? (
            <section className="comparison-panel" aria-label="Resume Version Comparison">
              <div className="comparison-top">
                <div>
                  <span className="section-eyebrow">Side-by-Side Progress</span>
                  <h2>Version Comparison</h2>
                </div>
                <span
                  className={`delta-badge ${comparisonModel.scoreDelta >= 0 ? "positive" : "negative"}`}
                >
                  {comparisonModel.formattedScoreDelta}
                </span>
              </div>

              <div className="comparison-summary-cards">
                <article className="comparison-version-card">
                  <small>Baseline Version</small>
                  <strong>{comparisonModel.baseline.filename}</strong>
                  <div className="comparison-stat-row">
                    <span>Overall: {comparisonModel.baseline.overall_score}/100</span>
                    <span>JD Match: {comparisonModel.baselineMatchText}</span>
                  </div>
                </article>

                <div className="comparison-arrow" aria-hidden="true">
                  <ArrowRight size={22} />
                </div>

                <article className="comparison-version-card highlight">
                  <small>Revised Version</small>
                  <strong>{comparisonModel.revised.filename}</strong>
                  <div className="comparison-stat-row">
                    <span>Overall: {comparisonModel.revised.overall_score}/100</span>
                    <span>
                      JD Match: {comparisonModel.revisedMatchText} ({comparisonModel.matchDeltaText})
                    </span>
                  </div>
                </article>
              </div>

              <div className="comparison-categories">
                {comparisonModel.categoryDeltas.map((cat) => (
                  <div key={cat.title} className="comparison-cat-tile">
                    <small>{cat.title}</small>
                    <strong>
                      {cat.baselineScore ?? "-"} → {cat.revisedScore}
                    </strong>
                    <span
                      className={`cat-delta ${
                        cat.delta === null || cat.delta === 0
                          ? "neutral"
                          : cat.delta > 0
                            ? "up"
                            : "down"
                      }`}
                    >
                      {cat.deltaLabel}
                    </span>
                  </div>
                ))}
              </div>

              <div className="keyword-columns" style={{ marginTop: "1rem" }}>
                <div className="keyword-column matched">
                  <h3>Keywords Gained ({comparisonModel.keywordsGained.length})</h3>
                  {comparisonModel.keywordsGained.length > 0 ? (
                    <div className="keyword-pill-wrap">
                      {comparisonModel.keywordsGained.map((kw) => (
                        <span key={kw} className="keyword-pill matched">
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="keyword-empty">No newly added keywords between these two versions.</p>
                  )}
                </div>

                <div className="keyword-column missing">
                  <h3>Remaining Missing Keywords ({comparisonModel.remainingMissingKeywords.length})</h3>
                  {comparisonModel.remainingMissingKeywords.length > 0 ? (
                    <div className="keyword-pill-wrap">
                      {comparisonModel.remainingMissingKeywords.map((kw) => (
                        <span key={kw} className="keyword-pill missing">
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="keyword-empty">No remaining missing JD keywords on the revised version.</p>
                  )}
                </div>
              </div>
            </section>
          ) : null}

          <section className="history-card">
            <div className="history-toolbar">
              <h2>Analysis History</h2>
              <div className="history-filters">
                <input
                  type="search"
                  className="history-search-input"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search by filename or job title..."
                />
                <div className="sample-role-pills" role="group" aria-label="Filter uploads by status">
                  {STATUS_FILTERS.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      aria-pressed={statusFilter === filter.id}
                      className={`sample-role-pill${statusFilter === filter.id ? " active" : ""}`}
                      onClick={() => setStatusFilter(filter.id)}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="history-table">
              <div className="history-header">
                <span>Resume File</span>
                <span>Upload Date</span>
                <span>Score</span>
                <span>Grade</span>
                <span>Status</span>
                <span>Actions</span>
              </div>
              {isLoading ? <p className="page-feedback">Loading...</p> : null}
              {!isLoading && message ? <p className="page-feedback error">{message}</p> : null}
              {!isLoading && !message && filteredUploads.length === 0 ? (
                <div className="empty-state">
                  <strong>
                    {uploads.length === 0
                      ? "No CV uploads yet"
                      : "No uploads match your current search or status filter"}
                  </strong>
                </div>
              ) : null}
              {filteredUploads.map((item) => (
                <HistoryRow
                  key={item.id}
                  item={buildHistoryRowViewModel(item)}
                  isSelectedForCompare={selectedCompareIds.includes(item.id)}
                  onToggleCompare={completedUploads.length >= 2 ? handleToggleCompare : undefined}
                  onRetry={handleRetryCv}
                  onDelete={handleDeleteCv}
                  isBusy={busyCvId === item.id}
                />
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
