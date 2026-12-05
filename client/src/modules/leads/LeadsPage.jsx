import { useCallback, useEffect, useState } from "react";
import { Archive, Eye, Pencil, Plus, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import { listCompanies } from "../companies/companies.service.js";
import { LeadFormModal } from "./LeadFormModal.jsx";
import { LeadStatusBadge } from "./LeadStatusBadge.jsx";
import { archiveLead, LEAD_STATUSES, listLeads, restoreLead } from "./leads.service.js";

function formatUser(user) {
  if (!user) return "—";
  if (typeof user === "string") return user;
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email || "—";
}

export function LeadsPage() {
  const { can } = usePermissions();
  const canCreateUpdate = can(CAPABILITIES.CREATE_UPDATE_LEADS);
  const canArchive = can(CAPABILITIES.ARCHIVE_RECORDS);

  const [leads, setLeads] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [viewMode, setViewMode] = useState("active");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 300);
  const [status, setStatus] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [followUpDue, setFollowUpDue] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const isArchivedView = viewMode === "archived";

  useEffect(() => {
    let active = true;
    listCompanies({ limit: 100, archived: "false", sortBy: "name", sortOrder: "asc" })
      .then(({ companies: rows }) => {
        if (active) setCompanies(rows);
      })
      .catch(() => {
        if (active) setCompanies([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listLeads({
        page,
        limit: 20,
        archived: isArchivedView ? "true" : "false",
        search: debouncedSearch.trim(),
        status,
        companyId,
        followUpDue,
        sortBy,
        sortOrder
      });
      setLeads(result.leads);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, isArchivedView, debouncedSearch, status, companyId, followUpDue, sortBy, sortOrder]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const handleResetFilters = () => {
    setSearchInput("");
    setStatus("");
    setCompanyId("");
    setFollowUpDue("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget || archiving) return;
    setArchiving(true);
    setError("");
    try {
      await archiveLead(archiveTarget._id);
      setBanner(`Archived "${archiveTarget.title}".`);
      setArchiveTarget(null);
      fetchLeads();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setArchiving(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget || restoring) return;
    setRestoring(true);
    setError("");
    try {
      await restoreLead(restoreTarget._id);
      setBanner(`Restored "${restoreTarget.title}".`);
      setRestoreTarget(null);
      fetchLeads();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <h2 className="mp-page-title">Leads</h2>
          <p className="mp-page-subtitle">
            Track sales opportunities, lifecycle stages, follow-ups, and conversions.
          </p>
        </div>

        <div className="mp-header-actions">
          {canArchive && (
            <div className="mp-segmented" role="group" aria-label="Lead status view">
              <button
                type="button"
                className={`mp-btn mp-btn-sm${!isArchivedView ? " mp-btn-primary" : ""}`}
                onClick={() => {
                  setViewMode("active");
                  setPage(1);
                }}
              >
                Active
              </button>
              <button
                type="button"
                className={`mp-btn mp-btn-sm${isArchivedView ? " mp-btn-primary" : ""}`}
                onClick={() => {
                  setViewMode("archived");
                  setPage(1);
                }}
              >
                Archived
              </button>
            </div>
          )}

          {canCreateUpdate && !isArchivedView && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => {
                setEditingLead(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Lead</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <section className="mp-card" aria-label="Lead filters">
        <div className="mp-filter-grid">
          <div className="mp-field">
            <label className="mp-label" htmlFor="leads-search">
              Search
            </label>
            <input
              id="leads-search"
              className="mp-input"
              type="search"
              placeholder="Search lead title..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="leads-status-filter">
              Status
            </label>
            <select
              id="leads-status-filter"
              className="mp-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="leads-company-filter">
              Company
            </label>
            <select
              id="leads-company-filter"
              className="mp-select"
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All companies</option>
              {companies.map((comp) => (
                <option key={comp._id} value={comp._id}>
                  {comp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="leads-followup-filter">
              Follow-Up
            </label>
            <select
              id="leads-followup-filter"
              className="mp-select"
              value={followUpDue}
              onChange={(e) => {
                setFollowUpDue(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="true">Due / Overdue</option>
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="leads-sort-by">
              Sort By
            </label>
            <select
              id="leads-sort-by"
              className="mp-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="createdAt">Created Date</option>
              <option value="updatedAt">Updated Date</option>
              <option value="estimatedValue">Deal Value</option>
              <option value="nextFollowUpAt">Follow-Up Date</option>
              <option value="title">Title</option>
              <option value="status">Status</option>
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="leads-sort-order">
              Order
            </label>
            <select
              id="leads-sort-order"
              className="mp-select"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                setPage(1);
              }}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>

          <div className="mp-field">
            <button type="button" className="mp-btn" onClick={handleResetFilters}>
              Reset
            </button>
          </div>
        </div>
      </section>

      <section className="mp-card" aria-label="Leads list">
        {loading && <LoadingState message="Loading leads..." />}
        {!loading && error && <ErrorState message={error} onRetry={fetchLeads} />}

        {!loading && !error && leads.length === 0 && (
          <div className="mp-empty-state">
            <p className="mp-text-muted">
              {isArchivedView ? "No archived leads found." : "No leads match the current filters."}
            </p>
            {canCreateUpdate && !isArchivedView && (
              <button
                type="button"
                className="mp-btn mp-btn-primary"
                onClick={() => {
                  setEditingLead(null);
                  setModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Add First Lead</span>
              </button>
            )}
          </div>
        )}

        {!loading && !error && leads.length > 0 && (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Lead Title</th>
                    <th>Company</th>
                    <th>Status</th>
                    <th>Est. Value</th>
                    <th>Assigned To</th>
                    <th>Next Follow-Up</th>
                    <th className="mp-col-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
                    <tr key={lead._id}>
                      <td>
                        <Link
                          className="mp-link"
                          to={
                            isArchivedView
                              ? `/leads/${lead._id}?includeArchived=true`
                              : `/leads/${lead._id}`
                          }
                        >
                          <strong>{lead.title}</strong>
                        </Link>
                      </td>
                      <td>
                        {lead.companyId?._id ? (
                          <Link className="mp-link" to={`/companies/${lead.companyId._id}`}>
                            {lead.companyId.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <LeadStatusBadge status={lead.status} />
                      </td>
                      <td>₹{Number(lead.estimatedValue || 0).toLocaleString()}</td>
                      <td>{formatUser(lead.assignedTo)}</td>
                      <td>
                        {lead.nextFollowUpAt
                          ? new Date(lead.nextFollowUpAt).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="mp-col-actions">
                        <div className="mp-row-actions">
                          <Link
                            className="mp-btn mp-btn-sm"
                            to={
                              isArchivedView
                                ? `/leads/${lead._id}?includeArchived=true`
                                : `/leads/${lead._id}`
                            }
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>View</span>
                          </Link>
                          {canCreateUpdate && !isArchivedView && (
                            <button
                              type="button"
                              className="mp-btn mp-btn-sm"
                              onClick={() => {
                                setEditingLead(lead);
                                setModalOpen(true);
                              }}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          {canArchive && !isArchivedView && (
                            <button
                              type="button"
                              className="mp-btn mp-btn-sm mp-btn-danger-subtle"
                              onClick={() => setArchiveTarget(lead)}
                            >
                              <Archive size={14} aria-hidden="true" />
                              <span>Archive</span>
                            </button>
                          )}
                          {canArchive && isArchivedView && (
                            <button
                              type="button"
                              className="mp-btn mp-btn-sm mp-btn-primary"
                              onClick={() => setRestoreTarget(lead)}
                            >
                              <RotateCcw size={14} aria-hidden="true" />
                              <span>Unarchive</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mp-table-footer">
              <span className="mp-text-muted mp-text-sm">
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="mp-row-actions">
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
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <LeadFormModal
        isOpen={modalOpen}
        mode={editingLead ? "edit" : "create"}
        lead={editingLead}
        onClose={() => {
          setModalOpen(false);
          setEditingLead(null);
        }}
        onSaved={(saved) => {
          setModalOpen(false);
          setEditingLead(null);
          setBanner(editingLead ? `Updated "${saved.title}".` : `Created "${saved.title}".`);
          fetchLeads();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        title="Archive Lead"
        message={
          archiveTarget
            ? `Archive "${archiveTarget.title}"? It will be hidden from active lead listings.`
            : ""
        }
        confirmLabel="Confirm Archive"
        confirming={archiving}
        danger
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(restoreTarget)}
        title="Unarchive Lead"
        message={restoreTarget ? `Restore "${restoreTarget.title}" back to active leads?` : ""}
        confirmLabel="Confirm Unarchive"
        confirming={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
