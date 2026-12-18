import { Archive, Building2, Eye, MapPin, Pencil, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { IntentBadge } from "./IntentBadge.jsx";

function formatLocation(location) {
  if (!location) return "—";
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

function formatRep(assignedTo) {
  if (!assignedTo) return null;
  if (typeof assignedTo === "string") return assignedTo;
  const name = [assignedTo.firstName, assignedTo.lastName].filter(Boolean).join(" ").trim();
  return name || assignedTo.email || "Assigned";
}

function getInitial(name) {
  return (name || "C").trim().charAt(0).toUpperCase();
}

export function CompanyTable({
  companies,
  meta,
  loading,
  isArchivedView,
  canEdit,
  canArchive,
  archivingId,
  restoringId,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onEdit,
  onArchive,
  onRestore,
  onPageChange,
  onResetFilters
}) {
  if (loading) {
    return (
      <div className="mp-co-table-card" role="status" aria-live="polite">
        <span className="mp-sr-only">Loading companies...</span>
        <div className="mp-table-wrap">
          <table className="mp-co-table">
            <thead>
              <tr>
                <th className="mp-co-col-check" aria-label="Select all" />
                <th>Company</th>
                <th>Industry &amp; Location</th>
                <th>Size</th>
                <th>Status</th>
                <th>Buying Intent</th>
                <th>Assigned Rep</th>
                <th className="mp-col-actions mp-co-col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2, 3, 4].map((idx) => (
                <tr key={idx} className="mp-co-skeleton-row">
                  <td className="mp-co-col-check">
                    <span className="mp-skeleton-box" style={{ width: 16, height: 16 }} />
                  </td>
                  <td>
                    <div className="mp-co-identity">
                      <span className="mp-skeleton-box" style={{ width: 36, height: 36 }} />
                      <span className="mp-skeleton-box" style={{ width: 140, height: 14 }} />
                    </div>
                  </td>
                  <td>
                    <span className="mp-skeleton-box" style={{ width: 120, height: 14 }} />
                  </td>
                  <td>
                    <span className="mp-skeleton-box" style={{ width: 52, height: 14 }} />
                  </td>
                  <td>
                    <span className="mp-skeleton-box" style={{ width: 68, height: 22 }} />
                  </td>
                  <td>
                    <span className="mp-skeleton-box" style={{ width: 76, height: 22 }} />
                  </td>
                  <td>
                    <span className="mp-skeleton-box" style={{ width: 96, height: 14 }} />
                  </td>
                  <td className="mp-co-col-actions">
                    <span className="mp-skeleton-box" style={{ width: 108, height: 34 }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (companies.length === 0) {
    return (
      <div className="mp-co-table-card mp-co-empty-card">
        <div className="mp-co-empty-icon" aria-hidden="true">
          <Building2 size={24} strokeWidth={1.75} />
        </div>
        <h3 className="mp-co-empty-title">
          {isArchivedView ? "No archived companies found" : "No companies found"}
        </h3>
        <p className="mp-text-muted">
          {isArchivedView
            ? "No archived companies match your current permissions or filter criteria."
            : "No active companies match your current permissions or filter criteria."}
        </p>
        <button type="button" className="mp-co-reset-btn" onClick={onResetFilters}>
          <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Reset Filters</span>
        </button>
      </div>
    );
  }

  const allSelected =
    companies.length > 0 && companies.every((company) => selectedIds.has(company._id));
  const someSelected =
    companies.length > 0 && companies.some((company) => selectedIds.has(company._id));

  return (
    <div className="mp-co-table-card">
      <div className="mp-table-wrap">
        <table className="mp-co-table">
          <thead>
            <tr>
              <th className="mp-co-col-check">
                <input
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected && !allSelected;
                  }}
                  type="checkbox"
                  className="mp-co-checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all visible companies"
                />
              </th>
              <th>Company</th>
              <th>Industry &amp; Location</th>
              <th>Size</th>
              <th>Status</th>
              <th>Buying Intent</th>
              <th>Assigned Rep</th>
              <th className="mp-col-actions mp-co-col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((company) => {
              const repName = formatRep(company.assignedTo);
              const detailHref = isArchivedView
                ? `/companies/${company._id}?includeArchived=true`
                : `/companies/${company._id}`;
              const isSelected = selectedIds.has(company._id);

              return (
                <tr key={company._id} className={isSelected ? "mp-co-row-selected" : undefined}>
                  <td className="mp-co-col-check">
                    <input
                      type="checkbox"
                      className="mp-co-checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(company._id)}
                      aria-label={`Select ${company.name}`}
                    />
                  </td>
                  <td className="mp-cell-company">
                    <div className="mp-co-identity">
                      <div className="mp-co-avatar" aria-hidden="true">
                        {getInitial(company.name)}
                      </div>
                      <div className="mp-co-identity-text">
                        <Link to={detailHref} className="mp-co-name-link" title={company.name}>
                          {company.name}
                        </Link>
                        {company.website && (
                          <div className="mp-co-website" title={company.website}>
                            {company.website}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="mp-cell-meta">
                    <div className="mp-co-industry" title={company.industry || ""}>
                      {company.industry || "—"}
                    </div>
                    <div className="mp-co-location" title={formatLocation(company.location)}>
                      <MapPin size={12} strokeWidth={1.75} aria-hidden="true" />
                      <span className="mp-cell-truncate">{formatLocation(company.location)}</span>
                    </div>
                  </td>
                  <td className="mp-cell-nowrap mp-co-size">{company.companySize || "—"}</td>
                  <td className="mp-cell-nowrap">
                    <div className="mp-action-group">
                      <span className="mp-status-pill">{company.status}</span>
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
                  <td className="mp-cell-nowrap">
                    {repName ? (
                      <span className="mp-co-rep">{repName}</span>
                    ) : (
                      <span className="mp-co-rep-unassigned">Unassigned</span>
                    )}
                  </td>
                  <td className="mp-col-actions mp-co-col-actions">
                    <div className="mp-row-actions mp-co-row-actions">
                      <Link
                        to={detailHref}
                        className="mp-co-icon-btn"
                        aria-label={`View ${company.name}`}
                        title="View company"
                      >
                        <Eye size={16} strokeWidth={1.75} aria-hidden="true" />
                      </Link>

                      {canEdit && !isArchivedView && (
                        <button
                          type="button"
                          className="mp-co-icon-btn"
                          onClick={() => onEdit(company)}
                          aria-label={`Edit ${company.name}`}
                          title="Edit company"
                        >
                          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}

                      {canArchive && !isArchivedView && (
                        <button
                          type="button"
                          className="mp-co-icon-btn mp-co-icon-btn-danger"
                          disabled={archivingId === company._id}
                          onClick={() => onArchive(company)}
                          aria-label={`Archive ${company.name}`}
                          title="Archive company"
                        >
                          <Archive size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}

                      {canArchive && isArchivedView && (
                        <button
                          type="button"
                          className="mp-co-icon-btn"
                          disabled={restoringId === company._id}
                          onClick={() => onRestore(company)}
                          aria-label={`Unarchive ${company.name}`}
                          title="Unarchive company"
                        >
                          <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mp-co-table-footer">
        <span className="mp-co-pagination-info">
          Page {meta.page} of {meta.totalPages} · {meta.total} total
        </span>
        <div className="mp-pagination">
          <button
            type="button"
            className="mp-co-page-btn"
            disabled={meta.page <= 1}
            onClick={() => onPageChange(Math.max(1, meta.page - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className="mp-co-page-btn"
            disabled={meta.page >= meta.totalPages}
            onClick={() => onPageChange(Math.min(meta.totalPages, meta.page + 1))}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
