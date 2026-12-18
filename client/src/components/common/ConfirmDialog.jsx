import { useEffect } from "react";
import { X } from "lucide-react";

export function ConfirmDialog({
  isOpen,
  title = "Confirm Action",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmingLabel = "Processing...",
  confirmIcon: ConfirmIcon = null,
  confirming = false,
  danger = false,
  error = "",
  onConfirm,
  onCancel
}) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !confirming) {
        onCancel?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, confirming, onCancel]);

  if (!isOpen) return null;

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget && !confirming) {
      onCancel?.();
    }
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      onClick={handleBackdropClick}
    >
      <div className="mp-card mp-modal mp-confirm-modal">
        <div className="mp-card-header">
          <h3 id="confirm-dialog-title" className="mp-card-title">
            {title}
          </h3>
          <button
            type="button"
            className="mp-btn mp-btn-sm"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            disabled={confirming}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p
          id="confirm-dialog-message"
          className="mp-text-muted"
          style={{ marginBottom: "var(--space-4)" }}
        >
          {message}
        </p>

        {error && (
          <div
            className="mp-alert mp-alert-danger"
            role="alert"
            style={{ marginBottom: "var(--space-4)" }}
          >
            {error}
          </div>
        )}

        <div className="mp-action-group" style={{ justifyContent: "flex-end" }}>
          <button
            type="button"
            className="mp-btn mp-btn-cancel"
            onClick={onCancel}
            disabled={confirming}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`mp-btn ${danger ? "mp-btn-danger" : "mp-btn-primary"}`}
            onClick={onConfirm}
            disabled={confirming}
          >
            {ConfirmIcon && <ConfirmIcon size={16} strokeWidth={1.75} aria-hidden="true" />}
            <span>{confirming ? confirmingLabel : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
