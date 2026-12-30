import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDate, formatBusinessDateTime } from "../campaigns/campaignDates.js";
import { LeadStatusBadge } from "../leads/LeadStatusBadge.jsx";
import { getDemoLeadById } from "./demo.service.js";

function formatUser(user) {
  if (!user) return "—";
  if (typeof user === "string") return user;
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return name ? `${name}${user.email ? ` (${user.email})` : ""}` : user.email || "—";
}

export function DemoLeadDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const includeArchived = searchParams.get("includeArchived") === "true";

  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLead = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getDemoLeadById(id, { includeArchived });
      setLead(data);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id, includeArchived]);

  useEffect(() => {
    loadLead();
  }, [loadLead]);

  if (loading) return <LoadingState message="Loading demo lead details..." />;
  if (error) {
    return (
      <div className="mp-stack">
        <Link to="/demo/leads" className="mp-btn mp-btn-sm" style={{ alignSelf: "flex-start" }}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Leads</span>
        </Link>
        <ErrorState title="Unable to load lead" message={error} onRetry={loadLead} />
      </div>
    );
  }
  if (!lead) return null;

  const notes = Array.isArray(lead.notes) ? lead.notes : [];
  const history = Array.isArray(lead.statusHistory) ? lead.statusHistory : [];

  return (
    <div className="mp-stack">
      <div>
        <Link
          to="/demo/leads"
          className="mp-link mp-text-sm"
          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Leads</span>
        </Link>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            flexWrap: "wrap",
            marginTop: 8
          }}
        >
          <h2 className="mp-page-title" style={{ margin: 0 }}>
            {lead.title}
          </h2>
          <LeadStatusBadge status={lead.status} />
          {lead.archivedAt && <span className="mp-badge">Archived</span>}
          <span className="mp-demo-readonly-tag">
            <Lock size={11} aria-hidden="true" />
            <span>Read-Only</span>
          </span>
        </div>
      </div>

      <section className="mp-card" aria-label="Lead overview">
        <h3 className="mp-section-title">Opportunity Overview</h3>
        <dl className="mp-detail-grid">
          <div>
            <dt className="text-secondary">Company</dt>
            <dd>
              {lead.companyId?._id ? (
                <Link to={`/demo/companies/${lead.companyId._id}`} className="mp-link">
                  {lead.companyId.name}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-secondary">Contact</dt>
            <dd>
              {lead.contactId ? `${lead.contactId.firstName} ${lead.contactId.lastName}` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-secondary">Estimated Value</dt>
            <dd>
              {lead.currency || "INR"} {Number(lead.estimatedValue || 0).toLocaleString("en-IN")}
            </dd>
          </div>
          <div>
            <dt className="text-secondary">Assigned Rep (Demo)</dt>
            <dd>{formatUser(lead.assignedTo)}</dd>
          </div>
          <div>
            <dt className="text-secondary">Source</dt>
            <dd>{lead.source || "—"}</dd>
          </div>
          <div>
            <dt className="text-secondary">Next Follow-Up</dt>
            <dd>{formatBusinessDate(lead.nextFollowUpAt)}</dd>
          </div>
          <div>
            <dt className="text-secondary">Created</dt>
            <dd>{formatBusinessDateTime(lead.createdAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="mp-card" aria-label="Lead notes">
        <h3 className="mp-section-title">Notes ({notes.length})</h3>
        {notes.length === 0 ? (
          <p className="text-secondary mp-text-sm">No notes recorded for this demo lead.</p>
        ) : (
          <ul className="mp-demo-note-list">
            {notes.map((note, idx) => (
              <li key={note._id || idx} className="mp-demo-note-item">
                <p style={{ margin: "0 0 4px" }}>{note.body || note.text}</p>
                <span className="text-secondary mp-text-sm">
                  {formatUser(note.createdBy)} &middot; {formatBusinessDateTime(note.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mp-card" aria-label="Lead status history">
        <h3 className="mp-section-title">Status History ({history.length})</h3>
        {history.length === 0 ? (
          <p className="text-secondary mp-text-sm">No status transitions recorded.</p>
        ) : (
          <ul className="mp-demo-note-list">
            {history.map((entry, idx) => (
              <li key={entry._id || idx} className="mp-demo-note-item">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <LeadStatusBadge status={entry.fromStatus || entry.previousStatus || "New"} />
                  <span className="text-secondary">&rarr;</span>
                  <LeadStatusBadge status={entry.toStatus || entry.status} />
                </div>
                {entry.note && (
                  <p className="mp-text-sm" style={{ margin: "6px 0 2px" }}>
                    {entry.note}
                  </p>
                )}
                <span className="text-secondary mp-text-sm">
                  {formatUser(entry.changedBy)} &middot; {formatBusinessDateTime(entry.changedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
