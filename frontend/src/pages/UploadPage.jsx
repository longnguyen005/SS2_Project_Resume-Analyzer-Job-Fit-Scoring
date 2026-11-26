import { useEffect, useState } from "react";
import { Link, createSearchParams, useNavigate } from "react-router-dom";
import LoadingSpinner from "../components/LoadingSpinner";
import TopNav from "../components/TopNav/TopNav";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import { ROLE_JD_TEMPLATES } from "../lib/demoStore";
import { Upload, Check, Shield, Sparkles } from "lucide-react";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["pdf", "docx"]);

const uploadHighlights = [
  { icon: Check, title: "Instant Analysis", description: "Get results in seconds" },
  { icon: Shield, title: "Secure & Private", description: "Your data is protected" },
  { icon: Sparkles, title: "AI-Powered", description: "Advanced algorithms" },
];

const tips = [
  "Ensure your resume is in PDF or DOCX format",
  "Make sure the text is selectable and not just images",
  "Include all relevant sections: experience, education, skills",
  "Use a clean resume format for better analysis",
];

export default function UploadPage() {
  const { logout } = useAuth();
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [jobDescriptions, setJobDescriptions] = useState([]);
  const [jdMode, setJdMode] = useState("saved");
  const [selectedJobDescriptionId, setSelectedJobDescriptionId] = useState("");
  const [inlineJdTitle, setInlineJdTitle] = useState("");
  const [inlineJdText, setInlineJdText] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    loadJobDescriptions();
  }, []);

  async function loadJobDescriptions() {
    try {
      const items = await apiRequest("/jd");
      setJobDescriptions(items);
    } catch (error) {
      handleProtectedPageError(error, "Unable to load the job description to link with the CV.");
    }
  }

  function getFileExtension(name = "") {
    const dotIndex = name.lastIndexOf(".");
    return dotIndex > 0 ? name.slice(dotIndex + 1).toLowerCase() : "";
  }

  function validateAndSelectFile(candidate) {
    if (!candidate) {
      setFile(null);
      return;
    }

    const extension = getFileExtension(candidate.name || "");
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      setFile(null);
      setMessageType("error");
      setMessage("Only PDF and DOCX files are supported.");
      return;
    }

    if (candidate.size > MAX_FILE_SIZE_BYTES) {
      setFile(null);
      setMessageType("error");
      setMessage("File size exceeds the 10MB limit.");
      return;
    }

    setFile(candidate);
    setMessage("");
    setMessageType("");
  }

  function handleFileChange(event) {
    const selected = event.target.files?.[0] || null;
    validateAndSelectFile(selected);
    if (selected) {
      const ext = getFileExtension(selected.name || "");
      if (!ALLOWED_EXTENSIONS.has(ext) || selected.size > MAX_FILE_SIZE_BYTES) {
        event.target.value = "";
      }
    }
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    validateAndSelectFile(event.dataTransfer?.files?.[0] || null);
  }

  async function handleStartAnalysis() {
    if (!file) {
      setMessageType("error");
      setMessage("Please select a file before uploading.");
      return;
    }

    if (jdMode === "inline" && (inlineJdTitle.trim() || inlineJdText.trim())) {
      if (inlineJdTitle.trim().length < 2 || inlineJdText.trim().length < 20) {
        setMessageType("error");
        setMessage("Please enter a job title and at least 20 characters of job description text.");
        return;
      }
    }

    setIsUploading(true);
    setMessage("");

    try {
      let resolvedJdId = jdMode === "saved" ? selectedJobDescriptionId : "";
      if (jdMode === "inline" && inlineJdTitle.trim() && inlineJdText.trim()) {
        const createdJd = await apiRequest("/jd", {
          method: "POST",
          body: JSON.stringify({
            title: inlineJdTitle.trim(),
            description_text: inlineJdText.trim(),
          }),
        });
        resolvedJdId = createdJd.id;
        setJobDescriptions((prev) => [createdJd, ...prev]);
        setSelectedJobDescriptionId(createdJd.id);
        setJdMode("saved");
        setInlineJdTitle("");
        setInlineJdText("");
      }

      const formData = new FormData();
      formData.append("file", file);
      if (resolvedJdId) {
        formData.append("job_description_id", resolvedJdId);
      }

      const data = await apiRequest("/cv/upload", {
        method: "POST",
        body: formData,
      });

      setMessageType("success");
      setMessage(`Upload successful: ${data.filename}. Redirecting to the processing page...`);
      navigate({
        pathname: "/processing",
        search: createSearchParams({ cvId: data.id }).toString(),
      });
    } catch (error) {
      handleProtectedPageError(error, "Unable to upload CV");
    } finally {
      setIsUploading(false);
    }
  }

  function handleProtectedPageError(error, fallbackMessage) {
    if (error.status === 401) {
      logout();
      navigate("/login", { replace: true });
      return;
    }

    setMessageType("error");
    setMessage(error.message || fallbackMessage);
  }

  return (
    <div className="site-page">
      <TopNav
        actions={[
          { label: "Back to Home", to: "/", variant: "ghost" },
          { label: "History", to: "/history", variant: "secondary" },
        ]}
        compact
      />
      <main className="section-spacer">
        <div className="shell narrow-shell upload-shell">
          <div className="page-intro center">
            <h1>Upload Your Resume</h1>
            <p>Upload your resume to get instant AI-powered analysis and feedback</p>
          </div>

          <section className="upload-card">
            <label
              className={`dropzone${isDragging ? " dragging" : ""}`}
              onDragEnter={handleDragOver}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input type="file" accept=".pdf,.docx" onChange={handleFileChange} />
              <span className="dropzone-icon">
                <Upload size={18} strokeWidth={2.2} />
              </span>
              <h2>Drag and drop your resume here</h2>
              <p>or click to browse files</p>
              <span className="nav-button primary small">Browse Files</span>
              <small>Supported formats: PDF, DOCX (Max 10MB)</small>
              {file ? <strong className="selected-file">Selected file: {file.name}</strong> : null}
            </label>

            <div className="jd-mode-box">
              <div className="jd-mode-header">
                <span>Target Job Description (optional — unlocks Keyword Gap Matrix)</span>
                <div className="sample-role-pills" role="group" aria-label="Job description input mode">
                  <button
                    type="button"
                    aria-pressed={jdMode === "saved"}
                    className={`sample-role-pill${jdMode === "saved" ? " active" : ""}`}
                    onClick={() => setJdMode("saved")}
                  >
                    Select Saved JD
                  </button>
                  <button
                    type="button"
                    aria-pressed={jdMode === "inline"}
                    className={`sample-role-pill${jdMode === "inline" ? " active" : ""}`}
                    onClick={() => setJdMode("inline")}
                  >
                    Paste New JD Inline
                  </button>
                </div>
              </div>

              {jdMode === "saved" ? (
                <label className="auth-field">
                  <span>Saved Job Description</span>
                  <select
                    value={selectedJobDescriptionId}
                    onChange={(event) => setSelectedJobDescriptionId(event.target.value)}
                  >
                    <option value="">No linked job description</option>
                    {jobDescriptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="jd-form-stack" style={{ marginTop: "0.75rem" }}>
                  <div className="sample-role-pills" aria-label="Quick JD role templates">
                    {ROLE_JD_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        className="sample-role-pill"
                        onClick={() => {
                          setInlineJdTitle(tpl.title);
                          setInlineJdText(tpl.description_text);
                        }}
                      >
                        + {tpl.shortLabel}
                      </button>
                    ))}
                  </div>
                  <label className="auth-field">
                    <span>Target Role Title</span>
                    <input
                      value={inlineJdTitle}
                      onChange={(event) => setInlineJdTitle(event.target.value)}
                      placeholder="e.g. Senior Fullstack Engineer"
                    />
                  </label>
                  <label className="auth-field">
                    <span>Job Description Text</span>
                    <textarea
                      rows="5"
                      value={inlineJdText}
                      onChange={(event) => setInlineJdText(event.target.value)}
                      placeholder="Paste target role responsibilities, required tech stack, and qualifications..."
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="upload-highlight-grid">
              {uploadHighlights.map((item) => {
                const Icon = item.icon;

                return (
                  <article key={item.title} className="upload-highlight">
                    <span className="feature-icon blue">
                      <Icon size={18} strokeWidth={2.2} />
                    </span>
                    <div className="feature-text">
                      <strong>{item.title}</strong>
                      <small>{item.description}</small>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="upload-actions">
              <button
                type="button"
                className="nav-button primary large upload-primary-action"
                onClick={handleStartAnalysis}
                disabled={isUploading}
              >
                {isUploading ? (
                  <>
                    <LoadingSpinner inline size={16} label="" />
                    Uploading...
                  </>
                ) : (
                  "Start Analysis"
                )}
              </button>
              <Link className="nav-button secondary large upload-secondary-action" to="/job-descriptions">
                Manage Job Descriptions
              </Link>
            </div>
            {message ? <p className={`page-feedback ${messageType}`}>{message}</p> : null}
          </section>

          <section className="tips-card">
            <h3>Tips for best results:</h3>
            <ul>
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
