import { useCallback, useEffect, useState } from "react";
import { Archive, Building2, Eye, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import {
  archiveCompany,
  COMPANY_SIZES,
  COMPANY_STATUSES,
  listCompanies,
  restoreCompany
} from "./companies.service.js";
import { CompanyFormModal } from "./CompanyFormModal.jsx";
import { IntentBadge } from "./IntentBadge.jsx";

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

export function CompaniesPage() {
  const { can } = usePermissions();
  const canCreate = can(CAPABILITIES.CREATE_COMPANIES);
  const canEdit = can(CAPABILITIES.EDIT_COMPANIES);
  const canArchive = can(CAPABILITIES.ARCHIVE_COMPANIES);

  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState("active");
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

  const [modalState, setModalState] = useState({ open: false, mode: "create", company: null });
  const [confirmArchiveTarget, setConfirmArchiveTarget] = useState(null);
  const [confirmRestoreTarget, setConfirmRestoreTarget] = useState(null);
  const [archivingId, setArchivingId] = useState(null);
  const [restoringId, setRestoringId] = useState(null);

  const isArchivedView = viewMode === "archived";

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listCompanies({
        page,
        limit: 20,
        archived: isArchivedView,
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
    isArchivedView,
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

  const handleFilterChange = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearch("");
    setIndustry("");
    setLocation("");
    setCompanySize("");
    setStatus("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
  };

  const handleConfirmArchive = async () => {
    const company = confirmArchiveTarget;
    if (!company || archivingId) return;

    setArchivingId(company._id);
    setBanner("");
    setError("");
    try {
      await archiveCompany(company._id);
      setConfirmArchiveTarget(null);
      setBanner(`Archived "${company.name}".`);
      await fetchCompanies();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setArchivingId(null);
    }
  };

  const handleConfirmRestore = async () => {
    const company = confirmRestoreTarget;
    if (!company || restoringId) return;

    setRestoringId(company._id);
    setBanner("");
    setError("");
    try {
      await restoreCompany(company._id);
      setConfirmRestoreTarget(null);
      setBanner(`Restored "${company.name}" to Active companies.`);
      await fetchCompanies();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRestoringId(null);
    }
  };

  const handleModalSaved = async () => {
    const savedMode = modalState.mode;
    setModalState({ open: false, mode: "create", company: null });
    setBanner(savedMode === "edit" ? "Company updated." : "Company created.");
    await fetchCompanies();
  };

  return (
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <h2 className="mp-page-title">Companies</h2>
          <p className="mp-page-subtitle">
            Manage target jewellery ERP prospect accounts, ownership, and buying intent.
          </p>
        </div>

        <div className="mp-action-group">
          <div className="mp-theme-group" role="group" aria-label="Company view mode">
            <button
              type="button"
              className={`mp-theme-btn${!isArchivedView ? " mp-theme-btn-active" : ""}`}
              aria-pressed={!isArchivedView}
              onClick={() => {
                setViewMode("active");
                setPage(1);
              }}
            >
              Active
            </button>
            <button
              type="button"
              className={`mp-theme-btn${isArchivedView ? " mp-theme-btn-active" : ""}`}
              aria-pressed={isArchivedView}
              onClick={() => {
                setViewMode("archived");
                setPage(1);
              }}
            >
              Archived
            </button>
          </div>

          {canCreate && !isArchivedView && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => setModalState({ open: true, mode: "create", company: null })}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Company</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <section className="mp-card" aria-label="Company filters and sorting">
        <div className="mp-filter-grid">
          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-search">
              Search
            </label>
            <input
              id="companies-search"
              className="mp-input"
              type="search"
              placeholder="Name, industry, website, city..."
              value={search}
              onChange={handleFilterChange(setSearch)}
            />
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-industry">
              Industry
            </label>
            <input
              id="companies-industry"
              className="mp-input"
              type="text"
              placeholder="e.g. Jewellery"
              value={industry}
              onChange={handleFilterChange(setIndustry)}
            />
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-location">
              Location
            </label>
            <input
              id="companies-location"
              className="mp-input"
              type="text"
              placeholder="City, state, or country"
              value={location}
              onChange={handleFilterChange(setLocation)}
            />
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-size">
              Company Size
            </label>
            <select
              id="companies-size"
              className="mp-select"
              value={companySize}
              onChange={handleFilterChange(setCompanySize)}
            >
              <option value="">All sizes</option>
              {COMPANY_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-status">
              Account Status
            </label>
            <select
              id="companies-status"
              className="mp-select"
              value={status}
              onChange={handleFilterChange(setStatus)}
            >
              <option value="">All statuses</option>
              {COMPANY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-sort-by">
              Sort By
            </label>
            <select
              id="companies-sort-by"
              className="mp-select"
              value={sortBy}
              onChange={handleFilterChange(setSortBy)}
            >
              <option value="createdAt">Created Date</option>
              <option value="intentScore">Intent Score</option>
              <option value="annualRevenue">Estimated Revenue</option>
              <option value="name">Company Name</option>
            </select>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="companies-sort-order">
              Order
            </label>
            <select
              id="companies-sort-order"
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
          <button type="button" className="mp-btn" onClick={handleClearFilters}>
            <Search size={14} aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={fetchCompanies} />}

      {loading ? (
        <LoadingState message="Loading companies..." />
      ) : companies.length === 0 ? (
        <div className="mp-card mp-empty-state">
          <Building2 size={24} aria-hidden="true" />
          <h3>{isArchivedView ? "No archived companies found" : "No companies found"}</h3>
          <p className="mp-text-muted">
            {isArchivedView
              ? "No archived companies match your current permissions or filter criteria."
              : "No active companies match your current permissions or filter criteria."}
          </p>
        </div>
      ) : (
        <div className="mp-card">
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Industry &amp; Location</th>
                  <th>Size</th>
                  <th>Status</th>
                  <th>Buying Intent</th>
                  <th>Assigned Rep</th>
                  <th className="mp-col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((company) => (
                  <tr key={company._id}>
                    <td className="mp-cell-company">
                      <Link
                        to={
                          isArchivedView
                            ? `/companies/${company._id}?includeArchived=true`
                            : `/companies/${company._id}`
                        }
                        className="mp-link mp-cell-truncate"
                        style={{ display: "block" }}
                        title={company.name}
                      >
                        <strong>{company.name}</strong>
                      </Link>
                      {company.website && (
                        <div
                          className="mp-text-muted mp-text-sm mp-cell-truncate"
                          title={company.website}
                        >
                          {company.website}
                        </div>
                      )}
                    </td>
                    <td className="mp-cell-meta">
                      <div className="mp-cell-truncate" title={company.industry || ""}>
                        {company.industry || "—"}
                      </div>
                      <div
                        className="mp-text-muted mp-text-sm mp-cell-truncate"
                        title={formatLocation(company.location)}
                      >
                        {formatLocation(company.location)}
                      </div>
                    </td>
                    <td className="mp-cell-nowrap">{company.companySize || "—"}</td>
                    <td className="mp-cell-nowrap">
                      <div className="mp-action-group">
                        <span className="mp-badge">{company.status}</span>
                        {company.archivedAt && (
                          <span className="mp-badge mp-badge-warning">Archived</span>
                        )}
                      </div>
                    </td>
                    <td className="mp-cell-nowrap">
                      <IntentBadge
                        score={company.intentScore}
                        classification={company.intentClassification}
                      />
                    </td>
                    <td className="mp-cell-nowrap">{formatRep(company.assignedTo)}</td>
                    <td className="mp-col-actions">
                      <div className="mp-row-actions">
                        <Link
                          to={
                            isArchivedView
                              ? `/companies/${company._id}?includeArchived=true`
                              : `/companies/${company._id}`
                          }
                          className="mp-btn mp-btn-sm"
                          aria-label={`View ${company.name}`}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>View</span>
                        </Link>

                        {canEdit && !isArchivedView && (
                          <button
                            type="button"
                            className="mp-btn mp-btn-sm"
                            onClick={() => setModalState({ open: true, mode: "edit", company })}
                            aria-label={`Edit ${company.name}`}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        )}

                        {canArchive && !isArchivedView && (
                          <button
                            type="button"
                            className="mp-btn mp-btn-sm mp-btn-danger-subtle"
                            disabled={archivingId === company._id}
                            onClick={() => setConfirmArchiveTarget(company)}
                            aria-label={`Archive ${company.name}`}
                          >
                            <Archive size={14} aria-hidden="true" />
                            <span>{archivingId === company._id ? "Archiving..." : "Archive"}</span>
                          </button>
                        )}

                        {canArchive && isArchivedView && (
                          <button
                            type="button"
                            className="mp-btn mp-btn-sm"
                            disabled={restoringId === company._id}
                            onClick={() => setConfirmRestoreTarget(company)}
                            aria-label={`Unarchive ${company.name}`}
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                            <span>
                              {restoringId === company._id ? "Restoring..." : "Unarchive"}
                            </span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mp-table-footer">
            <span className="mp-text-muted">
              Page {meta.page} of {meta.totalPages} · {meta.total} total
            </span>
            <div className="mp-pagination">
              <button
                type="button"
                className="mp-btn"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="mp-btn"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <CompanyFormModal
        isOpen={modalState.open}
        mode={modalState.mode}
        company={modalState.company}
        onClose={() => setModalState({ open: false, mode: "create", company: null })}
        onSaved={handleModalSaved}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmArchiveTarget)}
        title="Archive Company"
        message={
          confirmArchiveTarget
            ? `Archive "${confirmArchiveTarget.name}"? It will be moved to Archived companies and hidden from active listings.`
            : ""
        }
        confirmLabel="Confirm Archive"
        confirming={Boolean(archivingId)}
        danger
        onConfirm={handleConfirmArchive}
        onCancel={() => setConfirmArchiveTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmRestoreTarget)}
        title="Unarchive Company"
        message={
          confirmRestoreTarget
            ? `Restore "${confirmRestoreTarget.name}"? It will return to Active companies and reappear in active listings.`
            : ""
        }
        confirmLabel="Confirm Unarchive"
        confirming={Boolean(restoringId)}
        onConfirm={handleConfirmRestore}
        onCancel={() => setConfirmRestoreTarget(null)}
      />
    </div>
  );
}
