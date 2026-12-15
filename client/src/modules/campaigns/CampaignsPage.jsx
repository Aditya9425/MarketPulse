import { useCallback, useEffect, useRef, useState } from "react";
import { Megaphone, Pencil, Plus, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import { CAMPAIGN_STATUSES, listCampaigns } from "./campaigns.service.js";
import { formatBusinessDate } from "./campaignDates.js";
import { CampaignFormModal } from "./CampaignFormModal.jsx";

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
  switch (status) {
    case "Active":
      return "mp-badge mp-badge-success";
    case "Completed":
      return "mp-badge mp-badge-info";
    default:
      return "mp-badge";
  }
}

export function CampaignsPage() {
  const { can } = usePermissions();
  const canManage = can(CAPABILITIES.MANAGE_CAMPAIGNS);

  const [campaigns, setCampaigns] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const debouncedSearch = useDebounce(search, 300);

  const [modalState, setModalState] = useState({ open: false, mode: "create", campaign: null });
  const abortControllerRef = useRef(null);

  const fetchCampaigns = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError("");
    try {
      const result = await listCampaigns(
        {
          page,
          limit: 20,
          includeArchived: includeArchived ? "true" : "false",
          search: debouncedSearch.trim(),
          status,
          sortBy,
          sortOrder
        },
        { signal: controller.signal }
      );
      setCampaigns(result.campaigns);
      setMeta(result.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      setError(normalizeApiError(err).message);
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false);
      }
    }
  }, [page, includeArchived, debouncedSearch, status, sortBy, sortOrder]);

  useEffect(() => {
    fetchCampaigns();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchCampaigns]);

  const handleFilterChange = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch("");
    setStatus("");
    setIncludeArchived(false);
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleModalSaved = async () => {
    const savedMode = modalState.mode;
    setModalState({ open: false, mode: "create", campaign: null });
    setBanner(
      savedMode === "edit" ? "Campaign updated successfully." : "Campaign created successfully."
    );
    await fetchCampaigns();
  };

  const hasActiveFilters = Boolean(search.trim() || status || includeArchived);

  return (
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <h2 className="mp-page-title">Campaigns</h2>
          <p className="mp-page-subtitle">
            Plan marketing outreach, define target audiences, and track campaign execution.
          </p>
        </div>

        <div className="mp-action-group">
          {canManage && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => setModalState({ open: true, mode: "create", campaign: null })}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Create Campaign</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <section className="mp-card" aria-label="Campaign filters and sorting">
        <div className="mp-filter-grid">
          <div className="mp-field">
            <label className="mp-label" htmlFor="campaigns-search">
              Search
            </label>
            <input
              id="campaigns-search"
              className="mp-input"
              type="search"
              placeholder="Search name, description, industry..."
              value={search}
              onChange={handleFilterChange(setSearch)}
            />
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="campaigns-status">
              Status
            </label>
            <select
              id="campaigns-status"
              className="mp-select"
              value={status}
              onChange={handleFilterChange(setStatus)}
            >
              <option value="">All statuses</option>
              {CAMPAIGN_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="campaigns-sort-by">
              Sort By
            </label>
            <select
              id="campaigns-sort-by"
              className="mp-select"
              value={sortBy}
              onChange={handleFilterChange(setSortBy)}
            >
              <option value="createdAt">Created Date</option>
              <option value="updatedAt">Updated Date</option>
              <option value="name">Campaign Name</option>
              <option value="startDate">Start Date</option>
              <option value="endDate">End Date</option>
              <option value="minimumIntentScore">Minimum Intent Score</option>
              <option value="status">Status</option>
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="campaigns-sort-order">
              Order
            </label>
            <select
              id="campaigns-sort-order"
              className="mp-select"
              value={sortOrder}
              onChange={handleFilterChange(setSortOrder)}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>
        </div>

        <div className="mp-action-group" style={{ marginTop: "var(--space-3)" }}>
          <label className="mp-checkbox-label" htmlFor="campaigns-include-archived">
            <input
              id="campaigns-include-archived"
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => {
                setIncludeArchived(event.target.checked);
                setPage(1);
              }}
            />
            <span>Include archived campaigns</span>
          </label>

          <button type="button" className="mp-btn" onClick={handleResetFilters}>
            <Search size={14} aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={fetchCampaigns} />}

      {loading ? (
        <LoadingState message="Loading campaigns..." />
      ) : campaigns.length === 0 ? (
        <div className="mp-card mp-empty-state">
          <Megaphone size={24} aria-hidden="true" />
          <h3>{hasActiveFilters ? "No matching campaigns found" : "No campaigns yet"}</h3>
          <p className="mp-text-muted">
            {hasActiveFilters
              ? "Try adjusting your search query, status filter, or archived filter."
              : "Create your first marketing campaign to start targeting jewellery ERP accounts."}
          </p>
        </div>
      ) : (
        <div className="mp-card">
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
                  {canManage && <th className="mp-col-actions">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {campaigns.map((campaign) => {
                  const isArchived = Boolean(campaign.archivedAt);
                  const associatedDisplay =
                    typeof campaign.associatedCompanyCount === "number"
                      ? campaign.associatedCompanyCount
                      : "—";
                  const targetDisplay =
                    typeof campaign.targetCompanyCount === "number"
                      ? ` / ${campaign.targetCompanyCount}`
                      : "";

                  return (
                    <tr key={campaign._id}>
                      <td>
                        <div>
                          <Link
                            to={`/campaigns/${campaign._id}${isArchived ? "?includeArchived=true" : ""}`}
                            className="mp-link"
                          >
                            <strong>{campaign.name}</strong>
                          </Link>
                          {isArchived && (
                            <span className="mp-badge" style={{ marginLeft: "var(--space-2)" }}>
                              Archived
                            </span>
                          )}
                        </div>
                        {campaign.description && (
                          <div className="mp-text-muted">{campaign.description}</div>
                        )}
                      </td>
                      <td>
                        <span className={statusBadgeClass(campaign.status)}>{campaign.status}</span>
                      </td>
                      <td>{formatTargetAudience(campaign)}</td>
                      <td>{formatBusinessDate(campaign.startDate)}</td>
                      <td>{formatBusinessDate(campaign.endDate)}</td>
                      <td>
                        {associatedDisplay}
                        {targetDisplay}
                      </td>
                      {canManage && (
                        <td className="mp-col-actions">
                          {!isArchived ? (
                            <button
                              type="button"
                              className="mp-btn"
                              aria-label={`Edit ${campaign.name}`}
                              onClick={() => setModalState({ open: true, mode: "edit", campaign })}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <span className="mp-text-muted">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mp-pagination">
            <span className="mp-text-muted">
              Page {meta.page} of {meta.totalPages || 1} ({meta.total || 0} total)
            </span>
            <div className="mp-action-group">
              <button
                type="button"
                className="mp-btn"
                disabled={meta.page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="mp-btn"
                disabled={meta.page >= (meta.totalPages || 1)}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <CampaignFormModal
        isOpen={modalState.open}
        mode={modalState.mode}
        campaign={modalState.campaign}
        onClose={() => setModalState({ open: false, mode: "create", campaign: null })}
        onSaved={handleModalSaved}
      />
    </div>
  );
}
