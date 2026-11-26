import { useEffect, useMemo, useState } from "react";
import { Link, createSearchParams, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, AlertTriangle, ChevronDown, ChevronUp, Printer, RefreshCw } from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner";
import ScoreBreakdownCard from "../components/ScoreBreakdownCard/ScoreBreakdownCard";
import SuggestionCard from "../components/SuggestionCard/SuggestionCard";
import TopNav from "../components/TopNav/TopNav";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import {
  buildContentQualityGradient,
  formatAnalysisProviderLabel,
  formatCvDateTime,
  normalizeResultData,
} from "../lib/cvReadModels";
import { CV_STATUSES, isPendingCvStatus, isProcessingCvStatus } from "../lib/cvStatusModel";
import { sampleReports } from "../lib/mockData";

export default function ResultPageConnected() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, logout } = useAuth();
  const [result, setResult] = useState(null);
  const [resultStatus, setResultStatus] = useState(CV_STATUSES.COMPLETED);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [sampleRoleId, setSampleRoleId] = useState(sampleReports[0].id);

  const [jobDescriptions, setJobDescriptions] = useState([]);
  const [selectedRescoreJdId, setSelectedRescoreJdId] = useState("");
  const [isRescoring, setIsRescoring] = useState(false);
  const [rescoreError, setRescoreError] = useState("");
  const [isAtsOpen, setIsAtsOpen] = useState(false);

  const cvId = searchParams.get("cvId");
  const isSampleMode = searchParams.get("demo") === "sample";

  const activeSample = useMemo(
    () => sampleReports.find((item) => item.id === sampleRoleId) || sampleReports[0],
    [sampleRoleId],
  );

  useEffect(() => {
    if (isSampleMode) {
      setIsLoading(false);
      setMessage("");
      setResultStatus(CV_STATUSES.COMPLETED);
      setResult(normalizeResultData(activeSample.data));
      return;
    }

    if (!cvId) {
      setIsLoading(false);
      setResult(null);
      setResultStatus(CV_STATUSES.PENDING);
      setMessage("No CV result was selected. Upload a resume or explore the interactive sample report.");
      return;
    }

    loadResult();
  }, [cvId, isSampleMode, activeSample]);

  useEffect(() => {
    if (!isAuthenticated || isSampleMode || !cvId) {
      return;
    }
    let cancelled = false;
    apiRequest("/jd")
      .then((items) => {
        if (!cancelled && Array.isArray(items)) {
          setJobDescriptions(items);
          setSelectedRescoreJdId((current) =>
            current && !items.some((jd) => jd.id === current) ? "" : current,
          );
        }
      })
      .catch(() => {
        // Non-blocking for result report rendering
      });
    return () => {
      cancelled = true;
    };
  }, [cvId, isAuthenticated, isSampleMode]);

  async function loadResult() {
    if (!cvId) {
      return;
    }
    setIsLoading(true);
    setMessage("");

    try {
      const data = await apiRequest(`/cv/${cvId}/result`);
      const normalized = normalizeResultData(data);
      setResult(normalized);
      setSelectedRescoreJdId(normalized.job_description_id || "");
      setResultStatus(CV_STATUSES.COMPLETED);
    } catch (error) {
      if (error.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }

      if (error.status === 409) {
        setResult(null);
        setResultStatus(CV_STATUSES.PROCESSING);
        setMessage(
          error.message ||
            "The analysis is not completed yet. Please return to the processing page and wait a little longer.",
        );
      } else {
        setResult(null);
        setResultStatus(CV_STATUSES.FAILED);
        setMessage(error.message || "Unable to load CV result.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRescore() {
    if (!cvId || isRescoring) {
      return;
    }
    setIsRescoring(true);
    setRescoreError("");
    try {
      await apiRequest(`/cv/${cvId}/reanalyze`, {
        method: "POST",
        body: JSON.stringify({
          job_description_id: selectedRescoreJdId || null,
          clear_job_description: !selectedRescoreJdId,
        }),
      });
      navigate({
        pathname: "/processing",
        search: createSearchParams({ cvId }).toString(),
      });
    } catch (error) {
      if (error.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      setRescoreError(error.message || "Unable to start re-scoring right now.");
    } finally {
      setIsRescoring(false);
    }
  }

  function handleExportPdf() {
    window.print();
  }

  const processingSearch = useMemo(() => {
    if (!cvId) {
      return "";
    }
    return createSearchParams({ cvId }).toString();
  }, [cvId]);

  const canReturnToProcessing =
    Boolean(cvId) && (isPendingCvStatus(resultStatus) || isProcessingCvStatus(resultStatus));

  const ringStyle = useMemo(() => {
    const score = result?.overall_score ?? 0;
    const degrees = Math.max(0, Math.min(score, 100)) * 3.6;
    return {
      background: `conic-gradient(var(--blue) 0 ${degrees}deg, #e4ebfb ${degrees}deg 360deg)`,
    };
  }, [result]);

  const pieStyle = useMemo(
    () => ({
      background: buildContentQualityGradient(result?.content_quality),
    }),
    [result],
  );

  if (isLoading) {
    return <LoadingSpinner fullScreen label="Loading CV result..." />;
  }

  const topActions = isAuthenticated
    ? [
        { label: "View History", to: "/history", variant: "ghost" },
        { label: "Upload New CV", to: "/upload", variant: "primary" },
      ]
    : [
        { label: "Back to Home", to: "/", variant: "ghost" },
        { label: "Sign In to Upload", to: "/login", variant: "primary" },
      ];

  return (
    <div className="site-page">
      <TopNav actions={topActions} compact />
      <main className="section-spacer">
        <div className="shell report-shell">
          {isSampleMode ? (
            <section className="sample-showcase-banner print-hide" aria-label="Interactive Sample Showcase">
              <div className="sample-showcase-header">
                <div>
                  <span className="section-badge">Interactive Sample Showcase</span>
                  <h2>Compare Job-Fit Scoring Across Candidate Profiles</h2>
                  <p>Target JD: {activeSample.targetJd}</p>
                </div>
                <Link className="nav-button primary" to={isAuthenticated ? "/upload" : "/login"}>
                  {isAuthenticated ? "Analyze My Resume" : "Sign In to Analyze Yours"}
                </Link>
              </div>
              <div className="sample-role-pills" role="group" aria-label="Sample candidate profiles">
                {sampleReports.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={preset.id === sampleRoleId}
                    className={`sample-role-pill${preset.id === sampleRoleId ? " active" : ""}`}
                    onClick={() => setSampleRoleId(preset.id)}
                  >
                    {preset.roleLabel}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {message ? (
            <section className="report-section">
              <div className="empty-state">
                <strong>{message}</strong>
                <div className="hero-actions">
                  {canReturnToProcessing ? (
                    <Link className="nav-button primary" to={`/processing?${processingSearch}`}>
                      Back to Processing
                    </Link>
                  ) : null}
                  {cvId ? (
                    <button type="button" className="nav-button secondary" onClick={loadResult}>
                      Retry Loading Result
                    </button>
                  ) : (
                    <Link className="nav-button secondary" to="/result?demo=sample">
                      View Sample Report
                    </Link>
                  )}
                  <Link className={canReturnToProcessing ? "nav-button outline" : "nav-button primary"} to="/upload">
                    Upload Another Resume
                  </Link>
                </div>
              </div>
            </section>
          ) : null}

          {!message && result ? (
            <>
              <div className="report-heading-bar">
                <div className="report-heading">
                  <h1>Resume Analysis Report</h1>
                  <p>
                    {result.filename} · {formatCvDateTime(result.analyzed_at)}
                  </p>
                  {result.analysis_provider ? (
                    <p>Analysis source: {formatAnalysisProviderLabel(result.analysis_provider)}</p>
                  ) : null}
                </div>
                <div className="report-header-actions print-hide">
                  <button type="button" className="nav-button secondary" onClick={handleExportPdf}>
                    <Printer size={16} strokeWidth={2.1} />
                    Export PDF
                  </button>
                </div>
              </div>

              <section className="overview-panel">
                <div>
                  <div className="overview-badges">
                    <p className="section-eyebrow">Overall Resume Score</p>
                    {result.jd_match_rate !== null ? (
                      <span className="jd-match-badge">{result.jd_match_rate}% JD Match</span>
                    ) : null}
                  </div>
                  <div className="hero-score">
                    <strong>{result.overall_score}</strong>
                    <span>/100</span>
                  </div>
                  <span className="grade-pill">{result.grade}</span>
                  <p style={{ marginTop: "0.65rem" }}>{result.summary}</p>
                </div>
                <div className="ring-visual">
                  <div className="ring-circle" style={ringStyle}>
                    <div className="ring-inner" />
                  </div>
                </div>
              </section>

              <section className="report-section keyword-matrix-card">
                <div className="keyword-matrix-header">
                  <div>
                    <span className="section-eyebrow">ATS Alignment</span>
                    <h2>Keyword Gap Matrix</h2>
                    <p>
                      {result.job_description_title
                        ? `Target Role: ${result.job_description_title}`
                        : "General ATS Skill Detection (link a Job Description below to see missing target keywords)"}
                    </p>
                  </div>
                  <div className="keyword-rate-box">
                    <small>JD Keyword Match</small>
                    <strong>{result.jd_match_rate !== null ? `${result.jd_match_rate}%` : "General"}</strong>
                  </div>
                </div>

                <div className="keyword-columns">
                  <div className="keyword-column matched">
                    <h3>Matched Keywords ({result.matched_keywords.length})</h3>
                    {result.matched_keywords.length > 0 ? (
                      <div className="keyword-pill-wrap">
                        {result.matched_keywords.map((kw) => (
                          <span key={kw} className="keyword-pill matched">
                            {kw}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="keyword-empty">No canonical stack keywords detected yet.</p>
                    )}
                  </div>

                  <div className="keyword-column missing">
                    <h3>Missing Target Keywords ({result.missing_keywords.length})</h3>
                    {result.missing_keywords.length > 0 ? (
                      <div className="keyword-pill-wrap">
                        {result.missing_keywords.map((kw) => (
                          <span key={kw} className="keyword-pill missing">
                            {kw}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="keyword-empty">
                        {result.job_description_title
                          ? "All tracked target keywords are present in your resume."
                          : "Select a target Job Description below to uncover missing role keywords."}
                      </p>
                    )}
                  </div>
                </div>

                {isAuthenticated && !isSampleMode && cvId ? (
                  <div className="rescore-bar print-hide">
                    <div className="rescore-field">
                      <label htmlFor="rescore-jd-select">Target JD for re-scoring</label>
                      <select
                        id="rescore-jd-select"
                        aria-label="Target JD for re-scoring"
                        value={selectedRescoreJdId}
                        onChange={(event) => setSelectedRescoreJdId(event.target.value)}
                      >
                        <option value="">General ATS Evaluation (No JD)</option>
                        {jobDescriptions.map((jd) => (
                          <option key={jd.id} value={jd.id}>
                            {jd.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="rescore-actions">
                      <button
                        type="button"
                        className="nav-button primary"
                        onClick={handleRescore}
                        disabled={isRescoring}
                      >
                        <RefreshCw size={15} strokeWidth={2.2} />
                        {isRescoring ? "Re-scoring..." : "Re-score Resume"}
                      </button>
                      <Link className="nav-button secondary" to="/job-descriptions">
                        Manage JDs
                      </Link>
                    </div>
                    {rescoreError ? <p className="page-feedback error">{rescoreError}</p> : null}
                  </div>
                ) : null}
              </section>

              <section className="report-section">
                <h2>Score Breakdown</h2>
                <div className="score-grid">
                  {result.breakdown.map((item) => (
                    <ScoreBreakdownCard key={item.title} {...item} />
                  ))}
                </div>
              </section>

              <section className="chart-grid">
                <article className="chart-card">
                  <h3>Skills Analysis</h3>
                  <p>Breakdown of your key competencies</p>
                  <div className="bar-chart">
                    {result.skill_chart.map((bar) => (
                      <div key={bar.label} className="bar-item">
                        <div className="bar-track">
                          <span style={{ height: `${bar.value}%` }} />
                        </div>
                        <small>{bar.label}</small>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="chart-card">
                  <h3>Content Quality</h3>
                  <p>Distribution of resume content quality</p>
                  <div className="pie-visual">
                    <div className="pie-circle" style={pieStyle} />
                  </div>
                  <div className="legend-list">
                    {result.content_quality.map((item) => (
                      <div key={item.label} className="legend-item">
                        <span className={`legend-dot ${item.tone}`} />
                        <span>
                          {item.label}: {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              </section>

              <section className="feedback-grid">
                <article className="feedback-card positive-card">
                  <h3>Strengths</h3>
                  <ul>
                    {result.strengths.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </article>

                <article className="feedback-card warning-card">
                  <h3>Areas for Improvement</h3>
                  <ul>
                    {result.improvements.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </article>
              </section>

              <section className="report-section">
                <div className="section-heading">
                  <p className="section-eyebrow">AI-Powered Suggestions</p>
                  <h2>Actionable recommendations to improve your resume score</h2>
                </div>
                <div className="suggestion-list">
                  {result.suggestions.map((item) => (
                    <SuggestionCard key={item.title} {...item} />
                  ))}
                </div>
              </section>

              {(result.ats_checks.length > 0 || result.extracted_text_preview) ? (
                <section className="report-section ats-inspector-card">
                  <button
                    type="button"
                    className="ats-inspector-toggle"
                    aria-expanded={isAtsOpen}
                    onClick={() => setIsAtsOpen((open) => !open)}
                  >
                    <div>
                      <span className="section-eyebrow">Parser Diagnostics</span>
                      <h2>What the ATS Sees</h2>
                      <p>Inspect structural readability checks and raw plain text extracted from your file</p>
                    </div>
                    <span className="nav-button secondary small print-hide">
                      {isAtsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      {isAtsOpen ? "Hide Inspector" : "Open Inspector"}
                    </span>
                  </button>

                  <div className={`ats-inspector-body${isAtsOpen ? "" : " is-collapsed"}`}>
                    {result.ats_checks.length > 0 ? (
                      <div className="ats-checks-grid">
                        {result.ats_checks.map((check) => (
                          <article key={check.label} className={`ats-check-item ${check.status}`}>
                            <div className="ats-check-head">
                              {check.status === "pass" ? (
                                <CheckCircle2 size={17} strokeWidth={2.2} />
                              ) : (
                                <AlertTriangle size={17} strokeWidth={2.2} />
                              )}
                              <strong>{check.label}</strong>
                              <span className={`ats-status-tag ${check.status}`}>
                                {check.status === "pass" ? "Pass" : "Needs Attention"}
                              </span>
                            </div>
                            <p>{check.detail}</p>
                          </article>
                        ))}
                      </div>
                    ) : null}

                    {result.extracted_text_preview ? (
                      <div className="ats-raw-wrap">
                        <strong>Extracted Plain Text Preview</strong>
                        <pre className="ats-raw-preview">{result.extracted_text_preview}</pre>
                      </div>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section className="cta-banner compact-banner print-hide">
                <h2>Ready to optimize your resume?</h2>
                <p>Apply these suggestions and upload another version to compare your progress.</p>
                <div className="hero-actions center-actions">
                  <Link className="nav-button secondary large" to={isAuthenticated ? "/upload" : "/login"}>
                    {isAuthenticated ? "Upload New Version" : "Sign In to Upload"}
                  </Link>
                  {isAuthenticated ? (
                    <Link className="nav-button outline large" to="/history">
                      View History & Compare
                    </Link>
                  ) : null}
                </div>
              </section>
            </>
          ) : null}

          {!message && !result ? (
            <section className="report-section">
              <div className="empty-state">
                <strong>No result data is available for this CV yet.</strong>
                <p>Please upload again or return from the processing flow.</p>
                {cvId ? (
                  <Link className="nav-button primary" to={`/processing?${processingSearch}`}>
                    Back to Processing
                  </Link>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}
