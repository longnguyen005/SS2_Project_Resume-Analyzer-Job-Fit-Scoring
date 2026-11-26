import { Link } from "react-router-dom";
import { getCvStatusClassName, isFailedCvStatus, isProcessingCvStatus } from "../../lib/cvStatusModel";
import "./HistoryRow.css";

export default function HistoryRow({
  item,
  isSelectedForCompare = false,
  onToggleCompare,
  onRetry,
  onDelete,
  isBusy = false,
}) {
  const statusClassName = `status-pill${getCvStatusClassName(item.status)}`;
  const isProcessing = isProcessingCvStatus(item.status);
  const isFailed = isFailedCvStatus(item.status);

  return (
    <div className={`history-row${isSelectedForCompare ? " selected-compare-row" : ""}`}>
      <div className="history-file">
        <span className="feature-icon blue">CV</span>
        <div>
          <strong>{item.file}</strong>
          <small>
            {item.size}
            {item.jobDescriptionTitle ? ` · ${item.jobDescriptionTitle}` : ""}
          </small>
        </div>
      </div>
      <span>{item.date}</span>
      <div>
        <strong>{item.score}</strong>
        <small>{item.jdMatchRate !== null ? `JD fit: ${item.jdMatchRate}%` : "Overall score"}</small>
      </div>
      <div>
        <strong>{item.grade}</strong>
        <small>Analysis grade</small>
      </div>
      <span className={statusClassName}>{item.statusLabel}</span>
      <div className="history-meta history-row-actions">
        {item.canViewResult ? (
          <Link className="table-button" to={`/result?cvId=${item.id}`}>
            View Result
          </Link>
        ) : isFailed && onRetry ? (
          <button
            type="button"
            className="table-button"
            onClick={() => onRetry(item)}
            disabled={isBusy}
          >
            Retry
          </button>
        ) : (
          <Link className="table-button" to={`/processing?cvId=${item.id}`}>
            Track Progress
          </Link>
        )}

        {item.canViewResult && onToggleCompare ? (
          <button
            type="button"
            className={`table-button secondary-action${isSelectedForCompare ? " active" : ""}`}
            onClick={() => onToggleCompare(item.id)}
            aria-pressed={isSelectedForCompare}
          >
            {isSelectedForCompare ? "Selected" : "Compare"}
          </button>
        ) : null}

        {onDelete && !isProcessing ? (
          <button
            type="button"
            className="table-button danger-action"
            onClick={() => onDelete(item)}
            disabled={isBusy}
            aria-label={`Delete ${item.file}`}
          >
            Delete
          </button>
        ) : null}
      </div>
    </div>
  );
}
