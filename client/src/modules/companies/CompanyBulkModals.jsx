import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { normalizeApiError } from "../../services/api.js";
import { ROLE_LABELS } from "../../utils/roles.js";
import { listAssignableUsers } from "../users/users.service.js";
import { COMPANY_STATUSES } from "./companies.service.js";

export function CompanyBulkAssignModal({
  isOpen,
  selectedCount,
  busy = false,
  onConfirm,
  onClose
}) {
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedRepId, setSelectedRepId] = useState("");

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    setSelectedRepId("");
    setLoadError("");
    setLoadingUsers(true);

    listAssignableUsers()
      .then((list) => {
        if (!active) return;
        setUsers(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!selectedRepId || busy) return;
    onConfirm(selectedRepId);
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-assign-title"
    >
      <div className="mp-card mp-modal mp-confirm-modal">
        <div className="mp-card-header">
          <h3 id="bulk-assign-title" className="mp-card-title">
            Assign Sales Representative
          </h3>
          <button
            type="button"
            className="mp-btn mp-btn-sm"
            onClick={onClose}
            aria-label="Close assign modal"
            disabled={busy}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="mp-text-muted" style={{ marginBottom: "var(--space-4)" }}>
          Assign a sales representative to {selectedCount} selected{" "}
          {selectedCount === 1 ? "company" : "companies"}.
        </p>

        {loadError && (
          <div
            className="mp-alert mp-alert-danger"
            role="alert"
            style={{ marginBottom: "var(--space-4)" }}
          >
            {loadError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mp-form">
          <div className="mp-field">
            <label className="mp-label" htmlFor="bulk-assign-rep-select">
              Sales Representative
            </label>
            <select
              id="bulk-assign-rep-select"
              className="mp-select"
              value={selectedRepId}
              onChange={(e) => setSelectedRepId(e.target.value)}
              disabled={loadingUsers || busy}
            >
              <option value="">
                {loadingUsers ? "Loading representatives..." : "Select sales representative..."}
              </option>
              {users.map((rep) => (
                <option key={rep._id || rep.id} value={rep._id || rep.id}>
                  {rep.firstName} {rep.lastName} ({ROLE_LABELS[rep.role] || rep.role})
                </option>
              ))}
            </select>
          </div>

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
              disabled={!selectedRepId || loadingUsers || busy}
            >
              {busy ? "Assigning..." : "Confirm"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CompanyBulkStatusModal({
  isOpen,
  selectedCount,
  busy = false,
  onConfirm,
  onClose
}) {
  const [nextStatus, setNextStatus] = useState(COMPANY_STATUSES[0]);

  useEffect(() => {
    if (isOpen) {
      setNextStatus(COMPANY_STATUSES[0]);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!nextStatus || busy) return;
    onConfirm(nextStatus);
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-status-title"
    >
      <div className="mp-card mp-modal mp-confirm-modal">
        <div className="mp-card-header">
          <h3 id="bulk-status-title" className="mp-card-title">
            Change Account Status
          </h3>
          <button
            type="button"
            className="mp-btn mp-btn-sm"
            onClick={onClose}
            aria-label="Close status modal"
            disabled={busy}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="mp-text-muted" style={{ marginBottom: "var(--space-4)" }}>
          Update account status for {selectedCount} selected{" "}
          {selectedCount === 1 ? "company" : "companies"}.
        </p>

        <form onSubmit={handleSubmit} className="mp-form">
          <div className="mp-field">
            <label className="mp-label" htmlFor="bulk-status-select">
              New Account Status
            </label>
            <select
              id="bulk-status-select"
              className="mp-select"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              disabled={busy}
            >
              {COMPANY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-action-group" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="mp-btn mp-btn-cancel"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </button>
            <button type="submit" className="mp-btn mp-btn-primary" disabled={!nextStatus || busy}>
              {busy ? "Updating..." : "Confirm Status Change"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
