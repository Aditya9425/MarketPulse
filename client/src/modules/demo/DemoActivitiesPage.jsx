import { useCallback, useEffect, useState } from "react";
import { Activity as ActivityIcon, Lock, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { formatBusinessDateTime } from "../campaigns/campaignDates.js";
import { ACTIVITY_EVENT_META } from "../companies/CompanyActivityTimeline.jsx";
import { listDemoActivities, listDemoCompanies } from "./demo.service.js";

export function DemoActivitiesPage() {
  const [activities, setActivities] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [companyId, setCompanyId] = useState("");
  const [eventType, setEventType] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    listDemoCompanies({ limit: 100, archived: "false", sortBy: "name", sortOrder: "asc" })
      .then((res) => {
        if (active) setCompanies(res.companies);
      })
      .catch(() => {
        if (active) setCompanies([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchActivities = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listDemoActivities({
        page,
        limit: 20,
        companyId,
        eventType
      });
      setActivities(result.activities);
      setMeta(result.meta);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, companyId, eventType]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  const handleReset = () => {
    setCompanyId("");
    setEventType("");
    setPage(1);
  };

  return (
    <div className="mp-stack">
      <div className="mp-demo-section-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <h2 className="mp-page-title" style={{ margin: 0 }}>
              Website Activities
            </h2>
            <span className="mp-demo-readonly-tag">
              <Lock size={11} aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="text-secondary mp-text-sm" style={{ margin: "4px 0 0" }}>
            Pre-scored fictional Aurelia ERP browsing and engagement events in the demo dataset.
          </p>
        </div>
      </div>

      <section className="mp-card" aria-label="Activity filters">
        <div className="mp-form-inline">
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-act-company">
              Company
            </label>
            <select
              id="demo-act-company"
              className="mp-select"
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All demo companies</option>
              {companies.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mp-field">
            <label className="mp-label" htmlFor="demo-act-event">
              Event Type
            </label>
            <select
              id="demo-act-event"
              className="mp-select"
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All event types</option>
              {Object.entries(ACTIVITY_EVENT_META).map(([key, info]) => (
                <option key={key} value={key}>
                  {info.label}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="mp-btn" onClick={handleReset}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={fetchActivities} />}

      <section className="mp-card" aria-label="Demo activities list">
        {loading ? (
          <LoadingState message="Loading demo activities..." />
        ) : activities.length === 0 ? (
          <div className="mp-empty-state" role="status">
            <ActivityIcon size={24} className="text-secondary" aria-hidden="true" />
            <p className="text-secondary">No demo activities match your filters.</p>
          </div>
        ) : (
          <>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Company</th>
                    <th>Page</th>
                    <th>Points</th>
                    <th>Status</th>
                    <th>Occurred At</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((item) => {
                    const info = ACTIVITY_EVENT_META[item.eventType] || { label: item.eventType };
                    return (
                      <tr key={item.eventId || item._id}>
                        <td>
                          <strong>{info.label}</strong>
                        </td>
                        <td>
                          {item.companyId?._id ? (
                            <Link to={`/demo/companies/${item.companyId._id}`} className="mp-link">
                              {item.companyId.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          <code className="mp-code-cell">{item.page || "/"}</code>
                        </td>
                        <td>
                          <span className="mp-badge">+{item.pointsAwarded ?? 0}</span>
                        </td>
                        <td>
                          <span className="mp-badge">{item.processingStatus}</span>
                        </td>
                        <td>{formatBusinessDateTime(item.occurredAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div
              className="mp-table-header-row"
              style={{ marginTop: "var(--space-4)", marginBottom: 0 }}
            >
              <span className="text-secondary mp-text-sm">
                Page {meta.page} of {meta.totalPages || 1} ({meta.total || 0} total)
              </span>
              <div className="mp-pagination">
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
                  disabled={meta.page >= (meta.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
