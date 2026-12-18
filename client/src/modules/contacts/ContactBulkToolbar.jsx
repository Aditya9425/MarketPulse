import { Archive, Building2, Copy, Download, RotateCcw, X } from "lucide-react";

export function ContactBulkToolbar({
  selectedCount,
  isArchivedView,
  canManage,
  canArchive,
  busy = false,
  onExportCsv,
  onCopyEmails,
  onChangeCompany,
  onArchive,
  onRestore,
  onClearSelection
}) {
  if (selectedCount <= 0) return null;

  return (
    <div className="mp-co-bulk-bar" role="region" aria-label="Bulk actions">
      <div className="mp-co-bulk-info">
        <span className="mp-co-bulk-count">
          {selectedCount} {selectedCount === 1 ? "contact" : "contacts"} selected on this page
        </span>
      </div>

      <div className="mp-co-bulk-actions">
        <button type="button" className="mp-co-bulk-btn" disabled={busy} onClick={onExportCsv}>
          <Download size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Export CSV</span>
        </button>

        <button type="button" className="mp-co-bulk-btn" disabled={busy} onClick={onCopyEmails}>
          <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Copy Email Addresses</span>
        </button>

        {canManage && !isArchivedView && (
          <button
            type="button"
            className="mp-co-bulk-btn"
            disabled={busy}
            onClick={onChangeCompany}
          >
            <Building2 size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Change Company</span>
          </button>
        )}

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

        {canArchive && isArchivedView && (
          <button type="button" className="mp-co-bulk-btn" disabled={busy} onClick={onRestore}>
            <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Restore Selected</span>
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
