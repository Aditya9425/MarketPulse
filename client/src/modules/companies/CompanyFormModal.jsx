import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES, ROLES } from "../../utils/roles.js";
import { listUsers } from "../users/users.service.js";
import {
  COMPANY_SIZES,
  COMPANY_STATUSES,
  createCompany,
  updateCompany
} from "./companies.service.js";

const SALES_ROLES = new Set([ROLES.ADMIN, ROLES.SALES_MANAGER, ROLES.SALES_REPRESENTATIVE]);

function buildInitialState(company) {
  return {
    name: company?.name || "",
    website: company?.website || "",
    industry: company?.industry || "",
    city: company?.location?.city || "",
    state: company?.location?.state || "",
    country: company?.location?.country || "",
    employeeCount:
      company?.employeeCount !== null && company?.employeeCount !== undefined
        ? String(company.employeeCount)
        : "",
    annualRevenue:
      company?.annualRevenue !== null && company?.annualRevenue !== undefined
        ? String(company.annualRevenue)
        : "",
    companySize: company?.companySize || "Small",
    status: company?.status || "Prospect",
    assignedTo: company?.assignedTo?._id || company?.assignedTo || ""
  };
}

export function CompanyFormModal({ isOpen, mode = "create", company = null, onClose, onSaved }) {
  const { can } = usePermissions();
  const canAssign = can(CAPABILITIES.ASSIGN_COMPANIES);
  const canListUsers = can(CAPABILITIES.MANAGE_USERS);

  const [form, setForm] = useState(() => buildInitialState(company));
  const [salesUsers, setSalesUsers] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(company));
      setFieldErrors({});
      setSubmitError("");
    }
  }, [isOpen, company]);

  useEffect(() => {
    if (!isOpen || !canAssign || !canListUsers) return;
    let active = true;
    listUsers({ limit: 100, isActive: true })
      .then(({ users }) => {
        if (active) {
          setSalesUsers(users.filter((u) => SALES_ROLES.has(u.role)));
        }
      })
      .catch(() => {
        if (active) setSalesUsers([]);
      });
    return () => {
      active = false;
    };
  }, [isOpen, canAssign, canListUsers]);

  if (!isOpen) return null;

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!form.name.trim()) {
      errors.name = "Company name is required";
    }
    if (form.website.trim() && !/^https?:\/\/.+/i.test(form.website.trim())) {
      errors.website = "Website must start with http:// or https://";
    }
    if (form.employeeCount !== "") {
      const emp = Number(form.employeeCount);
      if (!Number.isInteger(emp) || emp < 0) {
        errors.employeeCount = "Employee count must be a non-negative integer";
      }
    }
    if (form.annualRevenue !== "") {
      const rev = Number(form.annualRevenue);
      if (Number.isNaN(rev) || rev < 0) {
        errors.annualRevenue = "Annual revenue must be a non-negative number";
      }
    }
    if (form.assignedTo.trim() && !/^[a-fA-F0-9]{24}$/.test(form.assignedTo.trim())) {
      errors.assignedTo = "Assigned user must be a valid user ID";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validateForm()) return;

    setSubmitting(true);
    setSubmitError("");

    const payload = {
      name: form.name.trim(),
      website: form.website.trim(),
      industry: form.industry.trim(),
      location: {
        city: form.city.trim(),
        state: form.state.trim(),
        country: form.country.trim()
      },
      employeeCount: form.employeeCount === "" ? null : Number(form.employeeCount),
      annualRevenue: form.annualRevenue === "" ? null : Number(form.annualRevenue),
      companySize: form.companySize,
      status: form.status
    };

    if (canAssign) {
      if (form.assignedTo.trim()) {
        payload.assignedTo = form.assignedTo.trim();
      } else if (mode === "edit") {
        payload.assignedTo = null;
      }
    }

    try {
      const saved =
        mode === "edit" && company
          ? await updateCompany(company._id, payload)
          : await createCompany(payload);
      onSaved(saved);
    } catch (err) {
      const normalized = normalizeApiError(err);
      setSubmitError(normalized.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-modal-title"
    >
      <div className="mp-card mp-modal mp-modal-wide">
        <div className="mp-card-header">
          <h3 id="company-modal-title" className="mp-card-title">
            {mode === "edit" ? "Edit Company" : "Add Company"}
          </h3>
          <button
            type="button"
            className="mp-btn"
            onClick={onClose}
            aria-label="Close company modal"
            disabled={submitting}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form className="mp-form" onSubmit={handleSubmit} noValidate>
          {submitError && <ErrorState message={submitError} />}

          <div className="mp-form-grid">
            <div className="mp-field">
              <label className="mp-label" htmlFor="company-name">
                Company Name *
              </label>
              <input
                id="company-name"
                className="mp-input"
                type="text"
                value={form.name}
                onChange={handleChange("name")}
                required
              />
              {fieldErrors.name && <span className="mp-field-error">{fieldErrors.name}</span>}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-website">
                Website
              </label>
              <input
                id="company-website"
                className="mp-input"
                type="url"
                placeholder="https://example.com"
                value={form.website}
                onChange={handleChange("website")}
              />
              {fieldErrors.website && <span className="mp-field-error">{fieldErrors.website}</span>}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-industry">
                Industry
              </label>
              <input
                id="company-industry"
                className="mp-input"
                type="text"
                placeholder="e.g. Jewellery Retail"
                value={form.industry}
                onChange={handleChange("industry")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-size">
                Company Size
              </label>
              <select
                id="company-size"
                className="mp-select"
                value={form.companySize}
                onChange={handleChange("companySize")}
              >
                {COMPANY_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-status">
                Account Status
              </label>
              <select
                id="company-status"
                className="mp-select"
                value={form.status}
                onChange={handleChange("status")}
              >
                {COMPANY_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-employees">
                Employee Count
              </label>
              <input
                id="company-employees"
                className="mp-input"
                type="number"
                min="0"
                step="1"
                value={form.employeeCount}
                onChange={handleChange("employeeCount")}
              />
              {fieldErrors.employeeCount && (
                <span className="mp-field-error">{fieldErrors.employeeCount}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-revenue">
                Estimated Annual Revenue
              </label>
              <input
                id="company-revenue"
                className="mp-input"
                type="number"
                min="0"
                step="any"
                value={form.annualRevenue}
                onChange={handleChange("annualRevenue")}
              />
              {fieldErrors.annualRevenue && (
                <span className="mp-field-error">{fieldErrors.annualRevenue}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-city">
                City
              </label>
              <input
                id="company-city"
                className="mp-input"
                type="text"
                value={form.city}
                onChange={handleChange("city")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-state">
                State
              </label>
              <input
                id="company-state"
                className="mp-input"
                type="text"
                value={form.state}
                onChange={handleChange("state")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="company-country">
                Country
              </label>
              <input
                id="company-country"
                className="mp-input"
                type="text"
                value={form.country}
                onChange={handleChange("country")}
              />
            </div>

            {canAssign && (
              <div className="mp-field">
                <label className="mp-label" htmlFor="company-assigned-to">
                  Assigned Sales Representative
                </label>
                {canListUsers ? (
                  <select
                    id="company-assigned-to"
                    className="mp-select"
                    value={form.assignedTo}
                    onChange={handleChange("assignedTo")}
                  >
                    <option value="">Unassigned</option>
                    {salesUsers.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.firstName} {u.lastName} ({u.role})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="company-assigned-to"
                    className="mp-input"
                    type="text"
                    placeholder="Optional team member ObjectId (defaults to you)"
                    value={form.assignedTo}
                    onChange={handleChange("assignedTo")}
                  />
                )}
                {fieldErrors.assignedTo && (
                  <span className="mp-field-error">{fieldErrors.assignedTo}</span>
                )}
              </div>
            )}
          </div>

          <div className="mp-action-group">
            <button type="submit" className="mp-btn mp-btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : mode === "edit" ? "Save Changes" : "Create Company"}
            </button>
            <button type="button" className="mp-btn" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
