import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Inbox, Lock, RotateCcw, X } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDateTime } from "../campaigns/campaignDates.js";
import { getDemoEnquiryById, listDemoCompanies, listDemoEnquiries } from "./demo.service.js";

export function DemoEnquiriesPage() {
  const [enquiries, setEnquiries] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [companyId, setCompanyId] = useState("");
  const [matchStatus, setMatchStatus] = useState("");
  const [processingState, setProcessingState] = useState("");
  const [page, setPage] = useState(1);

  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const closeBtnRef = useRef(null);
  const lastTriggerRef = useRef(null);

  const closeDetailModal = useCallback(() => {
    setSelectedEnquiry(null);
    const trigger = lastTriggerRef.current;
    lastTriggerRef.current = null;
    if (trigger && typeof trigger.focus === "function") {
      requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  useEffect(() => {
    if (!selectedEnquiry) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDetailModal();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedEnquiry, closeDetailModal]);

  useEffect(() => {
    let active = true;
    listDemoCompanies({ limit: 100, archived: "false", sortBy: "name", sortOrder: "asc" })
      .then((res) => {
        if (active) setCompanies(res.companies);
      })
      .catch(() => {
        if (active) setCompanies([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchEnquiries = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listDemoEnquiries({
        page,
        limit: 20,
        search: debouncedSearch.trim(),
        companyId,
        matchStatus,
        processingState
      });
      setEnquiries(result.enquiries);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, companyId, matchStatus, processingState]);

  useEffect(() => {
    fetchEnquiries();
  }, [fetchEnquiries]);

  const handleOpenDetail = async (enquiryId, triggerEl = null) => {
    if (triggerEl) {
      lastTriggerRef.current = triggerEl;
    }
    setSelectedEnquiry({ _id: enquiryId });
    setDetailLoading(true);
    setDetailError("");
    try {
      const full = await getDemoEnquiryById(enquiryId);
      setSelectedEnquiry(full);
    } catch (err) {
      setDetailError(normalizeApiError(err).message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleReset = () => {
    setSearch("");
    setCompanyId("");
    setMatchStatus("");
    setProcessingState("");
    setPage(1);
  };

  return (
    <div className="mp-stack">
      <div className="mp-demo-section-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <h2 className="mp-page-title" style={{ margin: 0 }}>
              Enquiries
            </h2>
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            Fictional inbound website enquiries linked to demo companies, contacts, and leads.
          </p>
        </div>
      </div>

      <section className="mp-card" aria-label="Enquiry filters">
        <div className="mp-demo-filter-grid mp-demo-filter-grid-enquiries">
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-enq-search">
              Search
            </label>
            <input
              id="demo-enq-search"
              className="mp-input"
              type="search"
              placeholder="Name, email or company..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-enq-company">
              Company
            </label>
            <select
              id="demo-enq-company"
              className="mp-select"
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All demo companies</option>
              {companies.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-enq-match">
              Match Status
            </label>
            <select
              id="demo-enq-match"
              className="mp-select"
              value={matchStatus}
              onChange={(e) => {
                setMatchStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="matched">Matched</option>
              <option value="unmatched">Unmatched</option>
              <option value="ambiguous">Ambiguous</option>
            </select>
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-enq-state">
              Processing State
            </label>
            <select
              id="demo-enq-state"
              className="mp-select"
              value={processingState}
              onChange={(e) => {
                setProcessingState(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="received">Received</option>
              <option value="processing">Processing</option>
              <option value="contact_linked">Contact Linked</option>
              <option value="lead_created">Lead Created</option>
              <option value="completed">Completed</option>
              <option value="unmatched_completed">Unmatched Completed</option>
              <option value="failed">Failed</option>
            </select>
          </div>
          <button type="button" className="mp-btn" onClick={handleReset}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={fetchEnquiries} />}

      <section className="mp-card" aria-label="Demo enquiries list">
        {loading ? (
          <LoadingState message="Loading demo enquiries..." />
        ) : enquiries.length === 0 ? (
          <div className="mp-empty-state" role="status">
            <Inbox size={24} className="text-secondary" aria-hidden="true" />
            <p className="text-secondary">No demo enquiries match your filters.</p>
          </div>
        ) : (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Submitted By</th>
                    <th>Company</th>
                    <th>Match Status</th>
                    <th>Lead</th>
                    <th>Submitted At</th>
                    <th className="mp-col-actions">View</th>
                  </tr>
                </thead>
                <tbody>
                  {enquiries.map((enquiry) => (
                    <tr key={enquiry._id}>
                      <td>
                        <strong>
                          {enquiry.firstName} {enquiry.lastName}
                        </strong>
                        <div className="text-secondary mp-text-sm">{enquiry.email}</div>
                      </td>
                      <td>
                        {enquiry.companyId?._id ? (
                          <Link to={`/demo/companies/${enquiry.companyId._id}`} className="mp-link">
                            {enquiry.companyId.name}
                          </Link>
                        ) : (
                          enquiry.companyName || "—"
                        )}
                      </td>
                      <td>
                        <span className="mp-badge">{enquiry.matchStatus || "—"}</span>
                      </td>
                      <td>
                        {enquiry.leadId?._id ? (
                          <Link to={`/demo/leads/${enquiry.leadId._id}`} className="mp-link">
                            {enquiry.leadId.title}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{formatBusinessDateTime(enquiry.submittedAt)}</td>
                      <td className="mp-col-actions">
                        <button
                          type="button"
                          className="mp-btn mp-btn-sm"
                          onClick={(e) => handleOpenDetail(enquiry._id, e.currentTarget)}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              className="mp-table-header-row"
              style={{ marginTop: "var(--space-4)", marginBottom: 0 }}
            >
              <span className="text-secondary mp-text-sm">
                Page {meta.page} of {meta.totalPages || 1} ({meta.total || 0} total)
              </span>
              <div className="mp-pagination">
                <button
                  type="button"
                  className="mp-btn mp-btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="mp-btn mp-btn-sm"
                  disabled={meta.page >= (meta.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {selectedEnquiry && (
        <div
          className="mp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-enquiry-dialog-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDetailModal();
            }
          }}
        >
          <div className="mp-card mp-modal mp-stack" style={{ maxWidth: 640 }}>
            <div className="mp-table-header-row" style={{ marginBottom: 0 }}>
              <h3 id="demo-enquiry-dialog-title" className="mp-section-title" style={{ margin: 0 }}>
                Enquiry Details (Read-Only)
              </h3>
              <button
                ref={closeBtnRef}
                type="button"
                className="mp-btn mp-btn-sm mp-btn-icon"
                aria-label="Close enquiry details"
                onClick={closeDetailModal}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {detailLoading ? (
              <LoadingState message="Loading enquiry details..." />
            ) : detailError ? (
              <ErrorState message={detailError} />
            ) : (
              <dl className="mp-detail-grid mp-demo-detail-grid">
                <div>
                  <dt className="text-secondary">Name</dt>
                  <dd>
                    {selectedEnquiry.firstName} {selectedEnquiry.lastName}
                  </dd>
                </div>
                <div>
                  <dt className="text-secondary">Email (Fictional)</dt>
                  <dd className="mp-demo-email-value">{selectedEnquiry.email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-secondary">Phone</dt>
                  <dd className="mp-demo-nowrap">{selectedEnquiry.phone || "—"}</dd>
                </div>
                <div>
                  <dt className="text-secondary">Designation</dt>
                  <dd>{selectedEnquiry.designation || "—"}</dd>
                </div>
                <div>
                  <dt className="text-secondary">Company</dt>
                  <dd>{selectedEnquiry.companyId?.name || selectedEnquiry.companyName || "—"}</dd>
                </div>
                <div>
                  <dt className="text-secondary">Match Status</dt>
                  <dd>{selectedEnquiry.matchStatus || "—"}</dd>
                </div>
                <div>
                  <dt className="text-secondary">Processing State</dt>
                  <dd>{selectedEnquiry.processingState || "—"}</dd>
                </div>
                <div>
                  <dt className="text-secondary">Submitted At</dt>
                  <dd>{formatBusinessDateTime(selectedEnquiry.submittedAt)}</dd>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <dt className="text-secondary">Message</dt>
                  <dd style={{ fontWeight: 400 }}>{selectedEnquiry.message || "—"}</dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
