import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  MessageSquarePlus,
  Pencil,
  RotateCcw,
  UserCheck
} from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import { listAssignableUsers } from "../users/users.service.js";
import { LeadFormModal } from "./LeadFormModal.jsx";
import { LeadStatusBadge } from "./LeadStatusBadge.jsx";
import {
  addLeadNote,
  archiveLead,
  assignLead,
  getAllowedNextLeadStatuses,
  getLeadById,
  restoreLead,
  transitionLeadStatus
} from "./leads.service.js";

function formatUser(user) {
  if (!user) return "—";
  if (typeof user === "string") return user;
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return name ? `${name}${user.email ? ` (${user.email})` : ""}` : user.email || "—";
}

export function LeadDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const includeArchived = searchParams.get("includeArchived") === "true";
  const navigate = useNavigate();
  const { can } = usePermissions();

  const canCreateUpdate = can(CAPABILITIES.CREATE_UPDATE_LEADS);
  const canAssign = can(CAPABILITIES.ASSIGN_LEADS);
  const canArchive = can(CAPABILITIES.ARCHIVE_RECORDS);

  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [transitionNote, setTransitionNote] = useState("");
  const [transitioning, setTransitioning] = useState(false);
  const [transitionError, setTransitionError] = useState("");

  const [assignableUsers, setAssignableUsers] = useState([]);
  const [assignTarget, setAssignTarget] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState("");

  const [noteText, setNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [noteError, setNoteError] = useState("");

  const fetchLead = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getLeadById(id, { includeArchived });
      setLead(data);
      setAssignTarget(data.assignedTo?._id || data.assignedTo || "");
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id, includeArchived]);

  useEffect(() => {
    fetchLead();
  }, [fetchLead]);

  useEffect(() => {
    if (!canAssign) return;
    let active = true;
    listAssignableUsers()
      .then((users) => {
        if (active) setAssignableUsers(users);
      })
      .catch(() => {
        if (active) setAssignableUsers([]);
      });
    return () => {
      active = false;
    };
  }, [canAssign]);

  const handleTransition = async (nextStatus) => {
    if (!lead || transitioning) return;
    setTransitioning(true);
    setTransitionError("");
    try {
      const updated = await transitionLeadStatus(lead._id, {
        status: nextStatus,
        note: transitionNote.trim()
      });
      setLead(updated);
      setTransitionNote("");
      setBanner(`Lead status updated to ${updated.status}.`);
    } catch (err) {
      setTransitionError(normalizeApiError(err).message);
    } finally {
      setTransitioning(false);
    }
  };

  const handleAssignSubmit = async (event) => {
    event.preventDefault();
    if (!assignTarget || assigning) return;
    setAssigning(true);
    setAssignError("");
    try {
      const updated = await assignLead(lead._id, assignTarget);
      setLead(updated);
      setBanner("Lead assignment updated.");
    } catch (err) {
      setAssignError(normalizeApiError(err).message);
    } finally {
      setAssigning(false);
    }
  };

  const handleAddNote = async (event) => {
    event.preventDefault();
    if (!noteText.trim() || addingNote) return;
    setAddingNote(true);
    setNoteError("");
    try {
      const updated = await addLeadNote(lead._id, noteText.trim());
      setLead(updated);
      setNoteText("");
      setBanner("Note added to lead.");
    } catch (err) {
      setNoteError(normalizeApiError(err).message);
    } finally {
      setAddingNote(false);
    }
  };

  const handleArchive = async () => {
    if (!lead || archiving) return;
    setArchiving(true);
    try {
      await archiveLead(lead._id);
      setConfirmArchiveOpen(false);
      navigate("/leads", { replace: true });
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setArchiving(false);
    }
  };

  const handleRestore = async () => {
    if (!lead || restoring) return;
    setRestoring(true);
    try {
      const restored = await restoreLead(lead._id);
      setConfirmRestoreOpen(false);
      setLead(restored);
      setBanner("Lead restored to active leads.");
      navigate(`/leads/${lead._id}`, { replace: true });
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRestoring(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading lead details..." />;
  }

  if (error || !lead) {
    return (
      <div className="mp-stack">
        <Link className="mp-btn" to="/leads" style={{ width: "fit-content" }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to Leads</span>
        </Link>
        <ErrorState message={error || "Lead not found"} onRetry={fetchLead} />
      </div>
    );
  }

  const allowedNextStatuses = getAllowedNextLeadStatuses(lead.status);

  return (
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <Link className="mp-btn" to="/leads" style={{ marginBottom: "var(--space-2)" }}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Leads</span>
          </Link>
          <div className="mp-row-actions">
            <h2 className="mp-page-title">{lead.title}</h2>
            <LeadStatusBadge status={lead.status} />
            {lead.archivedAt && <span className="mp-badge mp-badge-warning">Archived</span>}
          </div>
          <p className="mp-page-subtitle">
            {lead.companyId?._id ? (
              <Link className="mp-link" to={`/companies/${lead.companyId._id}`}>
                {lead.companyId.name}
              </Link>
            ) : (
              "Unknown company"
            )}
          </p>
        </div>

        <div className="mp-header-actions">
          {canCreateUpdate && !lead.archivedAt && (
            <button type="button" className="mp-btn" onClick={() => setEditOpen(true)}>
              <Pencil size={16} aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}
          {canArchive && !lead.archivedAt && (
            <button
              type="button"
              className="mp-btn mp-btn-danger-subtle"
              onClick={() => setConfirmArchiveOpen(true)}
            >
              <Archive size={16} aria-hidden="true" />
              <span>Archive</span>
            </button>
          )}
          {canArchive && lead.archivedAt && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => setConfirmRestoreOpen(true)}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Unarchive</span>
            </button>
          )}
        </div>
      </div>

      {lead.archivedAt && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">
            <strong>Archived Record:</strong> Archived on{" "}
            {new Date(lead.archivedAt).toLocaleString()}. This lead is read-only.
          </p>
        </div>
      )}

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <div className="mp-detail-grid">
        <section className="mp-card" aria-label="Lead profile">
          <h3 className="mp-card-title">Lead Overview</h3>
          <dl className="mp-dl">
            <div>
              <dt>Company</dt>
              <dd>
                {lead.companyId?._id ? (
                  <Link className="mp-link" to={`/companies/${lead.companyId._id}`}>
                    {lead.companyId.name}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt>Associated Contact</dt>
              <dd>
                {lead.contactId
                  ? `${lead.contactId.firstName} ${lead.contactId.lastName} (${lead.contactId.email})`
                  : "None"}
              </dd>
            </div>
            <div>
              <dt>Estimated Deal Value</dt>
              <dd>₹{Number(lead.estimatedValue || 0).toLocaleString()}</dd>
            </div>
            <div>
              <dt>Assigned Sales Representative</dt>
              <dd>{formatUser(lead.assignedTo)}</dd>
            </div>
            <div>
              <dt>Next Follow-Up</dt>
              <dd>
                {lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).toLocaleString() : "Not set"}
              </dd>
            </div>
            <div>
              <dt>Converted At</dt>
              <dd>{lead.convertedAt ? new Date(lead.convertedAt).toLocaleString() : "—"}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{lead.createdAt ? new Date(lead.createdAt).toLocaleString() : "—"}</dd>
            </div>
            <div>
              <dt>Last Updated</dt>
              <dd>{lead.updatedAt ? new Date(lead.updatedAt).toLocaleString() : "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="mp-card" aria-label="Lead lifecycle and assignment">
          <h3 className="mp-card-title">Lifecycle &amp; Assignment</h3>

          <div className="mp-stack" style={{ marginTop: "var(--space-3)" }}>
            <div>
              <p className="mp-text-muted mp-text-sm">
                Current Status: <strong>{lead.status}</strong>
              </p>
              {lead.status === "Converted" && (
                <p className="mp-text-muted mp-text-sm" style={{ marginTop: "var(--space-1)" }}>
                  Converted is terminal in V1. No further status transitions are permitted.
                </p>
              )}
            </div>

            {canCreateUpdate && !lead.archivedAt && allowedNextStatuses.length > 0 && (
              <div className="mp-stack">
                {transitionError && <ErrorState message={transitionError} />}
                <div className="mp-field">
                  <label className="mp-label" htmlFor="lead-transition-note">
                    Transition Note (Optional)
                  </label>
                  <input
                    id="lead-transition-note"
                    className="mp-input"
                    type="text"
                    placeholder="Reason or context for stage change..."
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                  />
                </div>
                <div className="mp-row-actions">
                  {allowedNextStatuses.map((nextStatus) => (
                    <button
                      key={nextStatus}
                      type="button"
                      className={`mp-btn mp-btn-sm${nextStatus === "Lost" ? " mp-btn-danger-subtle" : " mp-btn-primary"}`}
                      disabled={transitioning}
                      onClick={() => handleTransition(nextStatus)}
                    >
                      <ArrowRight size={14} aria-hidden="true" />
                      <span>
                        {lead.status === "Lost" && nextStatus === "Contacted"
                          ? "Reopen to Contacted"
                          : `Move to ${nextStatus}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {canAssign && !lead.archivedAt && (
              <form
                className="mp-form"
                style={{
                  marginTop: "var(--space-2)",
                  paddingTop: "var(--space-3)",
                  borderTop: "1px solid var(--border-color)"
                }}
                onSubmit={handleAssignSubmit}
              >
                <label className="mp-label" htmlFor="lead-detail-assign">
                  Assign Sales Representative
                </label>
                {assignError && <ErrorState message={assignError} />}
                <div className="mp-assign-row">
                  <select
                    id="lead-detail-assign"
                    className="mp-select"
                    value={assignTarget}
                    onChange={(e) => setAssignTarget(e.target.value)}
                  >
                    <option value="">Select representative...</option>
                    {assignableUsers.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.firstName} {u.lastName} ({u.role})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="mp-btn mp-btn-primary"
                    disabled={assigning || !assignTarget}
                  >
                    <UserCheck size={16} aria-hidden="true" />
                    <span>{assigning ? "Assigning..." : "Assign"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>

      <div className="mp-detail-grid">
        <section className="mp-card" aria-label="Lead notes">
          <h3 className="mp-card-title">Notes ({lead.notes?.length || 0})</h3>

          {canCreateUpdate && !lead.archivedAt && (
            <form
              className="mp-form"
              style={{ marginTop: "var(--space-3)" }}
              onSubmit={handleAddNote}
            >
              {noteError && <ErrorState message={noteError} />}
              <div className="mp-field">
                <label className="mp-label" htmlFor="lead-new-note">
                  Add Note
                </label>
                <textarea
                  id="lead-new-note"
                  className="mp-input"
                  rows={2}
                  placeholder="Record call summary, pricing feedback, or next steps..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />
              </div>
              <div>
                <button
                  type="submit"
                  className="mp-btn mp-btn-primary mp-btn-sm"
                  disabled={addingNote || !noteText.trim()}
                >
                  <MessageSquarePlus size={14} aria-hidden="true" />
                  <span>{addingNote ? "Adding..." : "Add Note"}</span>
                </button>
              </div>
            </form>
          )}

          {(!lead.notes || lead.notes.length === 0) && (
            <p className="mp-text-muted" style={{ marginTop: "var(--space-3)" }}>
              No notes recorded yet.
            </p>
          )}

          {lead.notes && lead.notes.length > 0 && (
            <ul
              className="mp-stack"
              style={{ marginTop: "var(--space-3)", paddingLeft: 0, listStyle: "none" }}
            >
              {[...lead.notes].reverse().map((note, idx) => (
                <li
                  key={note._id || idx}
                  style={{
                    paddingTop: "var(--space-2)",
                    borderTop: "1px solid var(--border-color)"
                  }}
                >
                  <p>{note.text}</p>
                  <p className="mp-text-muted mp-text-sm">
                    {formatUser(note.createdBy)} •{" "}
                    {note.createdAt ? new Date(note.createdAt).toLocaleString() : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mp-card" aria-label="Status history">
          <h3 className="mp-card-title">Status History ({lead.statusHistory?.length || 0})</h3>

          {(!lead.statusHistory || lead.statusHistory.length === 0) && (
            <p className="mp-text-muted" style={{ marginTop: "var(--space-3)" }}>
              No status transitions recorded yet.
            </p>
          )}

          {lead.statusHistory && lead.statusHistory.length > 0 && (
            <ul
              className="mp-stack"
              style={{ marginTop: "var(--space-3)", paddingLeft: 0, listStyle: "none" }}
            >
              {[...lead.statusHistory].reverse().map((entry, idx) => (
                <li
                  key={idx}
                  style={{
                    paddingTop: "var(--space-2)",
                    borderTop: "1px solid var(--border-color)"
                  }}
                >
                  <p>
                    <strong>{entry.fromStatus}</strong> → <strong>{entry.toStatus}</strong>
                  </p>
                  {entry.note && <p className="mp-text-muted mp-text-sm">{entry.note}</p>}
                  <p className="mp-text-muted mp-text-sm">
                    {formatUser(entry.changedBy)} •{" "}
                    {entry.changedAt ? new Date(entry.changedAt).toLocaleString() : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <LeadFormModal
        isOpen={editOpen}
        mode="edit"
        lead={lead}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setEditOpen(false);
          setLead(updated);
          setBanner("Lead details updated.");
        }}
      />

      <ConfirmDialog
        isOpen={confirmArchiveOpen}
        title="Archive Lead"
        message={`Archive "${lead.title}"? It will be hidden from active lead listings.`}
        confirmLabel="Confirm Archive"
        confirming={archiving}
        danger
        onConfirm={handleArchive}
        onCancel={() => setConfirmArchiveOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmRestoreOpen}
        title="Unarchive Lead"
        message={`Restore "${lead.title}" back to active leads?`}
        confirmLabel="Confirm Unarchive"
        confirming={restoring}
        onConfirm={handleRestore}
        onCancel={() => setConfirmRestoreOpen(false)}
      />
    </div>
  );
}
