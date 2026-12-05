import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES } from "../../utils/roles.js";
import { listCompanies } from "../companies/companies.service.js";
import { listContacts } from "../contacts/contacts.service.js";
import { listAssignableUsers } from "../users/users.service.js";
import { createLead, updateLead } from "./leads.service.js";

function toDateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildInitialState(lead, defaultCompanyId = "") {
  return {
    title: lead?.title || "",
    companyId: lead?.companyId?._id || lead?.companyId || defaultCompanyId || "",
    contactId: lead?.contactId?._id || lead?.contactId || "",
    assignedTo: lead?.assignedTo?._id || lead?.assignedTo || "",
    estimatedValue:
      lead?.estimatedValue !== null && lead?.estimatedValue !== undefined
        ? String(lead.estimatedValue)
        : "0",
    nextFollowUpAt: toDateTimeLocal(lead?.nextFollowUpAt),
    initialNote: ""
  };
}

export function LeadFormModal({
  isOpen,
  mode = "create",
  lead = null,
  defaultCompanyId = "",
  lockCompany = false,
  onClose,
  onSaved
}) {
  const { can } = usePermissions();
  const canAssign = can(CAPABILITIES.ASSIGN_LEADS);

  const [form, setForm] = useState(() => buildInitialState(lead, defaultCompanyId));
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(lead, defaultCompanyId));
      setFieldErrors({});
      setSubmitError("");
    }
  }, [isOpen, lead, defaultCompanyId]);

  useEffect(() => {
    if (!isOpen || mode === "edit" || lockCompany) return;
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
  }, [isOpen, mode, lockCompany]);

  useEffect(() => {
    if (!isOpen || !form.companyId) {
      setContacts([]);
      return;
    }
    let active = true;
    listContacts({
      companyId: form.companyId,
      archived: "false",
      limit: 100,
      sortBy: "firstName",
      sortOrder: "asc"
    })
      .then(({ contacts: rows }) => {
        if (active) setContacts(rows);
      })
      .catch(() => {
        if (active) setContacts([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, form.companyId]);

  useEffect(() => {
    if (!isOpen || mode === "edit" || !canAssign) return;
    let active = true;
    listAssignableUsers()
      .then((users) => {
        if (active) setAssignableUsers(users);
      })
      .catch(() => {
        if (active) setAssignableUsers([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, mode, canAssign]);

  if (!isOpen) return null;

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "companyId") {
        next.contactId = "";
      }
      return next;
    });
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!form.title.trim()) errors.title = "Lead title is required";
    if (mode === "create" && !form.companyId) errors.companyId = "Associated company is required";
    if (form.estimatedValue !== "") {
      const val = Number(form.estimatedValue);
      if (Number.isNaN(val) || val < 0) {
        errors.estimatedValue = "Estimated deal value cannot be negative";
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validateForm()) return;

    setSubmitting(true);
    setSubmitError("");

    const followUpIso = form.nextFollowUpAt ? new Date(form.nextFollowUpAt).toISOString() : null;

    try {
      let saved;
      if (mode === "edit" && lead?._id) {
        saved = await updateLead(lead._id, {
          title: form.title.trim(),
          contactId: form.contactId || null,
          estimatedValue: form.estimatedValue === "" ? 0 : Number(form.estimatedValue),
          nextFollowUpAt: followUpIso
        });
      } else {
        const payload = {
          title: form.title.trim(),
          companyId: form.companyId,
          contactId: form.contactId || null,
          estimatedValue: form.estimatedValue === "" ? 0 : Number(form.estimatedValue),
          nextFollowUpAt: followUpIso
        };
        if (canAssign && form.assignedTo) {
          payload.assignedTo = form.assignedTo;
        }
        if (form.initialNote.trim()) {
          payload.initialNote = form.initialNote.trim();
        }
        saved = await createLead(payload);
      }
      onSaved(saved);
    } catch (err) {
      setSubmitError(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
    >
      <div className="mp-card mp-modal mp-modal-wide">
        <div className="mp-card-header">
          <h3 id="lead-modal-title" className="mp-card-title">
            {mode === "edit" ? "Edit Lead" : "Add Lead"}
          </h3>
          <button type="button" className="mp-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {submitError && <ErrorState message={submitError} />}

        <form className="mp-form" onSubmit={handleSubmit} noValidate>
          <div className="mp-form-grid">
            <div className="mp-field">
              <label className="mp-label" htmlFor="lead-title">
                Lead Title *
              </label>
              <input
                id="lead-title"
                className="mp-input"
                type="text"
                placeholder="e.g. Aurelia ERP Implementation"
                value={form.title}
                onChange={handleChange("title")}
              />
              {fieldErrors.title && <span className="mp-field-error">{fieldErrors.title}</span>}
            </div>

            {mode === "create" && !lockCompany && (
              <div className="mp-field">
                <label className="mp-label" htmlFor="lead-company">
                  Associated Company *
                </label>
                <select
                  id="lead-company"
                  className="mp-select"
                  value={form.companyId}
                  onChange={handleChange("companyId")}
                >
                  <option value="">Select active company...</option>
                  {companies.map((comp) => (
                    <option key={comp._id} value={comp._id}>
                      {comp.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.companyId && (
                  <span className="mp-field-error">{fieldErrors.companyId}</span>
                )}
              </div>
            )}

            <div className="mp-field">
              <label className="mp-label" htmlFor="lead-contact">
                Associated Contact (Optional)
              </label>
              <select
                id="lead-contact"
                className="mp-select"
                value={form.contactId}
                onChange={handleChange("contactId")}
                disabled={!form.companyId}
              >
                <option value="">No contact selected</option>
                {contacts.map((contact) => (
                  <option key={contact._id} value={contact._id}>
                    {contact.firstName} {contact.lastName} ({contact.email})
                  </option>
                ))}
              </select>
            </div>

            {mode === "create" && canAssign && (
              <div className="mp-field">
                <label className="mp-label" htmlFor="lead-assignee">
                  Assign Sales Representative
                </label>
                <select
                  id="lead-assignee"
                  className="mp-select"
                  value={form.assignedTo}
                  onChange={handleChange("assignedTo")}
                >
                  <option value="">Default (Assign to me)</option>
                  {assignableUsers.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.firstName} {u.lastName} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mp-field">
              <label className="mp-label" htmlFor="lead-estimated-value">
                Estimated Deal Value (INR)
              </label>
              <input
                id="lead-estimated-value"
                className="mp-input"
                type="number"
                min="0"
                step="1000"
                value={form.estimatedValue}
                onChange={handleChange("estimatedValue")}
              />
              {fieldErrors.estimatedValue && (
                <span className="mp-field-error">{fieldErrors.estimatedValue}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="lead-follow-up">
                Next Follow-Up
              </label>
              <input
                id="lead-follow-up"
                className="mp-input"
                type="datetime-local"
                value={form.nextFollowUpAt}
                onChange={handleChange("nextFollowUpAt")}
              />
            </div>
          </div>

          {mode === "create" && (
            <div className="mp-field">
              <label className="mp-label" htmlFor="lead-initial-note">
                Initial Note (Optional)
              </label>
              <textarea
                id="lead-initial-note"
                className="mp-input"
                rows={3}
                placeholder="Context from discovery call or enquiry..."
                value={form.initialNote}
                onChange={handleChange("initialNote")}
              />
            </div>
          )}

          <div className="mp-modal-actions">
            <button type="button" className="mp-btn" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="mp-btn mp-btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : mode === "edit" ? "Save Changes" : "Create Lead"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
