import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { normalizeApiError } from "../../services/api.js";
import {
  CAMPAIGN_COMPANY_SIZES,
  CAMPAIGN_STATUSES,
  createCampaign,
  updateCampaign
} from "./campaigns.service.js";
import { toBusinessDateInputValue } from "./campaignDates.js";

function buildInitialState(campaign) {
  return {
    name: campaign?.name || "",
    description: campaign?.description || "",
    targetIndustry: campaign?.targetIndustry || "",
    city: campaign?.targetLocation?.city || "",
    state: campaign?.targetLocation?.state || "",
    country: campaign?.targetLocation?.country || "",
    minimumIntentScore:
      campaign?.minimumIntentScore !== null && campaign?.minimumIntentScore !== undefined
        ? String(campaign.minimumIntentScore)
        : "0",
    targetCompanySize: Array.isArray(campaign?.targetCompanySize) ? campaign.targetCompanySize : [],
    targetCompanyCount:
      campaign?.targetCompanyCount !== null && campaign?.targetCompanyCount !== undefined
        ? String(campaign.targetCompanyCount)
        : "",
    startDate: toBusinessDateInputValue(campaign?.startDate),
    endDate: toBusinessDateInputValue(campaign?.endDate),
    status: campaign?.status || "Draft"
  };
}

export function CampaignFormModal({ isOpen, mode = "create", campaign = null, onClose, onSaved }) {
  const [form, setForm] = useState(() => buildInitialState(campaign));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(campaign));
      setFieldErrors({});
      setSubmitError("");
    }
  }, [isOpen, campaign]);

  if (!isOpen) return null;

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleSizeToggle = (size) => {
    setForm((prev) => {
      const exists = prev.targetCompanySize.includes(size);
      return {
        ...prev,
        targetCompanySize: exists
          ? prev.targetCompanySize.filter((item) => item !== size)
          : [...prev.targetCompanySize, size]
      };
    });
  };

  const validateForm = () => {
    const errors = {};
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      errors.name = "Campaign name is required";
    } else if (trimmedName.length > 150) {
      errors.name = "Campaign name must be 150 characters or fewer";
    }

    if (form.description.trim().length > 2000) {
      errors.description = "Description must be 2000 characters or fewer";
    }

    if (form.minimumIntentScore !== "") {
      const score = Number(form.minimumIntentScore);
      if (Number.isNaN(score) || score < 0 || score > 100) {
        errors.minimumIntentScore = "Minimum intent score must be between 0 and 100";
      }
    }

    if (form.targetCompanyCount !== "") {
      const count = Number(form.targetCompanyCount);
      if (!Number.isInteger(count) || count < 1) {
        errors.targetCompanyCount = "Target company count must be a positive integer";
      }
    }

    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      errors.endDate = "End date must be on or after start date";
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
      description: form.description.trim(),
      targetIndustry: form.targetIndustry.trim(),
      targetLocation: {
        city: form.city.trim(),
        state: form.state.trim(),
        country: form.country.trim()
      },
      minimumIntentScore: form.minimumIntentScore === "" ? 0 : Number(form.minimumIntentScore),
      targetCompanySize: form.targetCompanySize,
      status: form.status
    };

    if (form.targetCompanyCount !== "") {
      payload.targetCompanyCount = Number(form.targetCompanyCount);
    } else if (mode === "edit") {
      payload.targetCompanyCount = null;
    }

    if (form.startDate) {
      payload.startDate = form.startDate;
    } else if (mode === "edit") {
      payload.startDate = null;
    }

    if (form.endDate) {
      payload.endDate = form.endDate;
    } else if (mode === "edit") {
      payload.endDate = null;
    }

    try {
      const saved =
        mode === "edit" && campaign
          ? await updateCampaign(campaign._id, payload)
          : await createCampaign(payload);
      onSaved(saved);
    } catch (err) {
      const normalized = normalizeApiError(err);
      setSubmitError(normalized.message);
      if (Array.isArray(normalized.details) && normalized.details.length > 0) {
        const nextErrors = {};
        for (const detail of normalized.details) {
          if (detail?.field && detail?.message && !nextErrors[detail.field]) {
            nextErrors[detail.field] = detail.message;
          }
        }
        if (Object.keys(nextErrors).length > 0) {
          setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-modal-title"
    >
      <div className="mp-card mp-modal mp-modal-wide">
        <div className="mp-card-header">
          <h3 id="campaign-modal-title" className="mp-card-title">
            {mode === "edit" ? "Edit Campaign" : "Create Campaign"}
          </h3>
          <button
            type="button"
            className="mp-btn"
            onClick={onClose}
            aria-label="Close campaign modal"
            disabled={submitting}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form className="mp-form" onSubmit={handleSubmit} noValidate>
          {submitError && <ErrorState message={submitError} />}

          <div className="mp-form-grid">
            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-name">
                Campaign Name *
              </label>
              <input
                id="campaign-name"
                className="mp-input"
                type="text"
                maxLength={150}
                value={form.name}
                onChange={handleChange("name")}
                required
              />
              {fieldErrors.name && <span className="mp-field-error">{fieldErrors.name}</span>}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-status">
                Status
              </label>
              <select
                id="campaign-status"
                className="mp-select"
                value={form.status}
                onChange={handleChange("status")}
              >
                {CAMPAIGN_STATUSES.map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-industry">
                Target Industry
              </label>
              <input
                id="campaign-industry"
                className="mp-input"
                type="text"
                maxLength={100}
                placeholder="e.g. Jewellery Retail"
                value={form.targetIndustry}
                onChange={handleChange("targetIndustry")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-min-intent">
                Minimum Intent Score (0–100)
              </label>
              <input
                id="campaign-min-intent"
                className="mp-input"
                type="number"
                min={0}
                max={100}
                value={form.minimumIntentScore}
                onChange={handleChange("minimumIntentScore")}
              />
              {fieldErrors.minimumIntentScore && (
                <span className="mp-field-error">{fieldErrors.minimumIntentScore}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-target-count">
                Target Company Count (Optional)
              </label>
              <input
                id="campaign-target-count"
                className="mp-input"
                type="number"
                min={1}
                step={1}
                placeholder="Leave blank to disable threshold"
                value={form.targetCompanyCount}
                onChange={handleChange("targetCompanyCount")}
              />
              {fieldErrors.targetCompanyCount && (
                <span className="mp-field-error">{fieldErrors.targetCompanyCount}</span>
              )}
            </div>

            <div className="mp-field">
              <span className="mp-label">Target Company Sizes</span>
              <div className="mp-action-group" role="group" aria-label="Target Company Sizes">
                {CAMPAIGN_COMPANY_SIZES.map((size) => {
                  const checked = form.targetCompanySize.includes(size);
                  return (
                    <label key={size} className="mp-checkbox-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleSizeToggle(size)}
                      />
                      <span>{size}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-start-date">
                Start Date
              </label>
              <input
                id="campaign-start-date"
                className="mp-input"
                type="date"
                value={form.startDate}
                onChange={handleChange("startDate")}
              />
              {fieldErrors.startDate && (
                <span className="mp-field-error">{fieldErrors.startDate}</span>
              )}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-end-date">
                End Date
              </label>
              <input
                id="campaign-end-date"
                className="mp-input"
                type="date"
                value={form.endDate}
                onChange={handleChange("endDate")}
              />
              {fieldErrors.endDate && <span className="mp-field-error">{fieldErrors.endDate}</span>}
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-city">
                Target City
              </label>
              <input
                id="campaign-city"
                className="mp-input"
                type="text"
                maxLength={100}
                value={form.city}
                onChange={handleChange("city")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-state">
                Target State
              </label>
              <input
                id="campaign-state"
                className="mp-input"
                type="text"
                maxLength={100}
                value={form.state}
                onChange={handleChange("state")}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="campaign-country">
                Target Country
              </label>
              <input
                id="campaign-country"
                className="mp-input"
                type="text"
                maxLength={100}
                value={form.country}
                onChange={handleChange("country")}
              />
            </div>
          </div>

          <div className="mp-field">
            <label className="mp-label" htmlFor="campaign-description">
              Description
            </label>
            <textarea
              id="campaign-description"
              className="mp-input"
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={handleChange("description")}
            />
            {fieldErrors.description && (
              <span className="mp-field-error">{fieldErrors.description}</span>
            )}
          </div>

          <div className="mp-modal-footer">
            <button type="button" className="mp-btn" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="mp-btn mp-btn-primary" disabled={submitting}>
              {submitting
                ? mode === "edit"
                  ? "Saving..."
                  : "Creating..."
                : mode === "edit"
                  ? "Save Changes"
                  : "Create Campaign"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
