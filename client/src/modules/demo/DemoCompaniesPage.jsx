import { useCallback, useEffect, useState } from "react";
import { Building2, Eye, Lock, MapPin, RotateCcw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { normalizeApiError } from "../../services/api.js";
import { IntentBadge } from "../companies/IntentBadge.jsx";
import { listDemoCompanies } from "./demo.service.js";

function formatLocation(location) {
  if (!location) return "—";
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

function formatRep(assignedTo) {
  if (!assignedTo) return "Unassigned";
  if (typeof assignedTo === "string") return assignedTo;
  const name = [assignedTo.firstName, assignedTo.lastName].filter(Boolean).join(" ").trim();
  return name || assignedTo.email || "Assigned";
}

export function DemoCompaniesPage() {
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [industry, setIndustry] = useState("");
  const [location, setLocation] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const debouncedSearch = useDebounce(search, 300);
  const debouncedIndustry = useDebounce(industry, 300);
  const debouncedLocation = useDebounce(location, 300);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listDemoCompanies({
        page,
        limit: 20,
        archived: archived ? "true" : "false",
        search: debouncedSearch.trim(),
        industry: debouncedIndustry.trim(),
        location: debouncedLocation.trim(),
        companySize,
        status,
        sortBy,
        sortOrder
      });
      setCompanies(result.companies);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    archived,
    debouncedSearch,
    debouncedIndustry,
    debouncedLocation,
    companySize,
    status,
    sortBy,
    sortOrder
  ]);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  const handleReset = () => {
    setSearch("");
    setIndustry("");
    setLocation("");
    setCompanySize("");
    setStatus("");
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
              Companies
            </h2>
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            Fictional jewellery ERP prospect accounts, ownership, and buying intent scores.
          </p>
        </div>

        <div className="mp-demo-tabs" role="group" aria-label="Company view mode">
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

      <section className="mp-card" aria-label="Company filters">
        <div className="mp-demo-filter-stack">
          <div className="mp-demo-filter-grid mp-demo-filter-grid-companies">
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-co-search">
                Search
              </label>
              <input
                id="demo-co-search"
                className="mp-input"
                type="search"
                placeholder="Name, industry or website..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-co-industry">
                Industry
              </label>
              <input
                id="demo-co-industry"
                className="mp-input"
                type="text"
                placeholder="e.g. Retail"
                value={industry}
                onChange={(e) => {
                  setIndustry(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-co-location">
                Location
              </label>
              <input
                id="demo-co-location"
                className="mp-input"
                type="text"
                placeholder="City, state or country"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-co-size">
                Size
              </label>
              <select
                id="demo-co-size"
                className="mp-select"
                value={companySize}
                onChange={(e) => {
                  setCompanySize(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All sizes</option>
                <option value="Small">Small</option>
                <option value="Medium">Medium</option>
                <option value="Large">Large</option>
              </select>
            </div>
            <div className="mp-field">
              <label className="mp-label" htmlFor="demo-co-status">
                Status
              </label>
              <select
                id="demo-co-status"
                className="mp-select"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option value="Prospect">Prospect</option>
                <option value="Customer">Customer</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="mp-demo-filter-toolbar">
            <div className="mp-demo-filter-sort-group">
              <div className="mp-field">
                <label className="mp-label" htmlFor="demo-co-sort">
                  Sort By
                </label>
                <select
                  id="demo-co-sort"
                  className="mp-select"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="createdAt">Created Date</option>
                  <option value="name">Name</option>
                  <option value="intentScore">Intent Score</option>
                  <option value="status">Status</option>
                </select>
              </div>
              <div className="mp-field">
                <label className="mp-label" htmlFor="demo-co-order">
                  Order
                </label>
                <select
                  id="demo-co-order"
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

      {error && <ErrorState message={error} onRetry={fetchCompanies} />}

      <section className="mp-card" aria-label="Demo companies list">
        {loading ? (
          <LoadingState message="Loading demo companies..." />
        ) : companies.length === 0 ? (
          <div className="mp-empty-state" role="status">
            <Building2 size={24} className="text-secondary" aria-hidden="true" />
            <p className="text-secondary">
              {archived
                ? "No archived demo companies match your filters."
                : "No demo companies match your filters."}
            </p>
            <button type="button" className="mp-btn" onClick={handleReset}>
              <Search size={14} aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          </div>
        ) : (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Industry</th>
                    <th>Location</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Buying Intent</th>
                    <th>Assigned Rep</th>
                    <th className="mp-col-actions">View</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((company) => (
                    <tr key={company._id}>
                      <td>
                        <Link
                          to={`/demo/companies/${company._id}${archived ? "?includeArchived=true" : ""}`}
                          className="mp-link"
                        >
                          <strong>{company.name}</strong>
                        </Link>
                      </td>
                      <td>{company.industry || "—"}</td>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <MapPin size={13} className="text-secondary" aria-hidden="true" />
                          <span>{formatLocation(company.location)}</span>
                        </span>
                      </td>
                      <td>{company.companySize || "—"}</td>
                      <td>
                        <span className="mp-badge">{company.status || "—"}</span>
                      </td>
                      <td>
                        <IntentBadge
                          score={company.intentScore ?? 0}
                          classification={company.intentClassification || "Low"}
                        />
                      </td>
                      <td>{formatRep(company.assignedTo)}</td>
                      <td className="mp-col-actions">
                        <Link
                          to={`/demo/companies/${company._id}${archived ? "?includeArchived=true" : ""}`}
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
