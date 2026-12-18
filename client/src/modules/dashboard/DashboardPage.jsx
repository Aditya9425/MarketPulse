import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Building2,
  Calendar,
  Check,
  Database,
  Flame,
  Megaphone,
  Percent,
  Target,
  Users
} from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { usePermissions } from "../../hooks/usePermissions.js";
import { normalizeApiError } from "../../services/api.js";
import { CAPABILITIES, ROLE_LABELS } from "../../utils/roles.js";
import {
  formatInrCurrency,
  getAnalyticsCharts,
  getAnalyticsOverview
} from "./analytics.service.js";

const DashboardCharts = lazy(() => import("./DashboardCharts.jsx"));

const KPI_DEFINITIONS = [
  {
    key: "totalCompanies",
    label: "Total Companies",
    hint: "Active accounts in scope",
    icon: Building2,
    format: (value) => Number(value ?? 0).toLocaleString("en-IN")
  },
  {
    key: "totalContacts",
    label: "Total Contacts",
    hint: "Active contacts in scope",
    icon: Users,
    format: (value) => Number(value ?? 0).toLocaleString("en-IN")
  },
  {
    key: "totalLeads",
    label: "Total Leads",
    hint: "Active leads in scope",
    icon: Target,
    format: (value) => Number(value ?? 0).toLocaleString("en-IN")
  },
  {
    key: "highIntentCompanies",
    label: "High-Intent Companies",
    hint: "Intent score ≥ 70",
    icon: Flame,
    format: (value) => Number(value ?? 0).toLocaleString("en-IN")
  },
  {
    key: "activeCampaigns",
    label: "Active Campaigns",
    hint: "Currently running campaigns",
    icon: Megaphone,
    format: (value) => Number(value ?? 0).toLocaleString("en-IN")
  },
  {
    key: "convertedLeads",
    label: "Converted Leads",
    hint: "Creation cohort conversions",
    icon: Check,
    tone: "success",
    format: (value) => Number(value ?? 0).toLocaleString("en-IN")
  },
  {
    key: "conversionRate",
    label: "Conversion Rate",
    hint: "Cohort conversion rate",
    icon: Percent,
    format: (value) =>
      `${Number(value ?? 0)
        .toFixed(2)
        .replace(/\.00$/, "")}%`
  },
  {
    key: "estimatedRevenuePipeline",
    label: "Estimated Revenue Pipeline",
    hint: (value) => {
      const excluded = Number(value?.excludedNonInrCount ?? 0);
      return excluded > 0
        ? `INR open pipeline (${excluded} non-INR excluded)`
        : "INR-only open pipeline";
    },
    icon: Database,
    format: (value) => formatInrCurrency(value?.amount ?? 0)
  }
];

function isAbortError(error) {
  const normalized = normalizeApiError(error);
  return (
    normalized.code === "ERR_CANCELED" ||
    error?.name === "AbortError" ||
    error?.name === "CanceledError"
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const canViewAnalytics = can(CAPABILITIES.VIEW_ANALYTICS);

  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [appliedFilters, setAppliedFilters] = useState({ from: "", to: "" });
  const [filterError, setFilterError] = useState("");

  const [overviewState, setOverviewState] = useState({
    data: null,
    loading: canViewAnalytics,
    error: null
  });
  const [chartsState, setChartsState] = useState({
    data: null,
    loading: canViewAnalytics,
    error: null
  });

  const overviewSeqRef = useRef(0);
  const chartsSeqRef = useRef(0);
  const overviewAbortRef = useRef(null);
  const chartsAbortRef = useRef(null);

  const fetchOverview = useCallback(async (filters) => {
    overviewAbortRef.current?.abort();
    const controller = new AbortController();
    overviewAbortRef.current = controller;
    const seq = ++overviewSeqRef.current;

    setOverviewState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const data = await getAnalyticsOverview({
        from: filters.from,
        to: filters.to,
        signal: controller.signal
      });
      if (seq !== overviewSeqRef.current) return;
      setOverviewState({ data, loading: false, error: null });
    } catch (error) {
      if (seq !== overviewSeqRef.current || isAbortError(error)) return;
      setOverviewState((prev) => ({
        ...prev,
        loading: false,
        error: normalizeApiError(error).message
      }));
    }
  }, []);

  const fetchCharts = useCallback(async (filters) => {
    chartsAbortRef.current?.abort();
    const controller = new AbortController();
    chartsAbortRef.current = controller;
    const seq = ++chartsSeqRef.current;

    setChartsState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const data = await getAnalyticsCharts({
        from: filters.from,
        to: filters.to,
        signal: controller.signal
      });
      if (seq !== chartsSeqRef.current) return;
      setChartsState({ data, loading: false, error: null });
    } catch (error) {
      if (seq !== chartsSeqRef.current || isAbortError(error)) return;
      setChartsState((prev) => ({
        ...prev,
        loading: false,
        error: normalizeApiError(error).message
      }));
    }
  }, []);

  useEffect(() => {
    if (!canViewAnalytics) return undefined;

    fetchOverview(appliedFilters);
    fetchCharts(appliedFilters);

    return () => {
      overviewAbortRef.current?.abort();
      chartsAbortRef.current?.abort();
    };
  }, [canViewAnalytics, appliedFilters, fetchOverview, fetchCharts]);

  function handleApplyFilters(event) {
    event.preventDefault();
    if (draftFrom && draftTo && draftTo < draftFrom) {
      setFilterError("End date must be on or after the start date.");
      return;
    }
    setFilterError("");
    setAppliedFilters({ from: draftFrom, to: draftTo });
  }

  function handleResetFilters() {
    setDraftFrom("");
    setDraftTo("");
    setFilterError("");
    setAppliedFilters({ from: "", to: "" });
  }

  const kpis = overviewState.data?.kpis ?? null;
  const visibleKpis = kpis ? KPI_DEFINITIONS.filter((item) => Object.hasOwn(kpis, item.key)) : [];
  const businessTimezone =
    overviewState.data?.window?.businessTimezone || chartsState.data?.window?.businessTimezone;
  const isRefreshing = overviewState.loading || chartsState.loading;

  return (
    <div className="mp-dashboard-stack">
      <section aria-labelledby="dashboard-heading">
        <div className="mp-welcome-header">
          <div>
            <h2 id="dashboard-heading" className="mp-welcome-title">
              Welcome, {user?.firstName}
            </h2>
            <p className="mp-welcome-subtitle">
              {ROLE_LABELS[user?.role] || user?.role}
              {businessTimezone ? ` · Business timezone: ${businessTimezone}` : ""}
            </p>
          </div>

          {canViewAnalytics && (
            <form
              className="mp-dashboard-filters"
              onSubmit={handleApplyFilters}
              aria-label="Analytics date range filter"
            >
              <Calendar
                size={18}
                strokeWidth={1.75}
                className="mp-filter-calendar-icon"
                aria-hidden="true"
              />
              <div className="mp-filter-field">
                <label htmlFor="analytics-from-date" className="mp-filter-label">
                  From
                </label>
                <input
                  id="analytics-from-date"
                  type="date"
                  className="mp-date-input"
                  value={draftFrom}
                  onChange={(e) => setDraftFrom(e.target.value)}
                />
              </div>
              <span className="mp-filter-separator" aria-hidden="true" />
              <div className="mp-filter-field">
                <label htmlFor="analytics-to-date" className="mp-filter-label">
                  To
                </label>
                <input
                  id="analytics-to-date"
                  type="date"
                  className="mp-date-input"
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                />
              </div>
              <div className="mp-filter-actions">
                <button type="submit" className="mp-apply-btn" disabled={isRefreshing}>
                  {isRefreshing ? "Applying..." : "Apply"}
                </button>
                {(draftFrom || draftTo || appliedFilters.from || appliedFilters.to) && (
                  <button
                    type="button"
                    className="mp-reset-btn"
                    onClick={handleResetFilters}
                    disabled={isRefreshing}
                  >
                    Reset
                  </button>
                )}
              </div>
            </form>
          )}
        </div>

        {filterError && (
          <div className="mp-alert mp-alert-danger" role="alert" style={{ marginTop: "12px" }}>
            {filterError}
          </div>
        )}
      </section>

      {!canViewAnalytics ? (
        <section className="mp-card" aria-label="Analytics access notice">
          <div className="mp-empty-state" role="status">
            <p className="text-secondary" style={{ margin: 0 }}>
              Analytics visibility is not enabled for your current role.
            </p>
          </div>
        </section>
      ) : (
        <>
          <section aria-label="Overview KPIs">
            {overviewState.loading ? (
              <div className="mp-card">
                <LoadingState message="Loading overview metrics..." />
              </div>
            ) : overviewState.error ? (
              <ErrorState
                title="Unable to load overview metrics"
                message={overviewState.error}
                onRetry={() => fetchOverview(appliedFilters)}
              />
            ) : visibleKpis.length > 0 ? (
              <div className="mp-kpi-grid">
                {visibleKpis.map((item) => {
                  const Icon = item.icon;
                  const rawValue = kpis[item.key];
                  const hintText =
                    typeof item.hint === "function" ? item.hint(rawValue) : item.hint;
                  return (
                    <article key={item.key} className="mp-kpi-card" data-kpi-key={item.key}>
                      <div className="mp-kpi-header">
                        <span
                          className={`mp-kpi-icon-box${item.tone === "success" ? " mp-kpi-icon-box-success" : ""}`}
                          aria-hidden="true"
                        >
                          <Icon size={16} strokeWidth={1.75} />
                        </span>
                        <span className="mp-kpi-label">{item.label}</span>
                      </div>
                      <div className="mp-kpi-value-row">
                        <p className="mp-kpi-value">{item.format(rawValue)}</p>
                      </div>
                      <p className="mp-kpi-hint">{hintText}</p>
                    </article>
                  );
                })}
              </div>
            ) : null}
          </section>

          <section aria-label="Analytics charts">
            {chartsState.loading ? (
              <div className="mp-card">
                <LoadingState message="Loading analytics charts..." />
              </div>
            ) : chartsState.error ? (
              <ErrorState
                title="Unable to load analytics charts"
                message={chartsState.error}
                onRetry={() => fetchCharts(appliedFilters)}
              />
            ) : chartsState.data?.charts ? (
              <Suspense
                fallback={
                  <div className="mp-card">
                    <LoadingState message="Rendering charts..." />
                  </div>
                }
              >
                <DashboardCharts charts={chartsState.data.charts} />
              </Suspense>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
