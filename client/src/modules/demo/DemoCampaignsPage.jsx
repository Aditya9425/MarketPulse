import { useCallback, useEffect, useState } from "react";
import { Eye, Lock, Megaphone, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDate } from "../campaigns/campaignDates.js";
import { CAMPAIGN_STATUSES } from "../campaigns/campaigns.service.js";
import { listDemoCampaigns } from "./demo.service.js";

function formatTargetAudience(campaign) {
  const parts = [];
  if (campaign.targetIndustry) parts.push(campaign.targetIndustry);
  const loc = campaign.targetLocation || {};
  const locParts = [loc.city, loc.state, loc.country].filter(Boolean);
  if (locParts.length > 0) parts.push(locParts.join(", "));
  if (Array.isArray(campaign.targetCompanySize) && campaign.targetCompanySize.length > 0) {
    parts.push(campaign.targetCompanySize.join("/"));
  }
  if (typeof campaign.minimumIntentScore === "number" && campaign.minimumIntentScore > 0) {
    parts.push(`Intent ≥ ${campaign.minimumIntentScore}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "All active companies";
}

function statusBadgeClass(status) {
  if (status === "Active") return "mp-badge mp-badge-success";
  return "mp-badge";
}

export function DemoCampaignsPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listDemoCampaigns({
        page,
        limit: 20,
        includeArchived: includeArchived ? "true" : "false",
        search: debouncedSearch.trim(),
        status,
        sortBy,
        sortOrder
      });
      setCampaigns(result.campaigns);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, includeArchived, debouncedSearch, status, sortBy, sortOrder]);

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  const handleReset = () => {
    setSearch("");
    setStatus("");
    setIncludeArchived(false);
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  return (
    <div className="mp-stack">
      <div className="mp-demo-section-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <h2 className="mp-page-title" style={{ margin: 0 }}>
              Campaigns
            </h2>
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            Fictional marketing campaigns, target audiences, and ANA-02 attribution metrics.
          </p>
        </div>
      </div>

      <section className="mp-card" aria-label="Campaign filters">
        <div className="mp-form-inline">
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-cp-search">
              Search
            </label>
            <input
              id="demo-cp-search"
              className="mp-input"
              type="search"
              placeholder="Name, description or industry..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="mp-field" style={{ maxWidth: 150 }}>
            <label className="mp-label" htmlFor="demo-cp-status">
              Status
            </label>
            <select
              id="demo-cp-status"
              className="mp-select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {CAMPAIGN_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="mp-field" style={{ maxWidth: 165 }}>
            <label className="mp-label" htmlFor="demo-cp-sort">
              Sort By
            </label>
            <select
              id="demo-cp-sort"
              className="mp-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="createdAt">Created Date</option>
              <option value="name">Name</option>
              <option value="startDate">Start Date</option>
              <option value="endDate">End Date</option>
              <option value="minimumIntentScore">Minimum Intent Score</option>
              <option value="status">Status</option>
            </select>
          </div>
          <div className="mp-field" style={{ maxWidth: 130 }}>
            <label className="mp-label" htmlFor="demo-cp-order">
              Order
            </label>
            <select
              id="demo-cp-order"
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
          <button type="button" className="mp-btn" onClick={handleReset}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
        <div style={{ marginTop: "var(--space-3)" }}>
          <label
            htmlFor="demo-cp-archived"
            style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.85rem" }}
          >
            <input
              id="demo-cp-archived"
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                setIncludeArchived(e.target.checked);
                setPage(1);
              }}
            />
            <span>Include archived campaigns</span>
          </label>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={fetchCampaigns} />}

      <section className="mp-card" aria-label="Demo campaigns list">
        {loading ? (
          <LoadingState message="Loading demo campaigns..." />
        ) : campaigns.length === 0 ? (
          <div className="mp-empty-state" role="status">
            <Megaphone size={24} className="text-secondary" aria-hidden="true" />
            <p className="text-secondary">No demo campaigns match your filters.</p>
          </div>
        ) : (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Status</th>
                    <th>Target Audience</th>
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Associated / Target</th>
                    <th className="mp-col-actions">View</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((campaign) => {
                    const isArchived = Boolean(campaign.archivedAt);
                    return (
                      <tr key={campaign._id}>
                        <td>
                          <div>
                            <Link
                              to={`/demo/campaigns/${campaign._id}${isArchived ? "?includeArchived=true" : ""}`}
                              className="mp-link"
                            >
                              <strong>{campaign.name}</strong>
                            </Link>
                            {isArchived && (
                              <span className="mp-badge" style={{ marginLeft: 8 }}>
                                Archived
                              </span>
                            )}
                          </div>
                          {campaign.description && (
                            <div className="text-secondary mp-text-sm">{campaign.description}</div>
                          )}
                        </td>
                        <td>
                          <span className={statusBadgeClass(campaign.status)}>
                            {campaign.status}
                          </span>
                        </td>
                        <td>{formatTargetAudience(campaign)}</td>
                        <td>{formatBusinessDate(campaign.startDate)}</td>
                        <td>{formatBusinessDate(campaign.endDate)}</td>
                        <td>
                          {campaign.associatedCompanyCount ?? 0}
                          {typeof campaign.targetCompanyCount === "number"
                            ? ` / ${campaign.targetCompanyCount}`
                            : ""}
                        </td>
                        <td className="mp-col-actions">
                          <Link
                            to={`/demo/campaigns/${campaign._id}${isArchived ? "?includeArchived=true" : ""}`}
                            className="mp-btn mp-btn-sm"
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>Details</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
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
    </div>
  );
}
