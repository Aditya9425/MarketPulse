import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, ArrowLeft, Building2, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../components/common/ConfirmDialog.jsx";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { CampaignAudienceModal } from "./CampaignAudienceModal.jsx";
import {
  archiveCampaign,
  getCampaignAnalytics,
  getCampaignAudience,
  getCampaignDetails,
  LEAD_STATUS_ORDER,
  removeCampaignAudience,
  restoreCampaign
} from "./campaigns.service.js";
import { formatBusinessDate, formatBusinessDateTime } from "./campaignDates.js";
import { CampaignFormModal } from "./CampaignFormModal.jsx";

function formatLocation(location) {
  if (!location) return "—";
  const parts = [location.city, location.state, location.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

function statusBadgeClass(status) {
  switch (status) {
    case "Active":
      return "mp-badge mp-badge-success";
    case "Completed":
      return "mp-badge mp-badge-info";
    default:
      return "mp-badge";
  }
}

export function CampaignDetailsPage() {
  const { campaignId } = useParams();
  const [searchParams] = useSearchParams();

  const [includeArchived, setIncludeArchived] = useState(
    searchParams.get("includeArchived") === "true"
  );

  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [actionError, setActionError] = useState("");

  const [associatedCompanies, setAssociatedCompanies] = useState([]);
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [audienceError, setAudienceError] = useState("");

  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dateFilterError, setDateFilterError] = useState("");

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [audienceModalOpen, setAudienceModalOpen] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const detailsAbortRef = useRef(null);
  const audienceAbortRef = useRef(null);
  const analyticsAbortRef = useRef(null);

  const loadDetails = useCallback(
    async (allowArchived = includeArchived) => {
      if (!campaignId) return null;
      detailsAbortRef.current?.abort();
      const controller = new AbortController();
      detailsAbortRef.current = controller;

      setLoading(true);
      setError("");
      try {
        const data = await getCampaignDetails(campaignId, {
          includeArchived: allowArchived,
          signal: controller.signal
        });
        setCampaign(data);
        return data;
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          return null;
        }
        setError(normalizeApiError(err).message);
        return null;
      } finally {
        if (detailsAbortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [campaignId, includeArchived]
  );

  const loadAudience = useCallback(async () => {
    if (!campaignId) return;
    audienceAbortRef.current?.abort();
    const controller = new AbortController();
    audienceAbortRef.current = controller;

    setAudienceLoading(true);
    setAudienceError("");
    try {
      const data = await getCampaignAudience(
        campaignId,
        { page: 1, limit: 20 },
        { signal: controller.signal }
      );
      setAssociatedCompanies(data.associatedCompanies || []);
    } catch (err) {
      if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      setAudienceError(normalizeApiError(err).message);
    } finally {
      if (audienceAbortRef.current === controller) {
        setAudienceLoading(false);
      }
    }
  }, [campaignId]);

  const loadAnalytics = useCallback(
    async (allowArchived = includeArchived) => {
      if (!campaignId) return;
      if (fromDate && toDate && toDate < fromDate) {
        setDateFilterError("To date must be on or after From date");
        return;
      }
      setDateFilterError("");

      analyticsAbortRef.current?.abort();
      const controller = new AbortController();
      analyticsAbortRef.current = controller;

      setAnalyticsLoading(true);
      setAnalyticsError("");
      try {
        const data = await getCampaignAnalytics(
          campaignId,
          {
            from: fromDate || undefined,
            to: toDate || undefined,
            includeArchived: allowArchived ? "true" : "false"
          },
          { signal: controller.signal }
        );
        setAnalytics(data);
      } catch (err) {
        if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
          return;
        }
        setAnalyticsError(normalizeApiError(err).message);
      } finally {
        if (analyticsAbortRef.current === controller) {
          setAnalyticsLoading(false);
        }
      }
    },
    [campaignId, fromDate, toDate, includeArchived]
  );

  useEffect(() => {
    let active = true;
    loadDetails(includeArchived).then((loaded) => {
      if (!active || !loaded) return;
      if (!loaded.archivedAt) {
        loadAudience();
      } else {
        setAssociatedCompanies([]);
      }
    });

    return () => {
      active = false;
      detailsAbortRef.current?.abort();
      audienceAbortRef.current?.abort();
    };
  }, [loadDetails, loadAudience, includeArchived]);

  useEffect(() => {
    if (!campaign) return undefined;
    loadAnalytics(includeArchived);
    return () => {
      analyticsAbortRef.current?.abort();
    };
  }, [campaign, includeArchived, loadAnalytics]);

  const handleConfirmArchive = async () => {
    if (!campaign || archiving) return;
    setArchiving(true);
    setActionError("");
    setBanner("");
    try {
      await archiveCampaign(campaign._id);
      setConfirmArchiveOpen(false);
      setIncludeArchived(true);
      setBanner(`Archived "${campaign.name}". Historical associations remain preserved.`);
      await loadDetails(true);
      await loadAnalytics(true);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setArchiving(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!campaign || restoring) return;
    setRestoring(true);
    setActionError("");
    setBanner("");
    try {
      await restoreCampaign(campaign._id);
      setConfirmRestoreOpen(false);
      setIncludeArchived(false);
      setBanner(`Restored "${campaign.name}" to active campaigns.`);
      await loadDetails(false);
      await loadAudience();
      await loadAnalytics(false);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget || removing) return;
    setRemoving(true);
    setActionError("");
    setBanner("");
    try {
      await removeCampaignAudience(campaignId, removeTarget._id);
      setRemoveTarget(null);
      setBanner(
        `Removed "${removeTarget.name}" from active audience. Historical association record has been archived.`
      );
      await Promise.all([
        loadDetails(includeArchived),
        loadAudience(),
        loadAnalytics(includeArchived)
      ]);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setRemoving(false);
    }
  };

  const handleRefreshAfterAudienceUpdate = async () => {
    await Promise.all([
      loadDetails(includeArchived),
      loadAudience(),
      loadAnalytics(includeArchived)
    ]);
  };

  if (loading && !campaign) {
    return <LoadingState message="Loading campaign details..." />;
  }

  if (error && !campaign) {
    return (
      <div className="mp-stack">
        <div>
          <Link to="/campaigns" className="mp-btn">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Campaigns</span>
          </Link>
        </div>
        <ErrorState message={error} onRetry={() => loadDetails(includeArchived)} />
      </div>
    );
  }

  if (!campaign) return null;

  const isArchived = Boolean(campaign.archivedAt);
  const metrics = analytics?.metrics || null;
  const leadsByStatus = metrics?.leadsByStatus || {};
  const totalLeadsForBars = LEAD_STATUS_ORDER.reduce(
    (sum, st) => sum + (Number(leadsByStatus[st]) || 0),
    0
  );

  return (
    <div className="mp-stack">
      <div className="mp-page-header">
        <div>
          <div style={{ marginBottom: "var(--space-2)" }}>
            <Link to="/campaigns" className="mp-btn">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Campaigns</span>
            </Link>
          </div>
          <div className="mp-action-group">
            <h2 className="mp-page-title">{campaign.name}</h2>
            <span className={statusBadgeClass(campaign.status)}>{campaign.status}</span>
            {isArchived && <span className="mp-badge">Archived</span>}
          </div>
          {campaign.description && <p className="mp-page-subtitle">{campaign.description}</p>}
        </div>

        <div className="mp-action-group">
          {!isArchived ? (
            <>
              <button type="button" className="mp-btn" onClick={() => setEditModalOpen(true)}>
                <Pencil size={16} aria-hidden="true" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                className="mp-btn mp-btn-danger-subtle"
                onClick={() => setConfirmArchiveOpen(true)}
              >
                <Archive size={16} aria-hidden="true" />
                <span>Archive</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => setConfirmRestoreOpen(true)}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Restore</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="mp-card" role="status">
          <p className="mp-text-muted">{banner}</p>
        </div>
      )}

      {actionError && <ErrorState message={actionError} />}

      <section className="mp-card" aria-label="Campaign overview">
        <div className="mp-card-header">
          <h3 className="mp-card-title">Campaign Overview</h3>
        </div>
        <div className="mp-detail-grid">
          <div>
            <span className="mp-label">Target Industry</span>
            <p>{campaign.targetIndustry || "Any"}</p>
          </div>
          <div>
            <span className="mp-label">Target Location</span>
            <p>{formatLocation(campaign.targetLocation)}</p>
          </div>
          <div>
            <span className="mp-label">Minimum Intent Score</span>
            <p>{campaign.minimumIntentScore ?? 0}</p>
          </div>
          <div>
            <span className="mp-label">Target Company Size</span>
            <p>
              {Array.isArray(campaign.targetCompanySize) && campaign.targetCompanySize.length > 0
                ? campaign.targetCompanySize.join(", ")
                : "All sizes"}
            </p>
          </div>
          <div>
            <span className="mp-label">Start Date</span>
            <p>{formatBusinessDate(campaign.startDate)}</p>
          </div>
          <div>
            <span className="mp-label">End Date</span>
            <p>{formatBusinessDate(campaign.endDate)}</p>
          </div>
          <div>
            <span className="mp-label">Associated Companies</span>
            <p>{campaign.associatedCompanyCount ?? 0}</p>
          </div>
          {campaign.targetCompanyCount !== null && campaign.targetCompanyCount !== undefined && (
            <div>
              <span className="mp-label">Target Company Count</span>
              <p>{campaign.targetCompanyCount}</p>
            </div>
          )}
        </div>
      </section>

      <section className="mp-card" aria-label="Campaign audience">
        <div className="mp-card-header">
          <div>
            <h3 className="mp-card-title">Target Audience</h3>
            <p className="mp-text-muted">
              Companies actively associated with this campaign. Removing a company archives the
              association while preserving attribution history.
            </p>
          </div>
          {!isArchived && (
            <button
              type="button"
              className="mp-btn mp-btn-primary"
              onClick={() => setAudienceModalOpen(true)}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Add Companies</span>
            </button>
          )}
        </div>

        {isArchived ? (
          <p className="mp-text-muted">
            This campaign is archived. Restore it to view or modify active audience associations.
          </p>
        ) : audienceError ? (
          <ErrorState message={audienceError} onRetry={loadAudience} />
        ) : audienceLoading ? (
          <LoadingState message="Loading audience..." />
        ) : associatedCompanies.length === 0 ? (
          <div className="mp-empty-state">
            <Building2 size={24} aria-hidden="true" />
            <h4>No companies associated yet</h4>
            <p className="mp-text-muted">
              Add matching companies to begin tracking campaign attribution.
            </p>
          </div>
        ) : (
          <div className="mp-table-wrap">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Industry</th>
                  <th>Location</th>
                  <th>Intent</th>
                  <th>Targeted At</th>
                  <th className="mp-col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {associatedCompanies.map((company) => (
                  <tr key={company._id}>
                    <td>
                      <Link to={`/companies/${company._id}`} className="mp-link">
                        <strong>{company.name}</strong>
                      </Link>
                    </td>
                    <td>{company.industry || "—"}</td>
                    <td>{formatLocation(company.location)}</td>
                    <td>{company.intentScore ?? 0}</td>
                    <td>{formatBusinessDateTime(company.targetedAt)}</td>
                    <td className="mp-col-actions">
                      <button
                        type="button"
                        className="mp-btn mp-btn-danger-subtle"
                        aria-label={`Remove ${company.name}`}
                        onClick={() => setRemoveTarget(company)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mp-card" aria-label="Campaign analytics">
        <div className="mp-card-header">
          <div>
            <h3 className="mp-card-title">Campaign Analytics (ANA-02)</h3>
            <p className="mp-text-muted">
              Association-based attribution within configured business timezone boundaries.
            </p>
          </div>

          <div className="mp-action-group">
            <div className="mp-field">
              <label className="mp-label" htmlFor="analytics-from-date">
                From
              </label>
              <input
                id="analytics-from-date"
                className="mp-input"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>

            <div className="mp-field">
              <label className="mp-label" htmlFor="analytics-to-date">
                To
              </label>
              <input
                id="analytics-to-date"
                className="mp-input"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>

            <button
              type="button"
              className="mp-btn"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setDateFilterError("");
              }}
            >
              Reset Dates
            </button>
          </div>
        </div>

        {dateFilterError && <ErrorState message={dateFilterError} />}
        {analyticsError && (
          <ErrorState message={analyticsError} onRetry={() => loadAnalytics(includeArchived)} />
        )}

        {analyticsLoading ? (
          <LoadingState message="Loading campaign analytics..." />
        ) : metrics ? (
          <div className="mp-stack">
            <div className="mp-kpi-grid">
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Active Companies</span>
                <strong className="mp-kpi-value">{metrics.activeAssociatedCompanyCount}</strong>
              </div>
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Historical Associations</span>
                <strong className="mp-kpi-value">{metrics.historicalAssociationCount}</strong>
              </div>
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Targeted Contacts</span>
                <strong className="mp-kpi-value">{metrics.targetedContactCount}</strong>
              </div>
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Attributed Enquiries</span>
                <strong className="mp-kpi-value">{metrics.enquiriesCount}</strong>
              </div>
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Eligible Leads Created</span>
                <strong className="mp-kpi-value">{metrics.eligibleLeadsCreated}</strong>
              </div>
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Converted Leads</span>
                <strong className="mp-kpi-value">{metrics.convertedLeads}</strong>
              </div>
              <div className="mp-kpi-card">
                <span className="mp-kpi-label">Conversion Rate</span>
                <strong className="mp-kpi-value">{metrics.conversionRate}%</strong>
              </div>
            </div>

            <div>
              <h4 className="mp-card-title" style={{ marginBottom: "var(--space-3)" }}>
                Leads by Status
              </h4>
              <div className="mp-progress-list">
                {LEAD_STATUS_ORDER.map((leadStatus) => {
                  const count = Number(leadsByStatus[leadStatus]) || 0;
                  const pct =
                    totalLeadsForBars > 0
                      ? Math.min(100, Math.max(0, Math.round((count / totalLeadsForBars) * 100)))
                      : 0;
                  return (
                    <div key={leadStatus} className="mp-progress-row">
                      <div className="mp-progress-meta">
                        <span>{leadStatus}</span>
                        <span>{count}</span>
                      </div>
                      <div
                        className="mp-progress-track"
                        role="progressbar"
                        aria-label={`${leadStatus} leads`}
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div className="mp-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <CampaignFormModal
        isOpen={editModalOpen}
        mode="edit"
        campaign={campaign}
        onClose={() => setEditModalOpen(false)}
        onSaved={async () => {
          setEditModalOpen(false);
          setBanner("Campaign updated successfully.");
          await Promise.all([loadDetails(includeArchived), loadAnalytics(includeArchived)]);
        }}
      />

      <CampaignAudienceModal
        isOpen={audienceModalOpen}
        campaignId={campaign._id}
        campaignName={campaign.name}
        onClose={() => setAudienceModalOpen(false)}
        onRefreshNeeded={handleRefreshAfterAudienceUpdate}
        onUpdated={async (result) => {
          setAudienceModalOpen(false);
          setBanner(
            `Added ${result.addedCount} compan${result.addedCount === 1 ? "y" : "ies"} to campaign audience.${
              result.skippedCount > 0 ? ` ${result.skippedCount} duplicate(s) skipped.` : ""
            }`
          );
          await handleRefreshAfterAudienceUpdate();
        }}
      />

      <ConfirmDialog
        isOpen={confirmArchiveOpen}
        title="Archive Campaign"
        message={`Archive "${campaign.name}"? Historical association and attribution records will be preserved, and you can restore the campaign later.`}
        confirmLabel="Archive"
        danger
        confirming={archiving}
        onConfirm={handleConfirmArchive}
        onCancel={() => setConfirmArchiveOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmRestoreOpen}
        title="Restore Campaign"
        message={`Restore "${campaign.name}" to active campaigns?`}
        confirmLabel="Restore"
        confirming={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setConfirmRestoreOpen(false)}
      />

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        title="Remove Company from Audience"
        message={
          removeTarget
            ? `Remove "${removeTarget.name}" from the active audience? This archives the association record rather than physically deleting its attribution history.`
            : ""
        }
        confirmLabel="Remove"
        danger
        confirming={removing}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
