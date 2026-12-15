import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Building2, X } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { addCampaignAudience, getCampaignAudience } from "./campaigns.service.js";

function formatLocation(location) {
  if (!location) return "—";
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

export function CampaignAudienceModal({
  isOpen,
  campaignId,
  campaignName,
  onClose,
  onUpdated,
  onRefreshNeeded
}) {
  const [matchingCompanies, setMatchingCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [partialResult, setPartialResult] = useState(null);
  const [auditFailure, setAuditFailure] = useState(null);
  const [submitError, setSubmitError] = useState("");

  const abortRef = useRef(null);

  const loadCandidates = useCallback(async () => {
    if (!isOpen || !campaignId) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError("");
    try {
      const data = await getCampaignAudience(
        campaignId,
        { page, limit: 10 },
        { signal: controller.signal }
      );
      setMatchingCompanies(data.matchingCompanies || []);
      setMeta(data.meta || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      setError(normalizeApiError(err).message);
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [isOpen, campaignId, page]);

  useEffect(() => {
    if (isOpen) {
      setSelectedIds([]);
      setPartialResult(null);
      setAuditFailure(null);
      setSubmitError("");
      loadCandidates();
    } else {
      abortRef.current?.abort();
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen, loadCandidates]);

  if (!isOpen) return null;

  const toggleCompany = (companyId) => {
    setSelectedIds((prev) =>
      prev.includes(companyId) ? prev.filter((id) => id !== companyId) : [...prev, companyId]
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || selectedIds.length === 0) return;

    setSubmitting(true);
    setSubmitError("");
    setPartialResult(null);
    setAuditFailure(null);

    try {
      const result = await addCampaignAudience(campaignId, { companyIds: selectedIds });
      if (result.partialSuccess || result.httpStatus === 207) {
        setPartialResult(result);
        setSelectedIds([]);
        if (onRefreshNeeded) await onRefreshNeeded();
        await loadCandidates();
      } else {
        if (onUpdated) await onUpdated(result);
      }
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.code === "CAMPAIGN_AUDIENCE_AUDIT_FAILED") {
        const detail = Array.isArray(normalized.details) ? normalized.details[0] || {} : {};
        setAuditFailure({
          message: normalized.message,
          addedCompanyIds: detail.addedCompanyIds || [],
          skippedDuplicateIds: detail.skippedDuplicateIds || [],
          failedCompanyId: detail.failedCompanyId || null,
          associatedCount: detail.associatedCount ?? null,
          associatedCountConfirmed: detail.associatedCountConfirmed ?? false,
          primaryError: detail.primaryError || null,
          secondaryError: detail.secondaryError || null
        });
        setSelectedIds([]);
        if (onRefreshNeeded) await onRefreshNeeded();
        await loadCandidates();
      } else {
        setSubmitError(normalized.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audience-modal-title"
    >
      <div className="mp-card mp-modal mp-modal-wide">
        <div className="mp-card-header">
          <div>
            <h3 id="audience-modal-title" className="mp-card-title">
              Add Companies to Audience
            </h3>
            {campaignName && <p className="mp-text-muted">{campaignName}</p>}
          </div>
          <button
            type="button"
            className="mp-btn"
            onClick={onClose}
            aria-label="Close audience modal"
            disabled={submitting}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {partialResult && (
          <div className="mp-alert mp-alert-warning" role="status">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <strong>Partial success (HTTP 207):</strong> {partialResult.addedCount} added,{" "}
              {partialResult.skippedCount} duplicate(s) skipped
              {partialResult.failedCompanyId ? `, 1 failed (${partialResult.failedCompanyId})` : ""}
              .
              {partialResult.associatedCount !== null &&
                partialResult.associatedCount !== undefined && (
                  <span> Active audience count: {partialResult.associatedCount}.</span>
                )}
            </div>
          </div>
        )}

        {auditFailure && (
          <div className="mp-alert mp-alert-danger" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <strong>Partial persistence with audit/count failure:</strong> {auditFailure.message}
              {auditFailure.addedCompanyIds.length > 0 && (
                <div>
                  Persisted company IDs: {auditFailure.addedCompanyIds.join(", ")}. The audience
                  list has been refreshed before any retry.
                </div>
              )}
              {auditFailure.failedCompanyId && (
                <div>Failed company ID: {auditFailure.failedCompanyId}</div>
              )}
              {auditFailure.secondaryError && <div>Detail: {auditFailure.secondaryError}</div>}
            </div>
          </div>
        )}

        {submitError && <ErrorState message={submitError} />}

        <form onSubmit={handleSubmit} className="mp-stack">
          {error && <ErrorState message={error} onRetry={loadCandidates} />}

          {loading ? (
            <LoadingState message="Loading matching companies..." />
          ) : matchingCompanies.length === 0 ? (
            <div className="mp-empty-state">
              <Building2 size={24} aria-hidden="true" />
              <h4>No matching active companies found</h4>
              <p className="mp-text-muted">
                No active companies match this campaign&apos;s targeting criteria.
              </p>
            </div>
          ) : (
            <>
              <div className="mp-table-wrap">
                <table className="mp-table">
                  <thead>
                    <tr>
                      <th>Select</th>
                      <th>Company</th>
                      <th>Industry</th>
                      <th>Location</th>
                      <th>Intent</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchingCompanies.map((company) => {
                      const isAssociated = Boolean(company.isAssociated);
                      const checked = selectedIds.includes(company._id);
                      return (
                        <tr key={company._id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${company.name}`}
                              checked={checked}
                              disabled={isAssociated || submitting}
                              onChange={() => toggleCompany(company._id)}
                            />
                          </td>
                          <td>
                            <strong>{company.name}</strong>
                          </td>
                          <td>{company.industry || "—"}</td>
                          <td>{formatLocation(company.location)}</td>
                          <td>{company.intentScore ?? 0}</td>
                          <td>
                            {isAssociated ? (
                              <span className="mp-badge mp-badge-success">Associated</span>
                            ) : (
                              <span className="mp-badge">Eligible</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mp-pagination">
                <span className="mp-text-muted">
                  Page {meta.page} of {meta.totalPages || 1} ({meta.total || 0} matching)
                </span>
                <div className="mp-action-group">
                  <button
                    type="button"
                    className="mp-btn"
                    disabled={meta.page <= 1 || loading}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="mp-btn"
                    disabled={meta.page >= (meta.totalPages || 1) || loading}
                    onClick={() => setPage((prev) => prev + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="mp-modal-footer">
            <button type="button" className="mp-btn" onClick={onClose} disabled={submitting}>
              Close
            </button>
            <button
              type="submit"
              className="mp-btn mp-btn-primary"
              disabled={submitting || selectedIds.length === 0}
            >
              {submitting ? "Adding..." : `Add Selected (${selectedIds.length})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
