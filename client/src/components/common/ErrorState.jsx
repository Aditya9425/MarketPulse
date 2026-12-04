import { AlertCircle, RefreshCw } from "lucide-react";

export function ErrorState({
  title = "Something went wrong",
  message = "Unable to load data. Please try again.",
  onRetry
}) {
  return (
    <div className="mp-state-box mp-state-error" role="alert">
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <AlertCircle size={18} aria-hidden="true" />
        <strong>{title}</strong>
      </div>
      <p className="text-secondary" style={{ margin: 0 }}>
        {message}
      </p>
      {typeof onRetry === "function" && (
        <button type="button" className="mp-btn" onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}
