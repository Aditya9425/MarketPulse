export function getApiBaseUrl() {
  const fallback = import.meta.env?.DEV ? "http://localhost:5000/api/v1" : "/api/v1";
  const raw = import.meta.env?.VITE_API_URL || fallback;
  return String(raw).replace(/\/+$/, "");
}

function buildTrackingHeaders() {
  const headers = {
    "Content-Type": "application/json"
  };
  const siteKey = import.meta.env?.VITE_TRACKING_SITE_KEY;
  if (siteKey) {
    headers["X-MarketPulse-Site-Key"] = String(siteKey);
  }
  return headers;
}

/**
 * Parse HTTP Retry-After header (integer seconds or HTTP-date) into milliseconds.
 * Enforces a minimum delay of 1000 ms and never returns less than the server-requested delay.
 * @param {string | null | undefined} headerValue
 * @param {number} [nowMs]
 * @returns {number | null}
 */
export function parseRetryAfterMs(headerValue, nowMs = Date.now()) {
  if (!headerValue || typeof headerValue !== "string") {
    return null;
  }

  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Math.max(1000, seconds * 1000);
  }

  const targetMs = Date.parse(trimmed);
  if (!Number.isNaN(targetMs)) {
    return Math.max(1000, targetMs - nowMs);
  }

  return null;
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function postTrackingEvent(payload, { signal } = {}) {
  const apiBase = getApiBaseUrl();
  const response = await fetch(`${apiBase}/tracking/events`, {
    method: "POST",
    headers: buildTrackingHeaders(),
    body: JSON.stringify(payload),
    keepalive: true,
    signal
  });

  const body = await parseJsonSafe(response);
  const retryAfterMs =
    response.status === 429 ? parseRetryAfterMs(response.headers?.get?.("Retry-After")) : null;

  return {
    ok: response.ok,
    status: response.status,
    retryAfterMs,
    body
  };
}

export async function postEnquiry(payload, { signal } = {}) {
  const apiBase = getApiBaseUrl();
  const response = await fetch(`${apiBase}/tracking/enquiries`, {
    method: "POST",
    headers: buildTrackingHeaders(),
    body: JSON.stringify(payload),
    signal
  });

  const body = await parseJsonSafe(response);
  const retryAfterMs =
    response.status === 429 ? parseRetryAfterMs(response.headers?.get?.("Retry-After")) : null;
  return {
    ok: response.ok,
    status: response.status,
    retryAfterMs,
    body
  };
}
