import { getApiBaseUrl } from "../services/trackingApi.js";

export const AURELIA_DEMO_STORAGE_KEY = "aurelia_demo_context";
export const DEMO_HANDOFF_AUDIENCE = "aurelia-erp";
const DEMO_TICKET_HASH_REGEX = /^#demoTicket=([a-f0-9]{64})$/;
const DEV_FALLBACK_CLIENT_URL = import.meta.env?.DEV ? "http://localhost:5173" : null;

function resolveAllowedClientOrigin({
  configuredClientUrl = import.meta.env?.VITE_CLIENT_URL,
  isProd = Boolean(import.meta.env?.PROD)
} = {}) {
  if (configuredClientUrl && typeof configuredClientUrl === "string") {
    try {
      const parsed = new URL(configuredClientUrl);
      if (parsed.protocol === "https:" || (!isProd && parsed.protocol === "http:")) {
        return parsed.origin;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (isProd) {
    return null;
  }

  return DEV_FALLBACK_CLIENT_URL;
}

function getSafeClientFallbackUrl(options = {}) {
  const origin = resolveAllowedClientOrigin(options);
  return origin ? `${origin}/demo` : "/";
}

/**
 * Validate that a return URL uses strictly the allowed MarketPulse client origin
 * (`https://` in production via required `VITE_CLIENT_URL`; `http://localhost:5173`
 * only in local development). Never silently accepts arbitrary origins.
 */
export function sanitizeReturnUrl(value, options = {}) {
  const allowedOrigin = resolveAllowedClientOrigin(options);
  const fallback = allowedOrigin ? `${allowedOrigin}/demo` : "/";
  if (!allowedOrigin || !value || typeof value !== "string") {
    return fallback;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return fallback;
    }
    if (parsed.origin !== allowedOrigin) {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

/**
 * Read a `#demoTicket=<64-hex>` fragment from the current URL and strip the
 * fragment immediately using `history.replaceState()` so it never stays in the
 * address bar, browser history, referrer headers, or logs.
 *
 * Strictly ignores query-parameter tickets (`?demoTicket=...`).
 *
 * @returns {{ ticket: string | null, hadFragment: boolean, malformed: boolean }}
 */
export function extractAndStripDemoTicket() {
  if (typeof window === "undefined") {
    return { ticket: null, hadFragment: false, malformed: false };
  }

  const hash = window.location.hash || "";
  if (!hash.startsWith("#demoTicket=")) {
    return { ticket: null, hadFragment: false, malformed: false };
  }

  // Remove the fragment immediately before any async work or logging.
  const cleanUrl = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, "", cleanUrl);

  const match = DEMO_TICKET_HASH_REGEX.exec(hash);
  if (!match) {
    return { ticket: null, hadFragment: true, malformed: true };
  }

  return { ticket: match[1], hadFragment: true, malformed: false };
}

export function isDemoContextActive(context, nowMs = Date.now()) {
  if (!context || context.active !== true || !context.expiresAt) {
    return false;
  }
  const expiresMs = new Date(context.expiresAt).getTime();
  return !Number.isNaN(expiresMs) && expiresMs > nowMs;
}

/**
 * Read tab-scoped demo context from `sessionStorage` (never `localStorage`,
 * so unrelated public visitor tabs never inherit demo mode).
 */
export function readDemoContext() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(AURELIA_DEMO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.active !== true) {
      return null;
    }
    return {
      active: true,
      mode: "read_only",
      audience: DEMO_HANDOFF_AUDIENCE,
      expiresAt: parsed.expiresAt,
      returnUrl: sanitizeReturnUrl(parsed.returnUrl)
    };
  } catch {
    return null;
  }
}

export function saveDemoContext(context) {
  if (typeof window === "undefined") return null;
  const sanitized = {
    active: true,
    mode: "read_only",
    audience: DEMO_HANDOFF_AUDIENCE,
    expiresAt: context.expiresAt,
    returnUrl: sanitizeReturnUrl(context.returnUrl)
  };
  try {
    window.sessionStorage.setItem(AURELIA_DEMO_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage errors (state still works in memory for this view).
  }
  return sanitized;
}

export function clearDemoContext() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(AURELIA_DEMO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getDemoEntryReturnUrl() {
  return getSafeClientFallbackUrl();
}

/**
 * Exchange a single-use handoff ticket via MarketPulse's demo handoff endpoint.
 * Uses `credentials: "omit"` so no production cookies can ever cross over.
 */
export async function exchangeDemoHandoffTicket(ticket, { signal } = {}) {
  const apiBase = getApiBaseUrl();
  const response = await fetch(`${apiBase}/demo/handoff/exchange`, {
    method: "POST",
    credentials: "omit",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ticket,
      audience: DEMO_HANDOFF_AUDIENCE
    }),
    signal
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    ok: response.ok,
    status: response.status,
    data: body?.data || null,
    error: body?.error || null
  };
}
