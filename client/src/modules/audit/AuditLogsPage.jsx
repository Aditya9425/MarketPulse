import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, SlidersHorizontal } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { listAuditLogs } from "./audit.service.js";

const ACTION_LABELS = Object.freeze({
  ADMIN_BOOTSTRAPPED: "Initial admin created",
  USER_INVITED: "New team member invited",
  INVITATION_REVOKED: "Invitation revoked",
  USER_REGISTERED: "Account activated via invitation",
  USER_ROLE_CHANGED: "User role changed",
  USER_ACTIVATED: "Account reactivated",
  USER_DEACTIVATED: "Account deactivated",
  PASSWORD_CHANGED: "Password changed",
  ADMIN_PASSWORD_RESET: "Admin reset user password",
  USER_LOGIN_SUCCESS: "User signed in",
  USER_LOGIN_FAILED: "Failed sign-in attempt",
  USER_LOGOUT: "User signed out",
  TOKEN_REFRESH_REUSE_DETECTED: "Session token reuse detected"
});

const ROUTINE_ACTIONS = new Set(["USER_LOGIN_SUCCESS", "USER_LOGOUT", "USER_LOGIN_FAILED"]);
const SECURITY_ACTIONS = new Set([
  "USER_LOGIN_FAILED",
  "TOKEN_REFRESH_REUSE_DETECTED",
  "PASSWORD_CHANGED",
  "ADMIN_PASSWORD_RESET",
  "USER_DEACTIVATED"
]);
const ADMIN_CHANGE_ACTIONS = new Set([
  "ADMIN_BOOTSTRAPPED",
  "USER_INVITED",
  "INVITATION_REVOKED",
  "USER_REGISTERED",
  "USER_ROLE_CHANGED",
  "USER_ACTIVATED",
  "USER_DEACTIVATED",
  "ADMIN_PASSWORD_RESET",
  "PASSWORD_CHANGED"
]);

const ACTION_OPTIONS = Object.keys(ACTION_LABELS);
const ENTITY_TYPE_OPTIONS = ["User", "Invitation", "RefreshToken"];

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "currentPassword",
  "newPassword",
  "token",
  "refreshToken",
  "accessToken",
  "inviteToken",
  "secret"
]);

function redactForDisplay(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(redactForDisplay);
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEYS.has(k) ? "[REDACTED]" : redactForDisplay(v);
    }
    return out;
  }
  return value;
}

function formatActivityTitle(action) {
  if (!action) return "Activity recorded";
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  return action
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatActorName(actor) {
  if (!actor) return "System / Anonymous";
  if (typeof actor === "string") return "Authenticated user";
  const fullName = [actor.firstName, actor.lastName].filter(Boolean).join(" ").trim();
  return fullName || actor.email || "Authenticated user";
}

function formatAffectedTarget(entry) {
  const email = entry.after?.email || entry.before?.email;
  if (email) return email;
  if (entry.entityType === "User") return "User account";
  if (entry.entityType === "Invitation") return "Team invitation";
  if (entry.entityType === "RefreshToken") return "User session";
  return entry.entityType || "—";
}

function formatTimestamp(ts) {
  if (!ts) return "—";
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return String(ts);
  return date.toLocaleString();
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Presentation-level view mode (default hides routine login/logout)
  const [activityView, setActivityView] = useState("administrative");

  // Server-supported filters (inside Advanced Filters)
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [entityTypeFilter, setEntityTypeFilter] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Client-side filters over the currently fetched page
  const [searchTerm, setSearchTerm] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [expandedIds, setExpandedIds] = useState(() => new Set());

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listAuditLogs({
        page,
        limit: 20,
        action: actionFilter || undefined,
        entityType: entityTypeFilter || undefined
      });
      setLogs(result.auditLogs || []);
      setMeta(result.meta || { page, limit: 20, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, entityTypeFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const summaryCounts = useMemo(() => {
    let adminChanges = 0;
    let securityEvents = 0;
    for (const entry of logs) {
      if (ADMIN_CHANGE_ACTIONS.has(entry.action)) adminChanges += 1;
      if (SECURITY_ACTIONS.has(entry.action)) securityEvents += 1;
    }
    return {
      totalRecorded: meta.total ?? 0,
      adminChangesOnPage: adminChanges,
      securityEventsOnPage: securityEvents
    };
  }, [logs, meta.total]);

  const visibleLogs = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return logs.filter((entry) => {
      // Skip presentation-level view filter if an explicit server action filter is selected
      if (!actionFilter) {
        if (activityView === "administrative" && ROUTINE_ACTIONS.has(entry.action)) {
          return false;
        }
        if (activityView === "security" && !SECURITY_ACTIONS.has(entry.action)) {
          return false;
        }
      }

      if (query) {
        const actorName = formatActorName(entry.actorId).toLowerCase();
        const actorEmail = String(entry.actorId?.email || "").toLowerCase();
        const affected = formatAffectedTarget(entry).toLowerCase();
        if (
          !actorName.includes(query) &&
          !actorEmail.includes(query) &&
          !affected.includes(query)
        ) {
          return false;
        }
      }

      if (fromMs !== null || toMs !== null) {
        const entryMs = entry.timestamp ? new Date(entry.timestamp).getTime() : NaN;
        if (Number.isNaN(entryMs)) return false;
        if (fromMs !== null && entryMs < fromMs) return false;
        if (toMs !== null && entryMs > toMs) return false;
      }

      return true;
    });
  }, [logs, activityView, actionFilter, searchTerm, fromDate, toDate]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const resetFilters = () => {
    setActivityView("administrative");
    setActionFilter("");
    setEntityTypeFilter("");
    setSearchTerm("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  return (
    <div className="mp-stack">
      <section className="mp-summary-grid" aria-label="Activity summary">
        <div className="mp-card mp-summary-card">
          <span className="text-secondary mp-summary-label">Total Recorded Events</span>
          <strong className="mp-summary-value">{summaryCounts.totalRecorded}</strong>
        </div>
        <div className="mp-card mp-summary-card">
          <span className="text-secondary mp-summary-label">
            Administrative Changes (This Page)
          </span>
          <strong className="mp-summary-value">{summaryCounts.adminChangesOnPage}</strong>
        </div>
        <div className="mp-card mp-summary-card">
          <span className="text-secondary mp-summary-label">Security Events (This Page)</span>
          <strong className="mp-summary-value">{summaryCounts.securityEventsOnPage}</strong>
        </div>
      </section>

      <section className="mp-card" aria-labelledby="audit-logs-heading">
        <div className="mp-table-header-row">
          <div>
            <h2 id="audit-logs-heading" className="mp-page-title">
              Administrative Activity
            </h2>
            <p className="text-secondary" style={{ margin: 0 }}>
              Key account, role, and security changes across MarketPulse.
            </p>
          </div>
          <button
            type="button"
            className="mp-btn"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>{showAdvanced ? "Hide Advanced Filters" : "Advanced Filters"}</span>
          </button>
        </div>

        <div className="mp-form-inline" role="search" aria-label="Filter activities">
          <div className="mp-field">
            <label htmlFor="audit-activity-view" className="mp-label">
              Activity Type
            </label>
            <select
              id="audit-activity-view"
              className="mp-input"
              value={activityView}
              onChange={(e) => setActivityView(e.target.value)}
            >
              <option value="administrative">Administrative &amp; Key Changes</option>
              <option value="security">Security Activities</option>
              <option value="all">All Recorded Activities</option>
            </select>
          </div>

          <div className="mp-field">
            <label htmlFor="audit-search-user" className="mp-label">
              Search User
            </label>
            <input
              id="audit-search-user"
              type="search"
              className="mp-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Name or email on this page..."
            />
          </div>

          <div className="mp-field">
            <label htmlFor="audit-from-date" className="mp-label">
              From Date
            </label>
            <input
              id="audit-from-date"
              type="date"
              className="mp-input"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>

          <div className="mp-field">
            <label htmlFor="audit-to-date" className="mp-label">
              To Date
            </label>
            <input
              id="audit-to-date"
              type="date"
              className="mp-input"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>

          <button type="button" className="mp-btn" onClick={resetFilters}>
            Reset
          </button>
        </div>

        {showAdvanced && (
          <div className="mp-advanced-filters">
            <div className="mp-field">
              <label htmlFor="audit-action-filter" className="mp-label">
                Specific Action (server filter)
              </label>
              <select
                id="audit-action-filter"
                className="mp-input"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All actions</option>
                {ACTION_OPTIONS.map((act) => (
                  <option key={act} value={act}>
                    {formatActivityTitle(act)} ({act})
                  </option>
                ))}
              </select>
            </div>

            <div className="mp-field">
              <label htmlFor="audit-entity-filter" className="mp-label">
                Entity Type (server filter)
              </label>
              <select
                id="audit-entity-filter"
                className="mp-input"
                value={entityTypeFilter}
                onChange={(e) => {
                  setEntityTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All entity types</option>
                {ENTITY_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {loading && <LoadingState message="Loading activity history..." />}

      {!loading && error && <ErrorState message={error} onRetry={loadLogs} />}

      {!loading && !error && (
        <section className="mp-card" aria-labelledby="audit-table-heading">
          <div className="mp-table-header-row">
            <h3 id="audit-table-heading" className="mp-section-title" style={{ margin: 0 }}>
              Activity History (Showing {visibleLogs.length} of {meta.total} total)
            </h3>
            <div className="mp-pagination">
              <button
                type="button"
                className="mp-btn"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span className="text-secondary" style={{ fontSize: "0.875rem" }}>
                Page {meta.page} of {meta.totalPages}
              </span>
              <button
                type="button"
                className="mp-btn"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>

          {visibleLogs.length === 0 ? (
            <div className="mp-state-box" role="status">
              <p style={{ margin: 0 }}>
                No matching activities found. Try switching to All Recorded Activities or adjusting
                your filters.
              </p>
            </div>
          ) : (
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Activity</th>
                    <th>Actor</th>
                    <th>Affected User / Entity</th>
                    <th>Date &amp; Time</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLogs.map((entry) => {
                    const id = String(entry._id);
                    const isExpanded = expandedIds.has(id);
                    const title = formatActivityTitle(entry.action);
                    const safeBefore = redactForDisplay(entry.before);
                    const safeAfter = redactForDisplay(entry.after);

                    return (
                      <Fragment key={id}>
                        <tr>
                          <td>
                            <strong>{title}</strong>
                          </td>
                          <td>{formatActorName(entry.actorId)}</td>
                          <td>{formatAffectedTarget(entry)}</td>
                          <td>{formatTimestamp(entry.timestamp)}</td>
                          <td>
                            <button
                              type="button"
                              className="mp-btn"
                              aria-expanded={isExpanded}
                              aria-label={`${isExpanded ? "Hide" : "Show"} details for ${title}`}
                              onClick={() => toggleExpand(id)}
                            >
                              {isExpanded ? (
                                <ChevronDown size={14} aria-hidden="true" />
                              ) : (
                                <ChevronRight size={14} aria-hidden="true" />
                              )}
                              <span>{isExpanded ? "Hide" : "Details"}</span>
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="mp-audit-detail-row">
                            <td colSpan={5}>
                              <div className="mp-audit-detail-grid">
                                <div>
                                  <strong>Full Timestamp (UTC)</strong>
                                  <p className="mp-code-block" style={{ margin: "0.25rem 0 0" }}>
                                    {entry.timestamp
                                      ? new Date(entry.timestamp).toISOString()
                                      : "—"}
                                  </p>
                                </div>
                                <div>
                                  <strong>Entity</strong>
                                  <p className="mp-code-block" style={{ margin: "0.25rem 0 0" }}>
                                    {entry.entityType || "—"}
                                    {entry.entityId ? ` (${String(entry.entityId)})` : ""}
                                  </p>
                                </div>
                                <div>
                                  <strong>Request ID</strong>
                                  <p className="mp-code-block" style={{ margin: "0.25rem 0 0" }}>
                                    {entry.requestId || "unknown"}
                                  </p>
                                </div>
                                <div>
                                  <strong>Before</strong>
                                  <pre className="mp-pre-json">
                                    {safeBefore ? JSON.stringify(safeBefore, null, 2) : "null"}
                                  </pre>
                                </div>
                                <div>
                                  <strong>After</strong>
                                  <pre className="mp-pre-json">
                                    {safeAfter ? JSON.stringify(safeAfter, null, 2) : "null"}
                                  </pre>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
