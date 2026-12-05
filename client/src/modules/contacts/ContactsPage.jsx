import { useCallback, useEffect, useState } from "react";
import { Archive, Pencil, Plus, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import { listCompanies } from "../companies/companies.service.js";
import { ContactFormModal } from "./ContactFormModal.jsx";
import { archiveContact, listContacts, restoreContact } from "./contacts.service.js";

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

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    setError("");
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
      setContacts(result.contacts);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, isArchivedView, debouncedSearch, companyId, sortBy, sortOrder]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const handleResetFilters = () => {
    setSearchInput("");
    setCompanyId("");
    setSortBy("createdAt");
    setSortOrder("desc");
    setPage(1);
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
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <h2 className="mp-page-title">Contacts</h2>
          <p className="mp-page-subtitle">
            Manage key stakeholders and associate them with target companies.
          </p>
        </div>

        <div className="mp-header-actions">
          {canArchive && (
            <div className="mp-segmented" role="group" aria-label="Contact status view">
              <button
                type="button"
                className={`mp-btn mp-btn-sm${!isArchivedView ? " mp-btn-primary" : ""}`}
                onClick={() => {
                  setViewMode("active");
                  setPage(1);
                }}
              >
                Active
              </button>
              <button
                type="button"
                className={`mp-btn mp-btn-sm${isArchivedView ? " mp-btn-primary" : ""}`}
                onClick={() => {
                  setViewMode("archived");
                  setPage(1);
                }}
              >
                Archived
              </button>
            </div>
          )}

          {canManage && !isArchivedView && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => {
                setEditingContact(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Contact</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      <section className="mp-card" aria-label="Contact filters">
        <div className="mp-filter-grid">
          <div className="mp-field">
            <label className="mp-label" htmlFor="contacts-search">
              Search
            </label>
            <input
              id="contacts-search"
              className="mp-input"
              type="search"
              placeholder="Name, email, phone, designation..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="contacts-company-filter">
              Company
            </label>
            <select
              id="contacts-company-filter"
              className="mp-select"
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

          <div className="mp-field">
            <label className="mp-label" htmlFor="contacts-sort-by">
              Sort By
            </label>
            <select
              id="contacts-sort-by"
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
            <label className="mp-label" htmlFor="contacts-sort-order">
              Order
            </label>
            <select
              id="contacts-sort-order"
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

          <div className="mp-field">
            <button type="button" className="mp-btn" onClick={handleResetFilters}>
              Reset
            </button>
          </div>
        </div>
      </section>

      <section className="mp-card" aria-label="Contacts list">
        {loading && <LoadingState message="Loading contacts..." />}
        {!loading && error && <ErrorState message={error} onRetry={fetchContacts} />}

        {!loading && !error && contacts.length === 0 && (
          <div className="mp-empty-state">
            <p className="mp-text-muted">
              {isArchivedView
                ? "No archived contacts found."
                : "No contacts match the current filters."}
            </p>
            {canManage && !isArchivedView && (
              <button
                type="button"
                className="mp-btn mp-btn-primary"
                onClick={() => {
                  setEditingContact(null);
                  setModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Add First Contact</span>
              </button>
            )}
          </div>
        )}

        {!loading && !error && contacts.length > 0 && (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Designation</th>
                    <th>Company</th>
                    <th>Created</th>
                    {(canManage || canArchive) && <th className="mp-col-actions">Actions</th>}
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
                      <td className="mp-cell-truncate">{contact.email}</td>
                      <td>{contact.phone || "—"}</td>
                      <td>{contact.designation || "—"}</td>
                      <td>
                        {contact.companyId?._id ? (
                          <Link className="mp-link" to={`/companies/${contact.companyId._id}`}>
                            {contact.companyId.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {contact.createdAt ? new Date(contact.createdAt).toLocaleDateString() : "—"}
                      </td>
                      {(canManage || canArchive) && (
                        <td className="mp-col-actions">
                          <div className="mp-row-actions">
                            {canManage && !isArchivedView && (
                              <button
                                type="button"
                                className="mp-btn mp-btn-sm"
                                onClick={() => {
                                  setEditingContact(contact);
                                  setModalOpen(true);
                                }}
                              >
                                <Pencil size={14} aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                            {canArchive && !isArchivedView && (
                              <button
                                type="button"
                                className="mp-btn mp-btn-sm mp-btn-danger-subtle"
                                onClick={() => setArchiveTarget(contact)}
                              >
                                <Archive size={14} aria-hidden="true" />
                                <span>Archive</span>
                              </button>
                            )}
                            {canArchive && isArchivedView && (
                              <button
                                type="button"
                                className="mp-btn mp-btn-sm mp-btn-primary"
                                onClick={() => setRestoreTarget(contact)}
                              >
                                <RotateCcw size={14} aria-hidden="true" />
                                <span>Unarchive</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mp-table-footer">
              <span className="mp-text-muted mp-text-sm">
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="mp-row-actions">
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
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <ContactFormModal
        isOpen={modalOpen}
        mode={editingContact ? "edit" : "create"}
        contact={editingContact}
        onClose={() => {
          setModalOpen(false);
          setEditingContact(null);
        }}
        onSaved={(saved) => {
          setModalOpen(false);
          setEditingContact(null);
          setBanner(
            editingContact
              ? `Updated "${saved.firstName} ${saved.lastName}".`
              : `Created "${saved.firstName} ${saved.lastName}".`
          );
          fetchContacts();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        title="Archive Contact"
        message={
          archiveTarget
            ? `Archive "${archiveTarget.firstName} ${archiveTarget.lastName}"? It will be hidden from active contact listings.`
            : ""
        }
        confirmLabel="Confirm Archive"
        confirming={archiving}
        danger
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(restoreTarget)}
        title="Unarchive Contact"
        message={
          restoreTarget
            ? `Restore "${restoreTarget.firstName} ${restoreTarget.lastName}" back to active contacts?`
            : ""
        }
        confirmLabel="Confirm Unarchive"
        confirming={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
