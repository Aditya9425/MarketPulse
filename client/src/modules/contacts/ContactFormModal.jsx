import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { listCompanies } from "../companies/companies.service.js";
import { createContact, updateContact } from "./contacts.service.js";

function buildInitialState(contact, defaultCompanyId = "") {
  return {
    firstName: contact?.firstName || "",
    lastName: contact?.lastName || "",
    email: contact?.email || "",
    phone: contact?.phone || "",
    designation: contact?.designation || "",
    companyId: contact?.companyId?._id || contact?.companyId || defaultCompanyId || ""
  };
}

export function ContactFormModal({
  isOpen,
  mode = "create",
  contact = null,
  defaultCompanyId = "",
  lockCompany = false,
  onClose,
  onSaved
}) {
  const [form, setForm] = useState(() => buildInitialState(contact, defaultCompanyId));
  const [companies, setCompanies] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(contact, defaultCompanyId));
      setFieldErrors({});
      setSubmitError("");
    }
  }, [isOpen, contact, defaultCompanyId]);

  useEffect(() => {
    if (!isOpen || lockCompany) return;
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
  }, [isOpen, lockCompany]);

  if (!isOpen) return null;

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!form.firstName.trim()) errors.firstName = "First name is required";
    if (!form.lastName.trim()) errors.lastName = "Last name is required";
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = "Valid email is required";
    }
    if (!form.companyId) errors.companyId = "Associated company is required";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validateForm()) return;

    setSubmitting(true);
    setSubmitError("");

    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      designation: form.designation.trim(),
      companyId: form.companyId
    };

    try {
      const saved =
        mode === "edit" && contact?._id
          ? await updateContact(contact._id, payload)
          : await createContact(payload);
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
      aria-labelledby="contact-modal-title"
    >
      <div className="mp-card mp-modal mp-modal-wide">
        <div className="mp-card-header">
          <h3 id="contact-modal-title" className="mp-card-title">
            {mode === "edit" ? "Edit Contact" : "Add Contact"}
          </h3>
          <button type="button" className="mp-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {submitError && <ErrorState message={submitError} />}

        <form className="mp-form" onSubmit={handleSubmit} noValidate>
          <div className="mp-form-grid">
            <div className="mp-field">
              <label className="mp-label" htmlFor="contact-first-name">
                First Name *
              </label>
              <input
                id="contact-first-name"
                className="mp-input"
                type="text"
                value={form.firstName}
                onChange={handleChange("firstName")}
              />
              {fieldErrors.firstName && (
                <span className="mp-field-error">{fieldErrors.firstName}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="contact-last-name">
                Last Name *
              </label>
              <input
                id="contact-last-name"
                className="mp-input"
                type="text"
                value={form.lastName}
                onChange={handleChange("lastName")}
              />
              {fieldErrors.lastName && (
                <span className="mp-field-error">{fieldErrors.lastName}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="contact-email">
                Email *
              </label>
              <input
                id="contact-email"
                className="mp-input"
                type="email"
                value={form.email}
                onChange={handleChange("email")}
              />
              {fieldErrors.email && <span className="mp-field-error">{fieldErrors.email}</span>}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="contact-phone">
                Phone
              </label>
              <input
                id="contact-phone"
                className="mp-input"
                type="text"
                value={form.phone}
                onChange={handleChange("phone")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="contact-designation">
                Designation
              </label>
              <input
                id="contact-designation"
                className="mp-input"
                type="text"
                placeholder="e.g. Head of IT"
                value={form.designation}
                onChange={handleChange("designation")}
              />
            </div>

            {!lockCompany && (
              <div className="mp-field">
                <label className="mp-label" htmlFor="contact-company">
                  Associated Company *
                </label>
                <select
                  id="contact-company"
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
          </div>

          <div className="mp-modal-actions">
            <button type="button" className="mp-btn" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="mp-btn mp-btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : mode === "edit" ? "Save Changes" : "Create Contact"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
