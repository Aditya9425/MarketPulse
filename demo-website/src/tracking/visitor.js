export const VISITOR_ID_KEY = "aurelia_visitor_id";

function generateId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getVisitorId() {
  try {
    return window.localStorage.getItem(VISITOR_ID_KEY);
  } catch {
    return null;
  }
}

export function getOrCreateVisitorId() {
  const existing = getVisitorId();
  if (existing) {
    return existing;
  }
  const nextId = generateId("vis");
  try {
    window.localStorage.setItem(VISITOR_ID_KEY, nextId);
  } catch {
    // Fallback to in-memory ID when storage is restricted
  }
  return nextId;
}

export function clearVisitorId() {
  try {
    window.localStorage.removeItem(VISITOR_ID_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function createEphemeralVisitorId() {
  return generateId("vis_eph");
}
