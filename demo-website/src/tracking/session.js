export const SESSION_STORAGE_KEY = "aurelia_session";
export const HAS_PRIOR_SESSION_KEY = "aurelia_has_prior_session";
export const LAST_REPEAT_VISIT_KEY = "aurelia_last_repeat_visit_at";

export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
export const REPEAT_VISIT_WINDOW_MS = 24 * 60 * 60 * 1000;

function generateSessionId(prefix = "ses") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function readStoredSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.sessionId !== "string" ||
      typeof parsed.lastActivityAt !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(sessionObj) {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Resolve or start a shared-tab browsing session in localStorage with a 30-minute sliding timeout.
 * A new tab within 30 minutes reuses the active sessionId and does NOT emit repeated_visit.
 */
export function getOrCreateSession(nowMs = Date.now()) {
  const existing = readStoredSession();
  if (existing && nowMs - existing.lastActivityAt <= SESSION_TIMEOUT_MS) {
    const updated = { ...existing, lastActivityAt: nowMs };
    writeStoredSession(updated);
    return {
      sessionId: updated.sessionId,
      isNewSession: false,
      repeatVisitCandidate: false
    };
  }

  let hasPriorSession = false;
  let lastRepeatAt = 0;
  try {
    hasPriorSession = window.localStorage.getItem(HAS_PRIOR_SESSION_KEY) === "true";
    lastRepeatAt = Number(window.localStorage.getItem(LAST_REPEAT_VISIT_KEY) || 0);
  } catch {
    hasPriorSession = false;
  }

  const nextSession = {
    sessionId: generateSessionId("ses"),
    startedAt: nowMs,
    lastActivityAt: nowMs
  };
  writeStoredSession(nextSession);

  try {
    window.localStorage.setItem(HAS_PRIOR_SESSION_KEY, "true");
  } catch {
    // Ignore storage errors
  }

  const repeatVisitCandidate =
    hasPriorSession && (!lastRepeatAt || nowMs - lastRepeatAt >= REPEAT_VISIT_WINDOW_MS);

  return {
    sessionId: nextSession.sessionId,
    isNewSession: true,
    repeatVisitCandidate
  };
}

/**
 * Mark repeated_visit timestamp ONLY after the backend returns 2xx for the repeated_visit event.
 */
export function markRepeatedVisitAccepted(timestampMs = Date.now()) {
  try {
    window.localStorage.setItem(LAST_REPEAT_VISIT_KEY, String(timestampMs));
  } catch {
    // Ignore storage errors
  }
}

export function clearSessionData() {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.localStorage.removeItem(HAS_PRIOR_SESSION_KEY);
    window.localStorage.removeItem(LAST_REPEAT_VISIT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function createEphemeralSessionId() {
  return generateSessionId("ses_eph");
}
