import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Building2,
  Calendar,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Users
} from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import { listCompanies } from "../companies/companies.service.js";
import { ContactBulkCompanyModal } from "./ContactBulkCompanyModal.jsx";
import { ContactBulkToolbar } from "./ContactBulkToolbar.jsx";
import { ContactFormModal } from "./ContactFormModal.jsx";
import { archiveContact, listContacts, restoreContact, updateContact } from "./contacts.service.js";
import { downloadContactsCsv } from "./exportContactsCsv.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getContactInitials(contact) {
  const first = (contact?.firstName || "").trim().charAt(0);
  const last = (contact?.lastName || "").trim().charAt(0);
  return `${first}${last}`.toUpperCase() || "C";
}

function formatContactDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB");
}

export function ContactsPage() {
  const { can } = usePermissions();
  const canManage = can(CAPABILITIES.MANAGE_CONTACTS);
  const canArchive = can(CAPABILITIES.ARCHIVE_RECORDS);

  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [viewMode, setViewMode] = useState("active");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 300);
  const [companyId, setCompanyId] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkCompanyOpen, setBulkCompanyOpen] = useState(false);
  const [bulkArchiveOpen, setBulkArchiveOpen] = useState(false);
  const [bulkRestoreOpen, setBulkRestoreOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const isArchivedView = viewMode === "archived";

  useEffect(() => {
    let active = true;
    listCompanies({ limit: 100, archived: "false", sortBy: "name", sortOrder: "asc" })
      .then(({ companies: rows }) => {
        if (active) setCompanies(rows);
      })
      .catch(() => {
        if (active) setCompanies([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchContacts = useCallback(
    async ({ preserveSelectionIds = null } = {}) => {
      setLoading(true);
      if (!preserveSelectionIds) {
        setError("");
      }
      try {
        const result = await listContacts({
          page,
          limit: 20,
          archived: isArchivedView ? "true" : "false",
          search: debouncedSearch.trim(),
          companyId,
          sortBy,
          sortOrder
        });
        const nextContacts = result.contacts || [];
        setContacts(nextContacts);
        setMeta(result.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
        if (preserveSelectionIds) {
          const visibleIds = new Set(nextContacts.map((c) => c._id));
          setSelectedIds(new Set([...preserveSelectionIds].filter((id) => visibleIds.has(id))));
        } else {
          setSelectedIds(new Set());
        }
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
      }
    },
    [page, isArchivedView, debouncedSearch, companyId, sortBy, sortOrder]
  );

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const selectedContacts = useMemo(
    () => contacts.filter((contact) => selectedIds.has(contact._id)),
    [contacts, selectedIds]
  );

  const allSelected =
    contacts.length > 0 && contacts.every((contact) => selectedIds.has(contact._id));
  const someSelected =
    contacts.length > 0 && contacts.some((contact) => selectedIds.has(contact._id));

  const kpiStats = useMemo(() => {
    const now = Date.now();
    const activeCount = contacts.filter((c) => !c.archivedAt).length;
    const linkedCount = contacts.filter((c) => Boolean(c.companyId)).length;
    const recentCount = contacts.filter((c) => {
      if (!c.createdAt) return false;
      const ts = new Date(c.createdAt).getTime();
      return !Number.isNaN(ts) && now - ts <= SEVEN_DAYS_MS;
    }).length;

    return {
      total: meta.total ?? contacts.length,
      active: activeCount,
      linked: linkedCount,
      recent: recentCount
    };
  }, [contacts, meta.total]);

  const handleResetFilters = () => {
    setSearchInput("");
    setCompanyId("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleToggleSelect = (contactId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(contactId)) {
        next.delete(contactId);
      } else {
        next.add(contactId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    setSelectedIds((prev) => {
      const allVisibleSelected =
        contacts.length > 0 && contacts.every((contact) => prev.has(contact._id));
      if (allVisibleSelected) {
        return new Set();
      }
      return new Set(contacts.map((contact) => contact._id));
    });
  };

  const executeBulkOperation = async (targets, operation, pastTenseLabel) => {
    if (bulkBusy || targets.length === 0) return;

    setBulkBusy(true);
    setBanner("");
    setError("");
    try {
      const settled = await Promise.allSettled(targets.map((contact) => operation(contact)));
      const succeeded = settled.filter((r) => r.status === "fulfilled").length;
      const failedItems = [];
      settled.forEach((result, idx) => {
        if (result.status === "rejected") {
          failedItems.push({ contact: targets[idx], reason: result.reason });
        }
      });

      if (failedItems.length === 0) {
        setBanner(`${pastTenseLabel} ${succeeded} ${succeeded === 1 ? "contact" : "contacts"}.`);
        setSelectedIds(new Set());
        await fetchContacts();
      } else if (succeeded > 0) {
        const failedIds = new Set(failedItems.map((item) => item.contact._id));
        const firstReason = normalizeApiError(failedItems[0].reason).message;
        setError(
          `Partially completed: ${succeeded} succeeded, ${failedItems.length} failed. ${firstReason}`
        );
        await fetchContacts({ preserveSelectionIds: failedIds });
      } else {
        const firstReason = normalizeApiError(failedItems[0].reason).message;
        setError(`Bulk action failed: ${firstReason}`);
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkArchiveConfirm = async () => {
    await executeBulkOperation(
      selectedContacts,
      (contact) => archiveContact(contact._id),
      "Archived"
    );
    setBulkArchiveOpen(false);
  };

  const handleBulkRestoreConfirm = async () => {
    await executeBulkOperation(
      selectedContacts,
      (contact) => restoreContact(contact._id),
      "Restored"
    );
    setBulkRestoreOpen(false);
  };

  const handleBulkChangeCompanyConfirm = async (targetCompanyId) => {
    await executeBulkOperation(
      selectedContacts,
      (contact) => updateContact(contact._id, { companyId: targetCompanyId }),
      "Updated company for"
    );
    setBulkCompanyOpen(false);
  };

  const handleExportSelectedCsv = () => {
    if (selectedContacts.length === 0) return;
    downloadContactsCsv(selectedContacts);
    setError("");
    setBanner(
      `Exported ${selectedContacts.length} ${selectedContacts.length === 1 ? "contact" : "contacts"} to CSV.`
    );
  };

  const handleCopyEmails = async () => {
    if (selectedContacts.length === 0) return;
    setError("");
    setBanner("");

    const seenEmails = new Set();
    const validEmails = [];
    let skippedCount = 0;

    for (const contact of selectedContacts) {
      const raw = (contact.email || "").trim();
      if (!raw || !EMAIL_REGEX.test(raw)) {
        skippedCount += 1;
        continue;
      }
      const normalized = raw.toLowerCase();
      if (!seenEmails.has(normalized)) {
        seenEmails.add(normalized);
        validEmails.push(raw);
      }
    }

    if (validEmails.length === 0) {
      setError("No valid email addresses found in the selected contacts.");
      return;
    }

    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(validEmails.join("\n"));
      const skippedNote = skippedCount > 0 ? ` (${skippedCount} skipped without valid email)` : "";
      setBanner(
        `Copied ${validEmails.length} email ${validEmails.length === 1 ? "address" : "addresses"}${skippedNote}.`
      );
    } catch {
      setError("Unable to copy email addresses to clipboard. Please check browser permissions.");
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget || archiving) return;
    setArchiving(true);
    setError("");
    try {
      await archiveContact(archiveTarget._id);
      setBanner(`Archived "${archiveTarget.firstName} ${archiveTarget.lastName}".`);
      setArchiveTarget(null);
      fetchContacts();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setArchiving(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget || restoring) return;
    setRestoring(true);
    setError("");
    try {
      await restoreContact(restoreTarget._id);
      setBanner(`Restored "${restoreTarget.firstName} ${restoreTarget.lastName}".`);
      setRestoreTarget(null);
      fetchContacts();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="mp-co-page">
      <div className="mp-co-header">
        <div>
          <h2 className="mp-co-title">Contacts</h2>
          <p className="mp-co-subtitle">
            Manage key stakeholders, decision-makers and their relationships with target companies.
          </p>
        </div>

        <div className="mp-action-group">
          {canArchive && (
            <div className="mp-co-segmented" role="group" aria-label="Contact status view">
              <button
                type="button"
                className={`mp-co-segmented-btn${!isArchivedView ? " mp-co-segmented-btn-active" : ""}`}
                aria-pressed={!isArchivedView}
                onClick={() => {
                  setViewMode("active");
                  setPage(1);
                  setSelectedIds(new Set());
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
                  setSelectedIds(new Set());
                }}
              >
                Archived
              </button>
            </div>
          )}

          {canManage && !isArchivedView && (
            <button
              type="button"
              className="mp-co-add-btn"
              onClick={() => {
                setEditingContact(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              <span>Add Contact</span>
            </button>
          )}
        </div>
      </div>

      <section className="mp-co-kpi-grid" aria-label="Contact overview metrics">
        <article className="mp-co-kpi-card">
          <div className="mp-co-kpi-icon" aria-hidden="true">
            <Users size={20} strokeWidth={1.75} />
          </div>
          <div className="mp-co-kpi-meta">
            <p className="mp-co-kpi-value">{Number(kpiStats.total).toLocaleString("en-IN")}</p>
            <p className="mp-co-kpi-label">Total Contacts</p>
          </div>
        </article>

        <article className="mp-co-kpi-card">
          <div className="mp-co-kpi-icon" aria-hidden="true">
            <CheckCircle2 size={20} strokeWidth={1.75} />
          </div>
          <div className="mp-co-kpi-meta">
            <p className="mp-co-kpi-value">{Number(kpiStats.active).toLocaleString("en-IN")}</p>
            <p className="mp-co-kpi-label">Active Contacts</p>
          </div>
        </article>

        <article className="mp-co-kpi-card">
          <div className="mp-co-kpi-icon" aria-hidden="true">
            <Building2 size={20} strokeWidth={1.75} />
          </div>
          <div className="mp-co-kpi-meta">
            <p className="mp-co-kpi-value">{Number(kpiStats.linked).toLocaleString("en-IN")}</p>
            <p className="mp-co-kpi-label">Linked to Companies</p>
          </div>
        </article>

        <article className="mp-co-kpi-card">
          <div className="mp-co-kpi-icon" aria-hidden="true">
            <Calendar size={20} strokeWidth={1.75} />
          </div>
          <div className="mp-co-kpi-meta">
            <p className="mp-co-kpi-value">{Number(kpiStats.recent).toLocaleString("en-IN")}</p>
            <p className="mp-co-kpi-label">Recently Added</p>
            <p className="mp-ct-kpi-sublabel">(Last 7 days)</p>
          </div>
        </article>
      </section>

      {banner && (
        <div className="mp-co-banner" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <section className="mp-co-filter-panel" aria-label="Contact filters">
        <div className="mp-ct-filter-row">
          <div className="mp-co-field mp-ct-field-search">
            <label className="mp-sr-only" htmlFor="contacts-search">
              Search
            </label>
            <div className="mp-co-input-icon-wrap">
              <Search
                size={16}
                strokeWidth={1.75}
                className="mp-co-input-icon"
                aria-hidden="true"
              />
              <input
                id="contacts-search"
                className="mp-co-input mp-co-input-with-icon"
                type="search"
                placeholder="Search by name, email, phone or designation..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="mp-co-field">
            <label className="mp-co-label" htmlFor="contacts-company-filter">
              Company
            </label>
            <select
              id="contacts-company-filter"
              className="mp-co-select"
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All accessible companies</option>
              {companies.map((comp) => (
                <option key={comp._id} value={comp._id}>
                  {comp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mp-co-field">
            <label className="mp-co-label" htmlFor="contacts-sort-by">
              Sort By
            </label>
            <select
              id="contacts-sort-by"
              className="mp-co-select"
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

          <div className="mp-co-field">
            <label className="mp-co-label" htmlFor="contacts-sort-order">
              Order
            </label>
            <select
              id="contacts-sort-order"
              className="mp-co-select"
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

          <button type="button" className="mp-co-reset-btn" onClick={handleResetFilters}>
            <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      <ContactBulkToolbar
        selectedCount={selectedContacts.length}
        isArchivedView={isArchivedView}
        canManage={canManage}
        canArchive={canArchive}
        busy={bulkBusy}
        onExportCsv={handleExportSelectedCsv}
        onCopyEmails={handleCopyEmails}
        onChangeCompany={() => setBulkCompanyOpen(true)}
        onArchive={() => setBulkArchiveOpen(true)}
        onRestore={() => setBulkRestoreOpen(true)}
        onClearSelection={() => setSelectedIds(new Set())}
      />

      {!loading && error && <ErrorState message={error} onRetry={() => fetchContacts()} />}

      {loading ? (
        <div className="mp-co-table-card" role="status" aria-live="polite">
          <span className="mp-sr-only">Loading contacts...</span>
          <div className="mp-table-wrap">
            <table className="mp-co-table">
              <thead>
                <tr>
                  <th className="mp-co-col-check" aria-label="Select all" />
                  <th>Contact</th>
                  <th>Designation</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Created</th>
                  {(canManage || canArchive) && (
                    <th className="mp-col-actions mp-co-col-actions">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3].map((idx) => (
                  <tr key={idx}>
                    <td className="mp-co-col-check">
                      <span className="mp-skeleton-box" style={{ width: 16, height: 16 }} />
                    </td>
                    <td>
                      <div className="mp-co-identity">
                        <span
                          className="mp-skeleton-box"
                          style={{ width: 36, height: 36, borderRadius: 999 }}
                        />
                        <span className="mp-skeleton-box" style={{ width: 130, height: 14 }} />
                      </div>
                    </td>
                    <td>
                      <span className="mp-skeleton-box" style={{ width: 64, height: 22 }} />
                    </td>
                    <td>
                      <span className="mp-skeleton-box" style={{ width: 110, height: 14 }} />
                    </td>
                    <td>
                      <span className="mp-skeleton-box" style={{ width: 150, height: 14 }} />
                    </td>
                    <td>
                      <span className="mp-skeleton-box" style={{ width: 96, height: 14 }} />
                    </td>
                    <td>
                      <span className="mp-skeleton-box" style={{ width: 84, height: 14 }} />
                    </td>
                    {(canManage || canArchive) && (
                      <td className="mp-col-actions mp-co-col-actions">
                        <span className="mp-skeleton-box" style={{ width: 76, height: 34 }} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : contacts.length === 0 && !error ? (
        <div className="mp-co-table-card mp-co-empty-card">
          <div className="mp-co-empty-icon" aria-hidden="true">
            <Users size={24} strokeWidth={1.75} />
          </div>
          <h3 className="mp-co-empty-title">
            {isArchivedView ? "No archived contacts found" : "No contacts found"}
          </h3>
          <p className="mp-text-muted">
            {isArchivedView
              ? "No archived contacts match your current filters."
              : "No contacts match the current filters."}
          </p>
          <div className="mp-action-group">
            <button type="button" className="mp-co-reset-btn" onClick={handleResetFilters}>
              <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
            {canManage && !isArchivedView && (
              <button
                type="button"
                className="mp-co-add-btn"
                onClick={() => {
                  setEditingContact(null);
                  setModalOpen(true);
                }}
              >
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
                <span>Add First Contact</span>
              </button>
            )}
          </div>
        </div>
      ) : contacts.length > 0 ? (
        <section className="mp-co-table-card" aria-label="Contacts list">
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
                      onChange={handleToggleSelectAll}
                      aria-label="Select all visible contacts"
                    />
                  </th>
                  <th>Contact</th>
                  <th>Designation</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Created</th>
                  {(canManage || canArchive) && (
                    <th className="mp-col-actions mp-co-col-actions">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {contacts.map((contact) => {
                  const fullName = `${contact.firstName} ${contact.lastName}`.trim();
                  const isSelected = selectedIds.has(contact._id);
                  return (
                    <tr key={contact._id} className={isSelected ? "mp-co-row-selected" : undefined}>
                      <td className="mp-co-col-check">
                        <input
                          type="checkbox"
                          className="mp-co-checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(contact._id)}
                          aria-label={`Select ${fullName}`}
                        />
                      </td>
                      <td className="mp-cell-company">
                        <div className="mp-co-identity">
                          <div className="mp-ct-avatar" aria-hidden="true">
                            {getContactInitials(contact)}
                          </div>
                          <div className="mp-co-identity-text">
                            <span className="mp-ct-name" title={fullName}>
                              {fullName}
                            </span>
                            {contact.email && (
                              <span className="mp-co-website" title={contact.email}>
                                {contact.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="mp-cell-nowrap">
                        {contact.designation ? (
                          <span className="mp-status-pill">{contact.designation}</span>
                        ) : (
                          <span className="mp-co-rep-unassigned">—</span>
                        )}
                      </td>
                      <td className="mp-cell-meta">
                        {contact.companyId?._id ? (
                          <Link
                            className="mp-ct-company-link"
                            to={`/companies/${contact.companyId._id}`}
                            title={contact.companyId.name}
                          >
                            <Building2 size={14} strokeWidth={1.75} aria-hidden="true" />
                            <span className="mp-cell-truncate">{contact.companyId.name}</span>
                          </Link>
                        ) : (
                          <span className="mp-co-rep-unassigned">—</span>
                        )}
                      </td>
                      <td className="mp-cell-meta">
                        <span
                          className="mp-cell-truncate"
                          style={{ display: "block" }}
                          title={contact.email}
                        >
                          {contact.email || "—"}
                        </span>
                      </td>
                      <td className="mp-cell-nowrap">{contact.phone || "—"}</td>
                      <td className="mp-cell-nowrap">{formatContactDate(contact.createdAt)}</td>
                      {(canManage || canArchive) && (
                        <td className="mp-col-actions mp-co-col-actions">
                          <div className="mp-row-actions mp-co-row-actions">
                            {canManage && !isArchivedView && (
                              <button
                                type="button"
                                className="mp-co-icon-btn"
                                onClick={() => {
                                  setEditingContact(contact);
                                  setModalOpen(true);
                                }}
                                aria-label={`Edit ${fullName}`}
                                title="Edit contact"
                              >
                                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            )}
                            {canArchive && !isArchivedView && (
                              <button
                                type="button"
                                className="mp-co-icon-btn mp-co-icon-btn-danger"
                                onClick={() => setArchiveTarget(contact)}
                                aria-label={`Archive ${fullName}`}
                                title="Archive contact"
                              >
                                <Archive size={16} strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            )}
                            {canArchive && isArchivedView && (
                              <button
                                type="button"
                                className="mp-co-icon-btn"
                                onClick={() => setRestoreTarget(contact)}
                                aria-label={`Unarchive ${fullName}`}
                                title="Unarchive contact"
                              >
                                <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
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
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="mp-co-page-btn"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      ) : null}

      <ContactFormModal
        isOpen={modalOpen}
        mode={editingContact ? "edit" : "create"}
        contact={editingContact}
        onClose={() => {
          setModalOpen(false);
          setEditingContact(null);
        }}
        onSaved={() => {
          setBanner(editingContact ? "Contact updated." : "Contact created.");
          setModalOpen(false);
          setEditingContact(null);
          fetchContacts();
        }}
      />

      <ContactBulkCompanyModal
        isOpen={bulkCompanyOpen}
        selectedCount={selectedContacts.length}
        companies={companies}
        busy={bulkBusy}
        onConfirm={handleBulkChangeCompanyConfirm}
        onClose={() => !bulkBusy && setBulkCompanyOpen(false)}
      />

      <ConfirmDialog
        isOpen={bulkArchiveOpen}
        title={`Archive ${selectedContacts.length} selected ${selectedContacts.length === 1 ? "contact" : "contacts"}?`}
        message="Archived contacts will be hidden from the active contacts list while preserving their company relationships. You can restore them later from Archived."
        cancelLabel="Cancel"
        confirmLabel="Archive Contacts"
        confirmingLabel="Archiving..."
        confirmIcon={Archive}
        confirming={bulkBusy}
        danger
        onConfirm={handleBulkArchiveConfirm}
        onCancel={() => !bulkBusy && setBulkArchiveOpen(false)}
      />

      <ConfirmDialog
        isOpen={bulkRestoreOpen}
        title={`Restore ${selectedContacts.length} selected ${selectedContacts.length === 1 ? "contact" : "contacts"}?`}
        message="Restored contacts will return to the Active contacts list with their existing company relationships intact."
        cancelLabel="Cancel"
        confirmLabel="Restore Contacts"
        confirmingLabel="Restoring..."
        confirmIcon={RotateCcw}
        confirming={bulkBusy}
        onConfirm={handleBulkRestoreConfirm}
        onCancel={() => !bulkBusy && setBulkRestoreOpen(false)}
      />

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        title="Archive Contact"
        message={
          archiveTarget
            ? `Archive "${archiveTarget.firstName} ${archiveTarget.lastName}"? They will be hidden from active contacts and can be restored from Archived.`
            : ""
        }
        confirmLabel="Archive"
        confirming={archiving}
        danger
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(restoreTarget)}
        title="Restore Contact"
        message={
          restoreTarget
            ? `Restore "${restoreTarget.firstName} ${restoreTarget.lastName}" back to Active contacts?`
            : ""
        }
        confirmLabel="Restore"
        confirming={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
