import { useEffect, useState } from "react";
import { X } from "lucide-react";

export function ContactBulkCompanyModal({
  isOpen,
  selectedCount,
  companies = [],
  busy = false,
  onConfirm,
  onClose
}) {
  const [targetCompanyId, setTargetCompanyId] = useState("");
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTargetCompanyId("");
      setConfirmStep(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) {
        onClose?.();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const selectedCompany = companies.find((c) => c._id === targetCompanyId) || null;

  const handleContinue = (event) => {
    event.preventDefault();
    if (!targetCompanyId || busy) return;
    if (!confirmStep) {
      setConfirmStep(true);
      return;
    }
    onConfirm(targetCompanyId);
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-change-company-title"
    >
      <div className="mp-card mp-modal mp-confirm-modal">
        <div className="mp-card-header">
          <h3 id="bulk-change-company-title" className="mp-card-title">
            Change Company
          </h3>
          <button
            type="button"
            className="mp-btn mp-btn-sm"
            onClick={onClose}
            aria-label="Close change company modal"
            disabled={busy}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="mp-text-muted" style={{ marginBottom: "var(--space-4)" }}>
          Reassign {selectedCount} selected {selectedCount === 1 ? "contact" : "contacts"} to
          another accessible company.
        </p>

        <form onSubmit={handleContinue} className="mp-form">
          <div className="mp-field">
            <label className="mp-label" htmlFor="bulk-target-company-select">
              Destination Company
            </label>
            <select
              id="bulk-target-company-select"
              className="mp-select"
              value={targetCompanyId}
              onChange={(e) => {
                setTargetCompanyId(e.target.value);
                setConfirmStep(false);
              }}
              disabled={busy}
            >
              <option value="">Select destination company...</option>
              {companies.map((comp) => (
                <option key={comp._id} value={comp._id}>
                  {comp.name}
                </option>
              ))}
            </select>
          </div>

          {confirmStep && selectedCompany && (
            <div className="mp-co-banner" role="status">
              <p className="mp-text-muted" style={{ margin: 0 }}>
                Confirm moving {selectedCount} selected{" "}
                {selectedCount === 1 ? "contact" : "contacts"} to{" "}
                <strong>{selectedCompany.name}</strong>?
              </p>
            </div>
          )}

          <div className="mp-action-group" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="mp-btn mp-btn-cancel"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="mp-btn mp-btn-primary"
              disabled={!targetCompanyId || busy}
            >
              {busy ? "Updating..." : confirmStep ? "Confirm Company Change" : "Review Change"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
