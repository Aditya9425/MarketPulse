import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDate } from "../campaigns/campaignDates.js";
import { LEAD_STATUS_ORDER } from "../campaigns/campaigns.service.js";
import { IntentBadge } from "../companies/IntentBadge.jsx";
import {
  getDemoCampaignAnalytics,
  getDemoCampaignAudience,
  getDemoCampaignById
} from "./demo.service.js";

function formatLocation(location) {
  if (!location) return "—";
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

export function DemoCampaignDetailsPage() {
  const { campaignId } = useParams();
  const [searchParams] = useSearchParams();
  const includeArchived = searchParams.get("includeArchived") === "true";

  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeTab, setActiveTab] = useState("audience");
  const [audience, setAudience] = useState({ associatedCompanies: [], matchingCompanies: [] });
  const [audienceMeta, setAudienceMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [audiencePage, setAudiencePage] = useState(1);
  const [audienceError, setAudienceError] = useState("");

  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedWindow, setAppliedWindow] = useState({ from: "", to: "" });

  const loadCampaign = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getDemoCampaignById(campaignId, { includeArchived });
      setCampaign(data);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [campaignId, includeArchived]);

  useEffect(() => {
    loadCampaign();
  }, [loadCampaign]);

  useEffect(() => {
    if (!campaign || campaign.archivedAt) return undefined;
    let active = true;
    setAudienceError("");

    getDemoCampaignAudience(campaignId, { page: audiencePage, limit: 20 })
      .then((res) => {
        if (!active) return;
        setAudience({
          associatedCompanies: res.associatedCompanies,
          matchingCompanies: res.matchingCompanies
        });
        setAudienceMeta(res.meta);
      })
      .catch((err) => {
        if (!active) return;
        setAudienceError(normalizeApiError(err).message);
      });

    return () => {
      active = false;
    };
  }, [campaign, campaignId, audiencePage]);

  useEffect(() => {
    if (!campaign) return undefined;
    let active = true;
    setAnalyticsError("");

    getDemoCampaignAnalytics(campaignId, {
      includeArchived: includeArchived ? "true" : undefined,
      from: appliedWindow.from || undefined,
      to: appliedWindow.to || undefined
    })
      .then((res) => {
        if (!active) return;
        setAnalytics(res);
      })
      .catch((err) => {
        if (!active) return;
        setAnalyticsError(normalizeApiError(err).message);
      });

    return () => {
      active = false;
    };
  }, [campaign, campaignId, includeArchived, appliedWindow]);

  if (loading) return <LoadingState message="Loading demo campaign details..." />;
  if (error) {
    return (
      <div className="mp-stack">
        <Link to="/demo/campaigns" className="mp-btn mp-btn-sm" style={{ alignSelf: "flex-start" }}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Campaigns</span>
        </Link>
        <ErrorState title="Unable to load campaign" message={error} onRetry={loadCampaign} />
      </div>
    );
  }
  if (!campaign) return null;

  const metrics = analytics?.metrics;

  return (
    <div className="mp-stack">
      <div className="mp-demo-section-header">
        <div>
          <Link
            to="/demo/campaigns"
            className="mp-link mp-text-sm"
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Campaigns</span>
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
              {campaign.name}
            </h2>
            <span className={`mp-badge${campaign.status === "Active" ? " mp-badge-success" : ""}`}>
              {campaign.status}
            </span>
            {campaign.archivedAt && <span className="mp-badge">Archived</span>}
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          {campaign.description && (
            <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
              {campaign.description}
            </p>
          )}
        </div>

        <div className="mp-demo-tabs" role="tablist" aria-label="Campaign detail tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audience"}
            className={`mp-demo-tab${activeTab === "audience" ? " mp-demo-tab-active" : ""}`}
            onClick={() => setActiveTab("audience")}
          >
            Audience
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "analytics"}
            className={`mp-demo-tab${activeTab === "analytics" ? " mp-demo-tab-active" : ""}`}
            onClick={() => setActiveTab("analytics")}
          >
            Analytics
          </button>
        </div>
      </div>

      <section className="mp-card" aria-label="Campaign summary">
        <dl className="mp-detail-grid">
          <div>
            <dt className="text-secondary">Start Date</dt>
            <dd>{formatBusinessDate(campaign.startDate)}</dd>
          </div>
          <div>
            <dt className="text-secondary">End Date</dt>
            <dd>{formatBusinessDate(campaign.endDate)}</dd>
          </div>
          <div>
            <dt className="text-secondary">Target Industry</dt>
            <dd>{campaign.targetIndustry || "All industries"}</dd>
          </div>
          <div>
            <dt className="text-secondary">Target Location</dt>
            <dd>{formatLocation(campaign.targetLocation)}</dd>
          </div>
          <div>
            <dt className="text-secondary">Minimum Intent Score</dt>
            <dd>{campaign.minimumIntentScore ?? 0}</dd>
          </div>
          <div>
            <dt className="text-secondary">Associated Companies</dt>
            <dd>{campaign.associatedCompanyCount ?? 0}</dd>
          </div>
        </dl>
      </section>

      {activeTab === "audience" ? (
        <div className="mp-stack">
          {audienceError && <ErrorState message={audienceError} />}

          <section className="mp-card" aria-label="Associated companies">
            <h3 className="mp-section-title">
              Associated Companies ({audience.associatedCompanies.length})
            </h3>
            {campaign.archivedAt ? (
              <p className="text-secondary mp-text-sm">
                Audience preview is unavailable for archived campaigns.
              </p>
            ) : audience.associatedCompanies.length === 0 ? (
              <p className="text-secondary mp-text-sm">No companies are currently associated.</p>
            ) : (
              <div className="mp-table-wrap">
                <table className="mp-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th>Industry</th>
                      <th>Location</th>
                      <th>Intent</th>
                      <th>Targeted At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audience.associatedCompanies.map((comp) => (
                      <tr key={comp._id}>
                        <td>
                          <Link to={`/demo/companies/${comp._id}`} className="mp-link">
                            <strong>{comp.name}</strong>
                          </Link>
                        </td>
                        <td>{comp.industry || "—"}</td>
                        <td>{formatLocation(comp.location)}</td>
                        <td>
                          <IntentBadge
                            score={comp.intentScore ?? 0}
                            classification={comp.intentClassification || "Low"}
                          />
                        </td>
                        <td>{formatBusinessDate(comp.targetedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {!campaign.archivedAt && (
            <section className="mp-card" aria-label="Matching companies">
              <h3 className="mp-section-title">
                Matching Target Companies ({audienceMeta.total || 0})
              </h3>
              {audience.matchingCompanies.length === 0 ? (
                <p className="text-secondary mp-text-sm">
                  No demo companies match this campaign&apos;s targeting criteria.
                </p>
              ) : (
                <>
                  <div className="mp-table-wrap">
                    <table className="mp-table">
                      <thead>
                        <tr>
                          <th>Company</th>
                          <th>Industry</th>
                          <th>Size</th>
                          <th>Intent</th>
                          <th>Association</th>
                        </tr>
                      </thead>
                      <tbody>
                        {audience.matchingCompanies.map((comp) => (
                          <tr key={comp._id}>
                            <td>
                              <Link to={`/demo/companies/${comp._id}`} className="mp-link">
                                <strong>{comp.name}</strong>
                              </Link>
                            </td>
                            <td>{comp.industry || "—"}</td>
                            <td>{comp.companySize || "—"}</td>
                            <td>
                              <IntentBadge
                                score={comp.intentScore ?? 0}
                                classification={comp.intentClassification || "Low"}
                              />
                            </td>
                            <td>
                              <span
                                className={`mp-badge${comp.isAssociated ? " mp-badge-success" : ""}`}
                              >
                                {comp.isAssociated ? "Associated" : "Eligible"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div
                    className="mp-table-header-row"
                    style={{ marginTop: "var(--space-3)", marginBottom: 0 }}
                  >
                    <span className="text-secondary mp-text-sm">
                      Page {audienceMeta.page} of {audienceMeta.totalPages || 1}
                    </span>
                    <div className="mp-pagination">
                      <button
                        type="button"
                        className="mp-btn mp-btn-sm"
                        disabled={audienceMeta.page <= 1}
                        onClick={() => setAudiencePage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        className="mp-btn mp-btn-sm"
                        disabled={audienceMeta.page >= (audienceMeta.totalPages || 1)}
                        onClick={() => setAudiencePage((p) => p + 1)}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      ) : (
        <div className="mp-stack">
          <section className="mp-card" aria-label="Campaign analytics date filter">
            <form
              className="mp-form-inline"
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedWindow({ from: fromDate, to: toDate });
              }}
            >
              <div className="mp-field" style={{ maxWidth: 190 }}>
                <label htmlFor="demo-camp-from" className="mp-label">
                  From
                </label>
                <input
                  id="demo-camp-from"
                  type="date"
                  className="mp-input"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div className="mp-field" style={{ maxWidth: 190 }}>
                <label htmlFor="demo-camp-to" className="mp-label">
                  To
                </label>
                <input
                  id="demo-camp-to"
                  type="date"
                  className="mp-input"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
              <button type="submit" className="mp-btn mp-btn-primary">
                Apply Window
              </button>
              <button
                type="button"
                className="mp-btn"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setAppliedWindow({ from: "", to: "" });
                }}
              >
                Reset
              </button>
            </form>
          </section>

          {analyticsError && <ErrorState message={analyticsError} />}

          {metrics && (
            <>
              <div className="mp-summary-grid">
                <article className="mp-card mp-summary-card">
                  <span className="text-secondary mp-summary-label">Associated Companies</span>
                  <span className="mp-summary-value">{metrics.activeAssociatedCompanyCount}</span>
                </article>
                <article className="mp-card mp-summary-card">
                  <span className="text-secondary mp-summary-label">Targeted Contacts</span>
                  <span className="mp-summary-value">{metrics.targetedContactCount}</span>
                </article>
                <article className="mp-card mp-summary-card">
                  <span className="text-secondary mp-summary-label">Attributed Enquiries</span>
                  <span className="mp-summary-value">{metrics.enquiriesCount}</span>
                </article>
                <article className="mp-card mp-summary-card">
                  <span className="text-secondary mp-summary-label">Eligible Leads</span>
                  <span className="mp-summary-value">{metrics.eligibleLeadsCreated}</span>
                </article>
                <article className="mp-card mp-summary-card">
                  <span className="text-secondary mp-summary-label">Converted Leads</span>
                  <span className="mp-summary-value">{metrics.convertedLeads}</span>
                </article>
                <article className="mp-card mp-summary-card">
                  <span className="text-secondary mp-summary-label">Conversion Rate</span>
                  <span className="mp-summary-value">{metrics.conversionRate}%</span>
                </article>
              </div>

              <section className="mp-card" aria-label="Campaign leads by status">
                <h3 className="mp-section-title">Attributed Leads by Status</h3>
                <div className="mp-capability-grid">
                  {LEAD_STATUS_ORDER.map((statusName) => (
                    <div key={statusName} className="mp-capability-item">
                      <span>{statusName}</span>
                      <span className="mp-badge">{metrics.leadsByStatus?.[statusName] ?? 0}</span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
