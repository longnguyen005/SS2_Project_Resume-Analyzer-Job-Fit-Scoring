import { useState } from "react";
import "./SuggestionCard.css";

function getRewriteGuide(priority = "") {
  const normalized = priority.toLowerCase();
  if (normalized.includes("high")) {
    return "Rewrite formula: Built/Optimized [system or feature] using [exact stack], improving [metric/latency/reliability] by [X% or concrete outcome].";
  }
  if (normalized.includes("low")) {
    return "ATS formatting tip: Keep section headers standard (Experience, Education, Skills), align dates consistently, and avoid multi-column tables.";
  }
  return "Alignment tip: Mirror 2–3 exact domain terms from the target Job Description inside bullets backed by shipped work.";
}

export default function SuggestionCard({ title, description, priority, tone }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <article className={`suggestion-card ${tone}`}>
      <div className="suggestion-header">
        <h3>{title}</h3>
        <span className="priority-pill">{priority}</span>
      </div>
      <p>{description}</p>
      {expanded ? <p className="suggestion-guide">{getRewriteGuide(priority)}</p> : null}
      <button
        type="button"
        aria-expanded={expanded}
        className="secondary-button small"
        onClick={() => setExpanded((prev) => !prev)}
      >
        {expanded ? "Hide Rewrite Tip" : "How to Apply"}
      </button>
    </article>
  );
}
