import { useCallback, useEffect, useRef, useState } from "react";
import { Activity as ActivityIcon } from "lucide-react";
import { ErrorState } from "../../components/common/ErrorState.jsx";
import { LoadingState } from "../../components/common/LoadingState.jsx";
import { normalizeApiError } from "../../services/api.js";
import { listCompanyActivities } from "./companies.service.js";

export const ACTIVITY_EVENT_META = Object.freeze({
  homepage_visit: {
    label: "Homepage Visit",
    description: "Visitor opened the Aurelia ERP homepage."
  },
  product_page_visit: {
    label: "Product Page Visit",
    description: "Visitor viewed jewellery ERP product details."
  },
  pricing_page_visit: {
    label: "Pricing Page Visit",
    description: "Visitor reviewed ERP pricing tiers."
  },
  brochure_download: {
    label: "Brochure Download",
    description: "Visitor downloaded the product brochure."
  },
  contact_form_submission: {
    label: "Contact Form Submission",
    description: "Visitor submitted a demonstration enquiry."
  },
  repeated_visit: {
    label: "Repeated Visit",
    description: "Visitor returned to the website in a distinct session."
  }
});

const STATUS_LABELS = Object.freeze({
  pending_scoring: "Pending Scoring",
  scored: "Scored",
  scoring_failed: "Scoring Failed"
});

const DEFAULT_META = { page: 1, limit: 10, total: 0, totalPages: 1 };

export function CompanyActivityTimeline({ companyId, isArchived = false, refreshKey = 0 }) {
  const [activities, setActivities] = useState([]);
  const [meta, setMeta] = useState(DEFAULT_META);
  const [page, setPage] = useState(1);
  const [eventType, setEventType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    setPage(1);
    setEventType("");
  }, [companyId]);

  const fetchActivities = useCallback(async () => {
    if (!companyId || isArchived) return;

    abortControllerRef.current?.abort();
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    abortControllerRef.current = controller;
    const requestSeq = ++requestSeqRef.current;

    setLoading(true);
    setError("");
    try {
      const result = await listCompanyActivities(
        companyId,
        {
          page,
          limit: DEFAULT_META.limit,
          eventType
        },
        { signal: controller?.signal }
      );
      if (requestSeq !== requestSeqRef.current || controller?.signal?.aborted) {
        return;
      }
      setActivities(result.activities || []);
      setMeta(result.meta || DEFAULT_META);
    } catch (err) {
      if (
        requestSeq !== requestSeqRef.current ||
        controller?.signal?.aborted ||
        err?.name === "AbortError" ||
        err?.code === "ERR_CANCELED"
      ) {
        return;
      }
      setError(normalizeApiError(err).message);
    } finally {
      if (requestSeq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [companyId, isArchived, page, eventType, refreshKey]);

  useEffect(() => {
    fetchActivities();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchActivities]);

  const handleFilterChange = (event) => {
    setEventType(event.target.value);
    setPage(1);
  };

  return (
    <section className="mp-card" aria-label="Activity timeline">
      <div className="mp-card-header">
        <div className="mp-row-actions">
          <ActivityIcon size={16} aria-hidden="true" />
          <h3 className="mp-card-title">
            Website Activity Timeline ({isArchived ? 0 : meta.total})
          </h3>
        </div>

        {!isArchived && (
          <div className="mp-field" style={{ minWidth: "12rem" }}>
            <label className="mp-sr-only" htmlFor="activity-event-filter">
              Filter by event type
            </label>
            <select
              id="activity-event-filter"
              aria-label="Filter by event type"
              className="mp-select"
              value={eventType}
              onChange={handleFilterChange}
            >
              <option value="">All event types</option>
              {Object.entries(ACTIVITY_EVENT_META).map(([key, info]) => (
                <option key={key} value={key}>
                  {info.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {isArchived ? (
        <p className="mp-text-muted">Activity timeline is unavailable for archived companies.</p>
      ) : loading ? (
        <LoadingState message="Loading website activities..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchActivities} />
      ) : activities.length === 0 ? (
        <p className="mp-text-muted">
          {eventType
            ? "No website activities match the selected event filter."
            : "No tracked website activities for this company yet."}
        </p>
      ) : (
        <>
          <ul
            className="mp-stack"
            style={{ marginTop: "var(--space-2)", paddingLeft: 0, listStyle: "none" }}
          >
            {activities.map((item) => {
              const info = ACTIVITY_EVENT_META[item.eventType] || {
                label: item.eventType,
                description: "Website activity recorded."
              };
              const statusLabel = STATUS_LABELS[item.processingStatus] || item.processingStatus;

              return (
                <li
                  key={item.eventId || item._id}
                  style={{
                    paddingTop: "var(--space-2)",
                    borderTop: "1px solid var(--border-color)"
                  }}
                >
                  <div className="mp-card-header">
                    <strong>{info.label}</strong>
                    <span className="mp-badge">{statusLabel}</span>
                  </div>
                  <p className="mp-text-muted mp-text-sm">{info.description}</p>
                  <p className="mp-text-muted mp-text-sm">
                    Page: <code>{item.page}</code> ·{" "}
                    {item.occurredAt ? new Date(item.occurredAt).toLocaleString() : "—"}
                    {typeof item.metadata?.brochure === "string" && item.metadata.brochure
                      ? ` · Brochure: ${item.metadata.brochure}`
                      : ""}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="mp-table-footer" style={{ marginTop: "var(--space-3)" }}>
            <span className="mp-text-muted mp-text-sm">
              Page {meta.page} of {meta.totalPages} ({meta.total} total)
            </span>
            <div className="mp-row-actions">
              <button
                type="button"
                className="mp-btn mp-btn-sm"
                disabled={loading || meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="mp-btn mp-btn-sm"
                disabled={loading || meta.page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
