import { useCallback, useEffect, useState } from "react";
import { Eye, Lock, RotateCcw, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDate } from "../campaigns/campaignDates.js";
import { LEAD_STATUSES } from "../leads/leads.service.js";
import { LeadStatusBadge } from "../leads/LeadStatusBadge.jsx";
import { listDemoCompanies, listDemoLeads } from "./demo.service.js";

function formatUser(user) {
  if (!user) return "—";
  if (typeof user === "string") return user;
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email || "—";
}

export function DemoLeadsPage() {
  const [leads, setLeads] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [status, setStatus] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [followUpDue, setFollowUpDue] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);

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

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listDemoLeads({
        page,
        limit: 20,
        archived: archived ? "true" : "false",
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
  }, [page, archived, debouncedSearch, status, companyId, followUpDue, sortBy, sortOrder]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const handleReset = () => {
    setSearch("");
    setStatus("");
    setCompanyId("");
    setFollowUpDue("");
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
              Leads
            </h2>
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            Fictional sales pipeline opportunities, stages, follow-ups, and conversions.
          </p>
        </div>

        <div className="mp-demo-tabs" role="group" aria-label="Lead view mode">
          <button
            type="button"
            className={`mp-demo-tab${!archived ? " mp-demo-tab-active" : ""}`}
            aria-pressed={!archived}
            onClick={() => {
              setArchived(false);
              setPage(1);
            }}
          >
            Active
          </button>
          <button
            type="button"
            className={`mp-demo-tab${archived ? " mp-demo-tab-active" : ""}`}
            aria-pressed={archived}
            onClick={() => {
              setArchived(true);
              setPage(1);
            }}
          >
            Archived
          </button>
        </div>
      </div>

      <section className="mp-card" aria-label="Lead filters">
        <div className="mp-demo-filter-stack">
          <div className="mp-demo-filter-grid mp-demo-filter-grid-leads">
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-ld-search">
                Search
              </label>
              <input
                id="demo-ld-search"
                className="mp-input"
                type="search"
                placeholder="Search lead title..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-ld-status">
                Status
              </label>
              <select
                id="demo-ld-status"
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
              <label className="mp-label" htmlFor="demo-ld-company">
                Company
              </label>
              <select
                id="demo-ld-company"
                className="mp-select"
                value={companyId}
                onChange={(e) => {
                  setCompanyId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All companies</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-ld-followup">
                Follow-Up
              </label>
              <select
                id="demo-ld-followup"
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
          </div>

          <div className="mp-demo-filter-toolbar">
            <div className="mp-demo-filter-sort-group">
              <div className="mp-field">
                <label className="mp-label" htmlFor="demo-ld-sort">
                  Sort By
                </label>
                <select
                  id="demo-ld-sort"
                  className="mp-select"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="createdAt">Created Date</option>
                  <option value="estimatedValue">Deal Value</option>
                  <option value="nextFollowUpAt">Follow-Up Date</option>
                  <option value="title">Title</option>
                  <option value="status">Status</option>
                </select>
              </div>
              <div className="mp-field">
                <label className="mp-label" htmlFor="demo-ld-order">
                  Order
                </label>
                <select
                  id="demo-ld-order"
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
            </div>
            <button type="button" className="mp-btn" onClick={handleReset}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={fetchLeads} />}

      <section className="mp-card" aria-label="Demo leads list">
        {loading ? (
          <LoadingState message="Loading demo leads..." />
        ) : leads.length === 0 ? (
          <div className="mp-empty-state" role="status">
            <TrendingUp size={24} className="text-secondary" aria-hidden="true" />
            <p className="text-secondary">
              {archived
                ? "No archived demo leads match your filters."
                : "No demo leads match your filters."}
            </p>
          </div>
        ) : (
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
                    <th className="mp-col-actions">View</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
                    <tr key={lead._id}>
                      <td>
                        <Link
                          to={`/demo/leads/${lead._id}${archived ? "?includeArchived=true" : ""}`}
                          className="mp-link"
                        >
                          <strong>{lead.title}</strong>
                        </Link>
                      </td>
                      <td>
                        {lead.companyId?._id ? (
                          <Link to={`/demo/companies/${lead.companyId._id}`} className="mp-link">
                            {lead.companyId.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <LeadStatusBadge status={lead.status} />
                      </td>
                      <td>₹{Number(lead.estimatedValue || 0).toLocaleString("en-IN")}</td>
                      <td>{formatUser(lead.assignedTo)}</td>
                      <td>{formatBusinessDate(lead.nextFollowUpAt)}</td>
                      <td className="mp-col-actions">
                        <Link
                          to={`/demo/leads/${lead._id}${archived ? "?includeArchived=true" : ""}`}
                          className="mp-btn mp-btn-sm"
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>Details</span>
                        </Link>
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
    </div>
  );
}
