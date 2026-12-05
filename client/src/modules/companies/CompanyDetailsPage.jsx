import { useCallback, useEffect, useState } from "react";
import { Archive, ArrowLeft, Pencil, RotateCcw, UserCheck } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES, ROLES } from "../../utils/roles.js";
import { listUsers } from "../users/users.service.js";
import {
  archiveCompany,
  assignCompany,
  getCompanyById,
  restoreCompany
} from "./companies.service.js";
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

export function CompanyDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const includeArchived = searchParams.get("includeArchived") === "true";
  const navigate = useNavigate();
  const { can } = usePermissions();

  const canEdit = can(CAPABILITIES.EDIT_COMPANIES);
  const canAssign = can(CAPABILITIES.ASSIGN_COMPANIES);
  const canArchive = can(CAPABILITIES.ARCHIVE_COMPANIES);
  const canListUsers = can(CAPABILITIES.MANAGE_USERS);

  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [salesUsers, setSalesUsers] = useState([]);
  const [assignTarget, setAssignTarget] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");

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
            Intent score breakdown will populate automatically once website activity tracking and
            the scoring engine are enabled in Phases 5–6.
          </p>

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
          <h3 className="mp-card-title">Associated Contacts</h3>
          <p className="mp-text-muted">
            No contacts yet. Contact management will be integrated in Phase 4.
          </p>
        </section>

        <section className="mp-card" aria-label="Associated leads">
          <h3 className="mp-card-title">Associated Leads</h3>
          <p className="mp-text-muted">
            No leads yet. Lead management will be integrated in Phase 4.
          </p>
        </section>

        <section className="mp-card" aria-label="Activity timeline">
          <h3 className="mp-card-title">Website Activity Timeline</h3>
          <p className="mp-text-muted">
            No tracked activities yet. Demo website event tracking will be integrated in Phase 5.
          </p>
        </section>

        <section className="mp-card" aria-label="Related tasks">
          <h3 className="mp-card-title">Related Tasks</h3>
          <p className="mp-text-muted">
            No follow-up tasks yet. Task management will be integrated in Phase 9.
          </p>
        </section>

        <section className="mp-card" aria-label="Campaign associations">
          <h3 className="mp-card-title">Campaign Associations</h3>
          <p className="mp-text-muted">
            No campaign associations yet. Campaign management will be integrated in Phase 7.
          </p>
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
    </div>
  );
}
