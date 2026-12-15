import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, Pencil, Plus, RefreshCw, RotateCcw, UserCheck } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES, ROLES } from "../../utils/roles.js";
import { formatBusinessDate, formatBusinessDateTime } from "../campaigns/campaignDates.js";
import { ContactFormModal } from "../contacts/ContactFormModal.jsx";
import { listContacts } from "../contacts/contacts.service.js";
import { LeadFormModal } from "../leads/LeadFormModal.jsx";
import { LeadStatusBadge } from "../leads/LeadStatusBadge.jsx";
import { listLeads } from "../leads/leads.service.js";
import { listUsers } from "../users/users.service.js";
import {
  archiveCompany,
  assignCompany,
  getCompanyById,
  listCompanyCampaigns,
  recalculateCompanyIntent,
  recoverCompanyScoring,
  restoreCompany
} from "./companies.service.js";
import { CompanyActivityTimeline } from "./CompanyActivityTimeline.jsx";
import { CompanyFormModal } from "./CompanyFormModal.jsx";
import { IntentBadge } from "./IntentBadge.jsx";

const SALES_ROLES = new Set([ROLES.ADMIN, ROLES.SALES_MANAGER, ROLES.SALES_REPRESENTATIVE]);

function formatLocation(location) {
  if (!location) return "—";
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

function formatUser(user) {
  if (!user) return "Unassigned";
  if (typeof user === "string") return user;
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return name ? `${name}${user.email ? ` (${user.email})` : ""}` : user.email || "—";
}

function formatNumber(val, prefix = "") {
  if (val === null || val === undefined) return "—";
  return `${prefix}${Number(val).toLocaleString()}`;
}

function campaignStatusBadgeClass(status) {
  switch (status) {
    case "Active":
      return "mp-badge mp-badge-success";
    case "Completed":
      return "mp-badge mp-badge-info";
    default:
      return "mp-badge";
  }
}

export function CompanyDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const includeArchived = searchParams.get("includeArchived") === "true";
  const navigate = useNavigate();
  const { user } = useAuth();
  const { can } = usePermissions();
  const isAdmin = user?.role === ROLES.ADMIN;

  const canEdit = can(CAPABILITIES.EDIT_COMPANIES);
  const canAssign = can(CAPABILITIES.ASSIGN_COMPANIES);
  const canArchive = can(CAPABILITIES.ARCHIVE_COMPANIES);
  const canListUsers = can(CAPABILITIES.MANAGE_USERS);
  const canViewContacts = can(CAPABILITIES.VIEW_CONTACTS);
  const canManageContacts = can(CAPABILITIES.MANAGE_CONTACTS);
  const canViewLeads = can(CAPABILITIES.VIEW_LEADS);
  const canManageLeads = can(CAPABILITIES.CREATE_UPDATE_LEADS);

  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [associatedContacts, setAssociatedContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);

  const [associatedLeads, setAssociatedLeads] = useState([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadModalOpen, setLeadModalOpen] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [salesUsers, setSalesUsers] = useState([]);
  const [assignTarget, setAssignTarget] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");

  const [confirmRecalcOpen, setConfirmRecalcOpen] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [scoringError, setScoringError] = useState("");
  const [scoringSuccess, setScoringSuccess] = useState("");
  const [timelineRefreshKey, setTimelineRefreshKey] = useState(0);

  const [campaignAssociations, setCampaignAssociations] = useState([]);
  const [campaignsLoading, setCampaignsLoading] = useState(false);
  const [campaignsError, setCampaignsError] = useState("");
  const campaignsAbortRef = useRef(null);

  const fetchCompany = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getCompanyById(id, { includeArchived });
      setCompany(data);
      setAssignTarget(data.assignedTo?._id || data.assignedTo || "");
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id, includeArchived]);

  useEffect(() => {
    fetchCompany();
  }, [fetchCompany]);

  const fetchAssociatedContacts = useCallback(async () => {
    if (!canViewContacts) return;
    setContactsLoading(true);
    try {
      const { contacts } = await listContacts({ companyId: id, archived: "false", limit: 10 });
      setAssociatedContacts(contacts);
    } catch {
      setAssociatedContacts([]);
    } finally {
      setContactsLoading(false);
    }
  }, [id, canViewContacts]);

  const fetchAssociatedLeads = useCallback(async () => {
    if (!canViewLeads) return;
    setLeadsLoading(true);
    try {
      const { leads } = await listLeads({ companyId: id, archived: "false", limit: 10 });
      setAssociatedLeads(leads);
    } catch {
      setAssociatedLeads([]);
    } finally {
      setLeadsLoading(false);
    }
  }, [id, canViewLeads]);

  useEffect(() => {
    fetchAssociatedContacts();
    fetchAssociatedLeads();
  }, [fetchAssociatedContacts, fetchAssociatedLeads]);

  const fetchCampaignAssociations = useCallback(async () => {
    if (!id) return;
    campaignsAbortRef.current?.abort();
    const controller = new AbortController();
    campaignsAbortRef.current = controller;

    setCampaignsLoading(true);
    setCampaignsError("");
    try {
      const items = await listCompanyCampaigns(id, { signal: controller.signal });
      setCampaignAssociations(Array.isArray(items) ? items : []);
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      setCampaignsError(normalizeApiError(err).message);
    } finally {
      if (campaignsAbortRef.current === controller) {
        setCampaignsLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    if (!company || company.archivedAt) {
      setCampaignAssociations([]);
      setCampaignsError("");
      setCampaignsLoading(false);
      return undefined;
    }
    fetchCampaignAssociations();
    return () => {
      campaignsAbortRef.current?.abort();
    };
  }, [company, fetchCampaignAssociations]);

  useEffect(() => {
    if (!canAssign || !canListUsers) return;
    let active = true;
    listUsers({ limit: 100, isActive: true })
      .then(({ users }) => {
        if (active) {
          setSalesUsers(users.filter((u) => SALES_ROLES.has(u.role)));
        }
      })
      .catch(() => {
        if (active) setSalesUsers([]);
      });
    return () => {
      active = false;
    };
  }, [canAssign, canListUsers]);

  const handleAssignSubmit = async (event) => {
    event.preventDefault();
    if (assigning || !assignTarget.trim()) return;
    setAssigning(true);
    setAssignError("");
    setBanner("");
    try {
      const updated = await assignCompany(id, assignTarget.trim());
      setCompany(updated);
      setBanner("Company assignment updated.");
    } catch (err) {
      setAssignError(normalizeApiError(err).message);
    } finally {
      setAssigning(false);
    }
  };

  const handleArchive = async () => {
    if (archiving || !company) return;
    setArchiving(true);
    setError("");
    try {
      await archiveCompany(company._id);
      setConfirmArchiveOpen(false);
      navigate("/companies", { replace: true });
    } catch (err) {
      setError(normalizeApiError(err).message);
      setArchiving(false);
    }
  };

  const handleRestore = async () => {
    if (restoring || !company) return;
    setRestoring(true);
    setError("");
    setBanner("");
    try {
      const restored = await restoreCompany(company._id);
      setConfirmRestoreOpen(false);
      setCompany(restored);
      setBanner(`Restored "${restored.name}" to Active companies.`);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRestoring(false);
    }
  };

  const handleRecalculateIntent = async () => {
    if (recalculating || !company) return;
    setRecalculating(true);
    setScoringError("");
    setScoringSuccess("");
    try {
      const result = await recalculateCompanyIntent(company._id);
      setConfirmRecalcOpen(false);
      setCompany((prev) =>
        prev
          ? {
              ...prev,
              intentScore: result.intentScore,
              intentClassification: result.intentClassification
            }
          : prev
      );
      setScoringSuccess(
        `Recalculated score: ${result.intentScore}/100 (${result.intentClassification}) across ${result.activitiesEvaluated} activities.`
      );
      setTimelineRefreshKey((k) => k + 1);
    } catch (err) {
      setConfirmRecalcOpen(false);
      setScoringError(normalizeApiError(err).message);
    } finally {
      setRecalculating(false);
    }
  };

  const handleRecoverScoring = async () => {
    if (recovering || !company) return;
    setRecovering(true);
    setScoringError("");
    setScoringSuccess("");
    try {
      const result = await recoverCompanyScoring(company._id, { limit: 25 });
      setCompany((prev) =>
        prev
          ? {
              ...prev,
              intentScore: result.companyIntentScore,
              intentClassification: result.companyIntentClassification
            }
          : prev
      );
      if (result.eligibleFound === 0) {
        setScoringSuccess("No pending or failed activities require scoring recovery.");
      } else {
        setScoringSuccess(
          `Recovery batch complete: ${result.processedCount} processed, ${result.skippedCount} skipped, ${result.failedCount} failed (${result.remainingEligibleCount} remaining).`
        );
      }
      setTimelineRefreshKey((k) => k + 1);
    } catch (err) {
      setScoringError(normalizeApiError(err).message);
    } finally {
      setRecovering(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading company details..." />;
  }

  if (error || !company) {
    return (
      <div className="mp-stack">
        <Link to="/companies" className="mp-btn" style={{ alignSelf: "flex-start" }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to Companies</span>
        </Link>
        <ErrorState message={error || "Company not found"} onRetry={fetchCompany} />
      </div>
    );
  }

  return (
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <Link to="/companies" className="mp-link mp-text-sm">
            ← Back to Companies
          </Link>
          <h2 className="mp-page-title" style={{ marginTop: "var(--space-1)" }}>
            {company.name}
          </h2>
          <p className="mp-page-subtitle">
            {company.industry || "Industry unspecified"} · {formatLocation(company.location)}
          </p>
        </div>

        <div className="mp-action-group">
          {company.archivedAt && <span className="mp-badge mp-badge-warning">Archived</span>}
          <IntentBadge score={company.intentScore} classification={company.intentClassification} />
          {canEdit && !company.archivedAt && (
            <button type="button" className="mp-btn" onClick={() => setEditOpen(true)}>
              <Pencil size={16} aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}
          {canArchive && !company.archivedAt && (
            <button
              type="button"
              className="mp-btn mp-btn-danger-subtle"
              onClick={() => setConfirmArchiveOpen(true)}
              disabled={archiving}
            >
              <Archive size={16} aria-hidden="true" />
              <span>{archiving ? "Archiving..." : "Archive"}</span>
            </button>
          )}
          {canArchive && company.archivedAt && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => setConfirmRestoreOpen(true)}
              disabled={restoring}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>{restoring ? "Restoring..." : "Unarchive"}</span>
            </button>
          )}
        </div>
      </div>

      {company.archivedAt && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">
            <strong>Archived Record:</strong> Archived on{" "}
            {new Date(company.archivedAt).toLocaleString()}. This company is read-only and excluded
            from active listings.
          </p>
        </div>
      )}

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <div className="mp-detail-grid">
        <section className="mp-card" aria-label="Company profile">
          <h3 className="mp-card-title">Company Profile</h3>
          <dl className="mp-dl">
            <div>
              <dt>Website</dt>
              <dd>{company.website || "—"}</dd>
            </div>
            <div>
              <dt>Account Status</dt>
              <dd>
                <span className="mp-badge">{company.status}</span>
              </dd>
            </div>
            <div>
              <dt>Company Size</dt>
              <dd>{company.companySize || "—"}</dd>
            </div>
            <div>
              <dt>Employee Count</dt>
              <dd>{formatNumber(company.employeeCount)}</dd>
            </div>
            <div>
              <dt>Estimated Annual Revenue</dt>
              <dd>{formatNumber(company.annualRevenue, "₹")}</dd>
            </div>
            <div>
              <dt>Assigned Sales Representative</dt>
              <dd>{formatUser(company.assignedTo)}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{company.createdAt ? new Date(company.createdAt).toLocaleString() : "—"}</dd>
            </div>
            <div>
              <dt>Last Updated</dt>
              <dd>{company.updatedAt ? new Date(company.updatedAt).toLocaleString() : "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="mp-card" aria-label="Buying intent and assignment">
          <h3 className="mp-card-title">Buying Intent &amp; Ownership</h3>
          <p className="mp-text-muted">
            Current score: <strong>{company.intentScore ?? 0}/100</strong> (
            {company.intentClassification || "Low"})
          </p>
          <p className="mp-text-muted mp-text-sm" style={{ marginTop: "var(--space-2)" }}>
            Scores are computed deterministically by the backend from verified company website
            activities (0–39 Low, 40–69 Medium, 70–100 High).
          </p>

          {isAdmin && !company.archivedAt && (
            <div style={{ marginTop: "var(--space-3)" }}>
              {scoringError && <ErrorState message={scoringError} />}
              {scoringSuccess && (
                <div className="mp-alert mp-alert-info" role="status">
                  {scoringSuccess}
                </div>
              )}
              <div className="mp-action-group" style={{ marginTop: "var(--space-2)" }}>
                <button
                  type="button"
                  className="mp-btn mp-btn-sm"
                  onClick={() => setConfirmRecalcOpen(true)}
                  disabled={recalculating || recovering}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>{recalculating ? "Recalculating..." : "Recalculate Score"}</span>
                </button>
                <button
                  type="button"
                  className="mp-btn mp-btn-sm"
                  onClick={handleRecoverScoring}
                  disabled={recovering || recalculating}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>{recovering ? "Recovering..." : "Recover Failed Activities"}</span>
                </button>
              </div>
            </div>
          )}

          {canAssign && !company.archivedAt && (
            <form
              className="mp-form"
              style={{
                marginTop: "var(--space-4)",
                paddingTop: "var(--space-4)",
                borderTop: "1px solid var(--border-color)"
              }}
              onSubmit={handleAssignSubmit}
            >
              <label className="mp-label" htmlFor="detail-assign-select">
                Assign Sales Representative
              </label>
              {assignError && <ErrorState message={assignError} />}
              <div className="mp-assign-row">
                {canListUsers ? (
                  <select
                    id="detail-assign-select"
                    className="mp-select"
                    value={assignTarget}
                    onChange={(e) => setAssignTarget(e.target.value)}
                  >
                    <option value="">Select representative...</option>
                    {salesUsers.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.firstName} {u.lastName} ({u.role})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="detail-assign-select"
                    className="mp-input"
                    type="text"
                    placeholder="Team member ObjectId"
                    value={assignTarget}
                    onChange={(e) => setAssignTarget(e.target.value)}
                  />
                )}
                <button
                  type="submit"
                  className="mp-btn mp-btn-primary"
                  disabled={assigning || !assignTarget.trim()}
                >
                  <UserCheck size={16} aria-hidden="true" />
                  <span>{assigning ? "Assigning..." : "Assign"}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      <div className="mp-detail-grid">
        <section className="mp-card" aria-label="Associated contacts">
          <div className="mp-card-header">
            <h3 className="mp-card-title">Associated Contacts ({associatedContacts.length})</h3>
            {canManageContacts && !company.archivedAt && (
              <button
                type="button"
                className="mp-btn mp-btn-sm mp-btn-primary"
                onClick={() => setContactModalOpen(true)}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Contact</span>
              </button>
            )}
          </div>
          {!canViewContacts && (
            <p className="mp-text-muted">You do not have permission to view contacts.</p>
          )}
          {canViewContacts && contactsLoading && <LoadingState message="Loading contacts..." />}
          {canViewContacts && !contactsLoading && associatedContacts.length === 0 && (
            <p className="mp-text-muted">No contacts associated with this company yet.</p>
          )}
          {canViewContacts && !contactsLoading && associatedContacts.length > 0 && (
            <ul
              className="mp-stack"
              style={{ marginTop: "var(--space-2)", paddingLeft: 0, listStyle: "none" }}
            >
              {associatedContacts.map((c) => (
                <li
                  key={c._id}
                  style={{
                    paddingTop: "var(--space-2)",
                    borderTop: "1px solid var(--border-color)"
                  }}
                >
                  <strong>
                    {c.firstName} {c.lastName}
                  </strong>
                  {c.designation ? ` — ${c.designation}` : ""}
                  <p className="mp-text-muted mp-text-sm">
                    {c.email}
                    {c.phone ? ` • ${c.phone}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mp-card" aria-label="Associated leads">
          <div className="mp-card-header">
            <h3 className="mp-card-title">Associated Leads ({associatedLeads.length})</h3>
            {canManageLeads && !company.archivedAt && (
              <button
                type="button"
                className="mp-btn mp-btn-sm mp-btn-primary"
                onClick={() => setLeadModalOpen(true)}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Lead</span>
              </button>
            )}
          </div>
          {!canViewLeads && (
            <p className="mp-text-muted">You do not have permission to view leads.</p>
          )}
          {canViewLeads && leadsLoading && <LoadingState message="Loading leads..." />}
          {canViewLeads && !leadsLoading && associatedLeads.length === 0 && (
            <p className="mp-text-muted">No leads associated with this company yet.</p>
          )}
          {canViewLeads && !leadsLoading && associatedLeads.length > 0 && (
            <ul
              className="mp-stack"
              style={{ marginTop: "var(--space-2)", paddingLeft: 0, listStyle: "none" }}
            >
              {associatedLeads.map((leadItem) => (
                <li
                  key={leadItem._id}
                  style={{
                    paddingTop: "var(--space-2)",
                    borderTop: "1px solid var(--border-color)"
                  }}
                >
                  <div className="mp-row-actions">
                    <Link className="mp-link" to={`/leads/${leadItem._id}`}>
                      <strong>{leadItem.title}</strong>
                    </Link>
                    <LeadStatusBadge status={leadItem.status} />
                  </div>
                  <p className="mp-text-muted mp-text-sm">
                    Est. ₹{Number(leadItem.estimatedValue || 0).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <CompanyActivityTimeline
          companyId={id}
          isArchived={Boolean(company.archivedAt)}
          refreshKey={timelineRefreshKey}
        />

        <section className="mp-card" aria-label="Related tasks">
          <h3 className="mp-card-title">Related Tasks</h3>
          <p className="mp-text-muted">
            No follow-up tasks yet. Task management will be integrated in Phase 9.
          </p>
        </section>

        <section className="mp-card" aria-label="Campaign associations">
          <div className="mp-card-header">
            <h3 className="mp-card-title">Campaign Associations</h3>
          </div>
          {company.archivedAt ? (
            <p className="mp-text-muted">
              Campaign associations are unavailable for archived companies.
            </p>
          ) : campaignsError ? (
            <ErrorState message={campaignsError} onRetry={fetchCampaignAssociations} />
          ) : campaignsLoading ? (
            <LoadingState message="Loading campaign associations..." />
          ) : campaignAssociations.length === 0 ? (
            <p className="mp-text-muted">No active campaign associations for this company.</p>
          ) : (
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Status</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Targeted At</th>
                  </tr>
                </thead>
                <tbody>
                  {campaignAssociations.map((assoc) => (
                    <tr key={assoc._id}>
                      <td>
                        <Link to={`/campaigns/${assoc._id}`} className="mp-link">
                          <strong>{assoc.name}</strong>
                        </Link>
                      </td>
                      <td>
                        <span className={campaignStatusBadgeClass(assoc.status)}>
                          {assoc.status}
                        </span>
                      </td>
                      <td>{formatBusinessDate(assoc.startDate)}</td>
                      <td>{formatBusinessDate(assoc.endDate)}</td>
                      <td>{formatBusinessDateTime(assoc.targetedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <CompanyFormModal
        isOpen={editOpen}
        mode="edit"
        company={company}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setEditOpen(false);
          setCompany(updated);
          setBanner("Company profile updated.");
        }}
      />

      <ContactFormModal
        isOpen={contactModalOpen}
        mode="create"
        defaultCompanyId={id}
        lockCompany
        onClose={() => setContactModalOpen(false)}
        onSaved={(saved) => {
          setContactModalOpen(false);
          setBanner(`Added contact "${saved.firstName} ${saved.lastName}".`);
          fetchAssociatedContacts();
        }}
      />

      <LeadFormModal
        isOpen={leadModalOpen}
        mode="create"
        defaultCompanyId={id}
        lockCompany
        onClose={() => setLeadModalOpen(false)}
        onSaved={(saved) => {
          setLeadModalOpen(false);
          setBanner(`Created lead "${saved.title}".`);
          fetchAssociatedLeads();
        }}
      />

      <ConfirmDialog
        isOpen={confirmArchiveOpen}
        title="Archive Company"
        message={`Archive "${company.name}"? It will be moved to Archived companies and hidden from active listings.`}
        confirmLabel="Confirm Archive"
        confirming={archiving}
        danger
        onConfirm={handleArchive}
        onCancel={() => setConfirmArchiveOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmRestoreOpen}
        title="Unarchive Company"
        message={`Restore "${company.name}"? It will return to Active companies and reappear in active listings.`}
        confirmLabel="Confirm Unarchive"
        confirming={restoring}
        onConfirm={handleRestore}
        onCancel={() => setConfirmRestoreOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmRecalcOpen}
        title="Recalculate Intent Score"
        message={`Re-evaluate all scored and pending activities for "${company.name}" in chronological order and reconcile its buying-intent score?`}
        confirmLabel="Confirm Recalculate"
        confirming={recalculating}
        onConfirm={handleRecalculateIntent}
        onCancel={() => setConfirmRecalcOpen(false)}
      />
    </div>
  );
}
