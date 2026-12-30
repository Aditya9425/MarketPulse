import { useCallback, useEffect, useState } from "react";
import { Activity as ActivityIcon, ArrowLeft, Lock } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDate, formatBusinessDateTime } from "../campaigns/campaignDates.js";
import { ACTIVITY_EVENT_META } from "../companies/CompanyActivityTimeline.jsx";
import { IntentBadge } from "../companies/IntentBadge.jsx";
import { LeadStatusBadge } from "../leads/LeadStatusBadge.jsx";
import {
  getDemoCompanyById,
  listDemoCompanyActivities,
  listDemoCompanyCampaigns,
  listDemoContacts,
  listDemoLeads
} from "./demo.service.js";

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

export function DemoCompanyDetailsPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const includeArchived = searchParams.get("includeArchived") === "true";

  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [contacts, setContacts] = useState([]);
  const [leads, setLeads] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activityMeta, setActivityMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [activityPage, setActivityPage] = useState(1);
  const [eventType, setEventType] = useState("");

  const loadCompany = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getDemoCompanyById(id, { includeArchived });
      setCompany(data);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id, includeArchived]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany]);

  useEffect(() => {
    if (!company || company.archivedAt) return undefined;
    let active = true;

    Promise.all([
      listDemoContacts({ companyId: company._id, limit: 20 }),
      listDemoLeads({ companyId: company._id, limit: 20 }),
      listDemoCompanyCampaigns(company._id)
    ])
      .then(([contactsRes, leadsRes, campaignsRes]) => {
        if (!active) return;
        setContacts(contactsRes.contacts);
        setLeads(leadsRes.leads);
        setCampaigns(campaignsRes);
      })
      .catch(() => {
        if (!active) return;
        setContacts([]);
        setLeads([]);
        setCampaigns([]);
      });

    return () => {
      active = false;
    };
  }, [company]);

  useEffect(() => {
    if (!company || company.archivedAt) return undefined;
    let active = true;

    listDemoCompanyActivities(company._id, {
      page: activityPage,
      limit: 10,
      eventType
    })
      .then((res) => {
        if (!active) return;
        setActivities(res.activities);
        setActivityMeta(res.meta);
      })
      .catch(() => {
        if (!active) return;
        setActivities([]);
      });

    return () => {
      active = false;
    };
  }, [company, activityPage, eventType]);

  if (loading) return <LoadingState message="Loading demo company details..." />;
  if (error) {
    return (
      <div className="mp-stack">
        <Link to="/demo/companies" className="mp-btn mp-btn-sm" style={{ alignSelf: "flex-start" }}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Companies</span>
        </Link>
        <ErrorState title="Unable to load company" message={error} onRetry={loadCompany} />
      </div>
    );
  }
  if (!company) return null;

  const isArchived = Boolean(company.archivedAt);

  return (
    <div className="mp-stack">
      <div className="mp-demo-section-header">
        <div>
          <Link
            to="/demo/companies"
            className="mp-link mp-text-sm"
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Companies</span>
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
              {company.name}
            </h2>
            <IntentBadge
              score={company.intentScore ?? 0}
              classification={company.intentClassification || "Low"}
            />
            {isArchived && <span className="mp-badge">Archived</span>}
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            {company.industry || "Unspecified industry"} &middot; {formatLocation(company.location)}
          </p>
        </div>
      </div>

      <section className="mp-card" aria-label="Company overview">
        <h3 className="mp-section-title">Account Overview</h3>
        <dl className="mp-detail-grid">
          <div>
            <dt className="text-secondary">Status</dt>
            <dd>{company.status || "—"}</dd>
          </div>
          <div>
            <dt className="text-secondary">Company Size</dt>
            <dd>{company.companySize || "—"}</dd>
          </div>
          <div>
            <dt className="text-secondary">Website</dt>
            <dd>{company.website || "—"}</dd>
          </div>
          <div>
            <dt className="text-secondary">Assigned Rep (Demo)</dt>
            <dd>{formatUser(company.assignedTo)}</dd>
          </div>
          <div>
            <dt className="text-secondary">Last Scored</dt>
            <dd>{formatBusinessDateTime(company.lastScoredAt)}</dd>
          </div>
          <div>
            <dt className="text-secondary">Created</dt>
            <dd>{formatBusinessDate(company.createdAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="mp-card" aria-label="Associated contacts">
        <h3 className="mp-section-title">Contacts ({contacts.length})</h3>
        {contacts.length === 0 ? (
          <p className="text-secondary mp-text-sm">No contacts associated with this company.</p>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Email</th>
                  <th>Phone</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((contact) => (
                  <tr key={contact._id}>
                    <td>
                      <strong>
                        {contact.firstName} {contact.lastName}
                      </strong>
                    </td>
                    <td>{contact.designation || "—"}</td>
                    <td>{contact.email || "—"}</td>
                    <td>{contact.phone || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mp-card" aria-label="Associated leads">
        <h3 className="mp-section-title">Leads ({leads.length})</h3>
        {leads.length === 0 ? (
          <p className="text-secondary mp-text-sm">No leads associated with this company.</p>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Status</th>
                  <th>Est. Value</th>
                  <th>Assigned Rep</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead._id}>
                    <td>
                      <Link to={`/demo/leads/${lead._id}`} className="mp-link">
                        <strong>{lead.title}</strong>
                      </Link>
                    </td>
                    <td>
                      <LeadStatusBadge status={lead.status} />
                    </td>
                    <td>₹{Number(lead.estimatedValue || 0).toLocaleString("en-IN")}</td>
                    <td>{formatUser(lead.assignedTo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mp-card" aria-label="Campaign associations">
        <h3 className="mp-section-title">Campaign Associations ({campaigns.length})</h3>
        {campaigns.length === 0 ? (
          <p className="text-secondary mp-text-sm">No campaigns linked to this company.</p>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Status</th>
                  <th>Targeted At</th>
                  <th>Window</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((camp) => (
                  <tr key={camp._id}>
                    <td>
                      <Link to={`/demo/campaigns/${camp._id}`} className="mp-link">
                        <strong>{camp.name}</strong>
                      </Link>
                    </td>
                    <td>
                      <span className="mp-badge">{camp.status}</span>
                    </td>
                    <td>{formatBusinessDate(camp.targetedAt)}</td>
                    <td>
                      {formatBusinessDate(camp.startDate)} – {formatBusinessDate(camp.endDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mp-card" aria-label="Demo company activity timeline">
        <div className="mp-table-header-row">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ActivityIcon size={16} aria-hidden="true" />
            <h3 className="mp-section-title" style={{ margin: 0 }}>
              Website Activity Timeline ({isArchived ? 0 : activityMeta.total})
            </h3>
          </div>
          {!isArchived && (
            <select
              aria-label="Filter company activities by event type"
              className="mp-select"
              style={{ width: "auto", minWidth: 180 }}
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setActivityPage(1);
              }}
            >
              <option value="">All event types</option>
              {Object.entries(ACTIVITY_EVENT_META).map(([key, info]) => (
                <option key={key} value={key}>
                  {info.label}
                </option>
              ))}
            </select>
          )}
        </div>

        {isArchived ? (
          <p className="text-secondary mp-text-sm">
            Activity timeline is unavailable for archived companies.
          </p>
        ) : activities.length === 0 ? (
          <p className="text-secondary mp-text-sm">
            No demo website activities match the selected filter.
          </p>
        ) : (
          <>
            <ul className="mp-demo-note-list">
              {activities.map((item) => {
                const info = ACTIVITY_EVENT_META[item.eventType] || {
                  label: item.eventType,
                  description: "Website activity recorded."
                };
                return (
                  <li key={item.eventId || item._id} className="mp-demo-note-item">
                    <div className="mp-table-header-row" style={{ marginBottom: 4 }}>
                      <strong>{info.label}</strong>
                      <div style={{ display: "flex", gap: 6 }}>
                        <span className="mp-badge">+{item.pointsAwarded ?? 0} pts</span>
                        <span className="mp-badge">{item.processingStatus}</span>
                      </div>
                    </div>
                    <p className="text-secondary mp-text-sm" style={{ margin: "2px 0" }}>
                      {info.description}
                    </p>
                    <p className="text-secondary mp-text-sm" style={{ margin: 0 }}>
                      Page: <code>{item.page}</code> &middot;{" "}
                      {formatBusinessDateTime(item.occurredAt)}
                    </p>
                  </li>
                );
              })}
            </ul>
            <div
              className="mp-table-header-row"
              style={{ marginTop: "var(--space-3)", marginBottom: 0 }}
            >
              <span className="text-secondary mp-text-sm">
                Page {activityMeta.page} of {activityMeta.totalPages || 1} ({activityMeta.total}{" "}
                total)
              </span>
              <div className="mp-pagination">
                <button
                  type="button"
                  className="mp-btn mp-btn-sm"
                  disabled={activityMeta.page <= 1}
                  onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="mp-btn mp-btn-sm"
                  disabled={activityMeta.page >= (activityMeta.totalPages || 1)}
                  onClick={() => setActivityPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
