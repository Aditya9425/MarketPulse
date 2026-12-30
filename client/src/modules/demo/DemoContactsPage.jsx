import { useCallback, useEffect, useState } from "react";
import { Building2, Lock, RotateCcw, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDate } from "../campaigns/campaignDates.js";
import { listDemoCompanies, listDemoContacts } from "./demo.service.js";

export function DemoContactsPage() {
  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [companyId, setCompanyId] = useState("");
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

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listDemoContacts({
        page,
        limit: 20,
        archived: archived ? "true" : "false",
        search: debouncedSearch.trim(),
        companyId,
        sortBy,
        sortOrder
      });
      setContacts(result.contacts);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, archived, debouncedSearch, companyId, sortBy, sortOrder]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const handleReset = () => {
    setSearch("");
    setCompanyId("");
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
              Contacts
            </h2>
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            Fictional stakeholders and decision-makers linked to demo jewellery ERP companies.
          </p>
        </div>

        <div className="mp-demo-tabs" role="group" aria-label="Contact view mode">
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

      <section className="mp-card" aria-label="Contact filters">
        <div className="mp-demo-filter-grid mp-demo-filter-grid-contacts">
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-ct-search">
              Search
            </label>
            <input
              id="demo-ct-search"
              className="mp-input"
              type="search"
              placeholder="Name, email or designation..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-ct-company">
              Company
            </label>
            <select
              id="demo-ct-company"
              className="mp-select"
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All demo companies</option>
              {companies.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-ct-sort">
              Sort By
            </label>
            <select
              id="demo-ct-sort"
              className="mp-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="createdAt">Created Date</option>
              <option value="firstName">First Name</option>
              <option value="lastName">Last Name</option>
              <option value="email">Email</option>
            </select>
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-ct-order">
              Order
            </label>
            <select
              id="demo-ct-order"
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
      </section>

      {error && <ErrorState message={error} onRetry={fetchContacts} />}

      <section className="mp-card" aria-label="Demo contacts list">
        {loading ? (
          <LoadingState message="Loading demo contacts..." />
        ) : contacts.length === 0 ? (
          <div className="mp-empty-state" role="status">
            <Users size={24} className="text-secondary" aria-hidden="true" />
            <p className="text-secondary">
              {archived
                ? "No archived demo contacts match your filters."
                : "No demo contacts match your filters."}
            </p>
          </div>
        ) : (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Contact</th>
                    <th>Designation</th>
                    <th>Company</th>
                    <th>Email (Fictional)</th>
                    <th>Phone</th>
                    <th>Created</th>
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
                      <td>
                        {contact.designation ? (
                          <span className="mp-badge">{contact.designation}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {contact.companyId?._id ? (
                          <Link
                            to={`/demo/companies/${contact.companyId._id}`}
                            className="mp-link"
                            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                          >
                            <Building2 size={13} aria-hidden="true" />
                            <span>{contact.companyId.name}</span>
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{contact.email || "—"}</td>
                      <td className="mp-demo-nowrap">{contact.phone || "—"}</td>
                      <td className="mp-demo-nowrap">{formatBusinessDate(contact.createdAt)}</td>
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
