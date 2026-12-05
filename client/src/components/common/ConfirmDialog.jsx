import { X } from "lucide-react";

export function ConfirmDialog({
  isOpen,
  title = "Confirm Action",
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirming = false,
  danger = false,
  onConfirm,
  onCancel
}) {
  if (!isOpen) return null;

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
    >
      <div className="mp-card mp-modal">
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

        <div className="mp-action-group" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="mp-btn" onClick={onCancel} disabled={confirming}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`mp-btn ${danger ? "mp-btn-danger-subtle" : "mp-btn-primary"}`}
            onClick={onConfirm}
            disabled={confirming}
          >
            {confirming ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
