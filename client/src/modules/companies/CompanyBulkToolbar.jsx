import { Archive, Download, RefreshCw, UserPlus, X } from "lucide-react";

export function CompanyBulkToolbar({
  selectedCount,
  isArchivedView,
  canAssign,
  canEdit,
  canArchive,
  busy = false,
  onAssign,
  onChangeStatus,
  onExportCsv,
  onArchive,
  onClearSelection
}) {
  if (selectedCount <= 0) return null;

  return (
    <div className="mp-co-bulk-bar" role="region" aria-label="Bulk actions">
      <div className="mp-co-bulk-info">
        <span className="mp-co-bulk-count">
          {selectedCount} {selectedCount === 1 ? "company" : "companies"} selected on this page
        </span>
      </div>

      <div className="mp-co-bulk-actions">
        {canAssign && !isArchivedView && (
          <button type="button" className="mp-co-bulk-btn" disabled={busy} onClick={onAssign}>
            <UserPlus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Assign Sales Rep</span>
          </button>
        )}

        {canEdit && !isArchivedView && (
          <button type="button" className="mp-co-bulk-btn" disabled={busy} onClick={onChangeStatus}>
            <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Change Account Status</span>
          </button>
        )}

        <button type="button" className="mp-co-bulk-btn" disabled={busy} onClick={onExportCsv}>
          <Download size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Export CSV</span>
        </button>

        {canArchive && !isArchivedView && (
          <button
            type="button"
            className="mp-co-bulk-btn mp-co-bulk-btn-danger"
            disabled={busy}
            onClick={onArchive}
          >
            <Archive size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Archive Selected</span>
          </button>
        )}

        <button
          type="button"
          className="mp-co-bulk-btn mp-co-bulk-btn-ghost"
          disabled={busy}
          onClick={onClearSelection}
        >
          <X size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Clear Selection</span>
        </button>
      </div>
    </div>
  );
}
