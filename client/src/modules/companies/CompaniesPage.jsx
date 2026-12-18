import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Plus } from "lucide-react";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import {
  archiveCompany,
  assignCompany,
  listCompanies,
  restoreCompany,
  updateCompany
} from "./companies.service.js";
import { CompanyBulkAssignModal, CompanyBulkStatusModal } from "./CompanyBulkModals.jsx";
import { CompanyBulkToolbar } from "./CompanyBulkToolbar.jsx";
import { CompanyFilters } from "./CompanyFilters.jsx";
import { CompanyFormModal } from "./CompanyFormModal.jsx";
import { CompanyOverviewCards } from "./CompanyOverviewCards.jsx";
import { CompanyTable } from "./CompanyTable.jsx";
import { downloadCompaniesCsv } from "./exportCompaniesCsv.js";

export function CompaniesPage() {
  const { can } = usePermissions();
  const canCreate = can(CAPABILITIES.CREATE_COMPANIES);
  const canEdit = can(CAPABILITIES.EDIT_COMPANIES);
  const canAssign = can(CAPABILITIES.ASSIGN_COMPANIES);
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

  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkStatusOpen, setBulkStatusOpen] = useState(false);
  const [bulkArchiveOpen, setBulkArchiveOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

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
      setCompanies(result.companies || []);
      setMeta(result.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
      setSelectedIds(new Set());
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

  const selectedCompanies = useMemo(
    () => companies.filter((company) => selectedIds.has(company._id)),
    [companies, selectedIds]
  );

  const filterSetters = {
    search: setSearch,
    industry: setIndustry,
    location: setLocation,
    companySize: setCompanySize,
    status: setStatus,
    sortBy: setSortBy,
    sortOrder: setSortOrder
  };

  const handleFilterChange = (field) => (event) => {
    filterSetters[field]?.(event.target.value);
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

  const handleToggleSelect = (companyId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(companyId)) {
        next.delete(companyId);
      } else {
        next.add(companyId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const allSelected =
        companies.length > 0 && companies.every((company) => prev.has(company._id));
      if (allSelected) {
        return new Set();
      }
      return new Set(companies.map((company) => company._id));
    });
  };

  const executeBulkOperation = async (targets, operation, pastTenseLabel) => {
    if (bulkBusy || targets.length === 0) return;

    setBulkBusy(true);
    setBanner("");
    setError("");
    try {
      const results = await Promise.allSettled(targets.map((company) => operation(company)));
      const succeeded = results.filter((r) => r.status === "fulfilled").length;
      const failures = results.filter((r) => r.status === "rejected");

      if (failures.length === 0) {
        setSelectedIds(new Set());
        await fetchCompanies();
        setBanner(`${pastTenseLabel} ${succeeded} ${succeeded === 1 ? "company" : "companies"}.`);
      } else if (succeeded > 0) {
        const firstReason = normalizeApiError(failures[0].reason).message;
        setSelectedIds(new Set());
        await fetchCompanies();
        setError(
          `Partially completed: ${succeeded} succeeded, ${failures.length} failed. ${firstReason}`
        );
      } else {
        const firstReason = normalizeApiError(failures[0].reason).message;
        setError(`Bulk action failed: ${firstReason}`);
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkAssignConfirm = async (repId) => {
    await executeBulkOperation(
      selectedCompanies,
      (company) => assignCompany(company._id, repId),
      "Assigned"
    );
    setBulkAssignOpen(false);
  };

  const handleBulkStatusConfirm = async (nextStatus) => {
    await executeBulkOperation(
      selectedCompanies,
      (company) => updateCompany(company._id, { status: nextStatus }),
      "Updated status for"
    );
    setBulkStatusOpen(false);
  };

  const handleBulkArchiveConfirm = async () => {
    await executeBulkOperation(
      selectedCompanies,
      (company) => archiveCompany(company._id),
      "Archived"
    );
    setBulkArchiveOpen(false);
  };

  const handleExportSelectedCsv = () => {
    if (selectedCompanies.length === 0) return;
    downloadCompaniesCsv(selectedCompanies);
    setBanner(
      `Exported ${selectedCompanies.length} ${selectedCompanies.length === 1 ? "company" : "companies"} to CSV.`
    );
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
    <div className="mp-co-page">
      <div className="mp-co-header">
        <div>
          <h2 className="mp-co-title">Companies</h2>
          <p className="mp-co-subtitle">
            Manage target jewellery ERP prospect accounts, ownership, and buying intent.
          </p>
        </div>

        <div className="mp-action-group">
          <div className="mp-co-segmented" role="group" aria-label="Company view mode">
            <button
              type="button"
              className={`mp-co-segmented-btn${!isArchivedView ? " mp-co-segmented-btn-active" : ""}`}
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
              className={`mp-co-segmented-btn${isArchivedView ? " mp-co-segmented-btn-active" : ""}`}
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
              className="mp-co-add-btn"
              onClick={() => setModalState({ open: true, mode: "create", company: null })}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              <span>Add Company</span>
            </button>
          )}
        </div>
      </div>

      <CompanyOverviewCards companies={companies} totalCount={meta.total ?? companies.length} />

      {banner && (
        <div className="mp-co-banner" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <CompanyFilters
        search={search}
        industry={industry}
        location={location}
        companySize={companySize}
        status={status}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onFilterChange={handleFilterChange}
        onResetFilters={handleClearFilters}
      />

      <CompanyBulkToolbar
        selectedCount={selectedCompanies.length}
        isArchivedView={isArchivedView}
        canAssign={canAssign}
        canEdit={canEdit}
        canArchive={canArchive}
        busy={bulkBusy}
        onAssign={() => setBulkAssignOpen(true)}
        onChangeStatus={() => setBulkStatusOpen(true)}
        onExportCsv={handleExportSelectedCsv}
        onArchive={() => setBulkArchiveOpen(true)}
        onClearSelection={() => setSelectedIds(new Set())}
      />

      {error && <ErrorState message={error} onRetry={fetchCompanies} />}

      <CompanyTable
        companies={companies}
        meta={meta}
        loading={loading}
        isArchivedView={isArchivedView}
        canEdit={canEdit}
        canArchive={canArchive}
        archivingId={archivingId}
        restoringId={restoringId}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onToggleSelectAll={handleToggleSelectAll}
        onEdit={(company) => setModalState({ open: true, mode: "edit", company })}
        onArchive={(company) => setConfirmArchiveTarget(company)}
        onRestore={(company) => setConfirmRestoreTarget(company)}
        onPageChange={setPage}
        onResetFilters={handleClearFilters}
      />

      <CompanyFormModal
        isOpen={modalState.open}
        mode={modalState.mode}
        company={modalState.company}
        onClose={() => setModalState({ open: false, mode: "create", company: null })}
        onSaved={handleModalSaved}
      />

      <CompanyBulkAssignModal
        isOpen={bulkAssignOpen}
        selectedCount={selectedCompanies.length}
        busy={bulkBusy}
        onConfirm={handleBulkAssignConfirm}
        onClose={() => !bulkBusy && setBulkAssignOpen(false)}
      />

      <CompanyBulkStatusModal
        isOpen={bulkStatusOpen}
        selectedCount={selectedCompanies.length}
        busy={bulkBusy}
        onConfirm={handleBulkStatusConfirm}
        onClose={() => !bulkBusy && setBulkStatusOpen(false)}
      />

      <ConfirmDialog
        isOpen={bulkArchiveOpen}
        title={`Archive ${selectedCompanies.length} selected ${selectedCompanies.length === 1 ? "company" : "companies"}?`}
        message="Archived companies will no longer appear in the active companies list. You can restore them later from the Archived view."
        cancelLabel="Cancel"
        confirmLabel="Archive Companies"
        confirmingLabel="Archiving..."
        confirmIcon={Archive}
        confirming={bulkBusy}
        danger
        onConfirm={handleBulkArchiveConfirm}
        onCancel={() => !bulkBusy && setBulkArchiveOpen(false)}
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
