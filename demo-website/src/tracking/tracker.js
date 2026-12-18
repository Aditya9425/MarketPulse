import { postEnquiry } from "../services/trackingApi.js";
import { enqueueEvent, flushQueue, getDiagnostics, shutdownAndClearQueue } from "./eventQueue.js";
import {
  clearSessionData,
  createEphemeralSessionId,
  getOrCreateSession,
  markRepeatedVisitAccepted
} from "./session.js";
import {
  clearVisitorId,
  createEphemeralVisitorId,
  getOrCreateVisitorId,
  getVisitorId
} from "./visitor.js";

export const CONSENT_STORAGE_KEY = "aurelia_tracking_consent";

const ROUTE_EVENT_MAP = Object.freeze({
  "/": "homepage_visit",
  "/product": "product_page_visit",
  "/pricing": "pricing_page_visit"
});

function generateEventId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `evt_${crypto.randomUUID()}`;
  }
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getConsentStatus() {
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === "granted" || val === "denied") {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function isConsentGranted() {
  return getConsentStatus() === "granted";
}

function handleAcceptedEvent(event) {
  if (event?.eventType === "repeated_visit") {
    markRepeatedVisitAccepted(Date.now());
  }
}

function buildBrowsingEvent({ eventType, page, metadata = {} }) {
  const visitorId = getOrCreateVisitorId();
  const session = getOrCreateSession(Date.now());

  const events = [];
  if (session.repeatVisitCandidate) {
    events.push({
      eventId: generateEventId(),
      visitorId,
      sessionId: session.sessionId,
      eventType: "repeated_visit",
      page,
      occurredAt: new Date().toISOString(),
      metadata: { sourcePage: page }
    });
  }

  events.push({
    eventId: generateEventId(),
    visitorId,
    sessionId: session.sessionId,
    eventType,
    page,
    occurredAt: new Date().toISOString(),
    metadata
  });

  return events;
}

function enqueueAndFlush(events) {
  if (!isConsentGranted()) return;
  for (const event of events) {
    enqueueEvent(event);
  }
  void flushQueue({
    isConsentGranted,
    onEventAccepted: handleAcceptedEvent
  });
}

export function trackPageVisit(pathname) {
  if (!isConsentGranted()) return false;
  const eventType = ROUTE_EVENT_MAP[pathname];
  if (!eventType) return false;

  const events = buildBrowsingEvent({
    eventType,
    page: pathname,
    metadata: { route: pathname }
  });
  enqueueAndFlush(events);
  return true;
}

export function trackBrochureDownload(sourcePage = "/product") {
  if (!isConsentGranted()) return false;

  const events = buildBrowsingEvent({
    eventType: "brochure_download",
    page: sourcePage,
    metadata: {
      brochure: "aurelia-erp-brochure.pdf",
      sourcePage
    }
  });
  enqueueAndFlush(events);
  return true;
}

export function grantConsent(currentPathname = null) {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "granted");
  } catch {
    // Ignore storage errors
  }
  getOrCreateVisitorId();
  getOrCreateSession(Date.now());
  if (currentPathname) {
    trackPageVisit(currentPathname);
  }
}

export function withdrawConsent() {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "denied");
  } catch {
    // Ignore storage errors
  }
  shutdownAndClearQueue();
  clearVisitorId();
  clearSessionData();
}

/**
 * Submit a contact enquiry independently of non-essential browsing consent.
 * Never grants browsing consent or modifies consent state.
 */
export async function submitEnquiry(
  formData,
  { eventId = generateEventId(), turnstileToken = "", signal } = {}
) {
  let visitorId;
  let sessionId;

  if (isConsentGranted()) {
    visitorId = getVisitorId() || getOrCreateVisitorId();
    sessionId = getOrCreateSession(Date.now()).sessionId;
  } else {
    visitorId = createEphemeralVisitorId();
    sessionId = createEphemeralSessionId();
  }

  const payload = {
    eventId,
    visitorId,
    sessionId,
    occurredAt: new Date().toISOString(),
    firstName: formData.firstName,
    lastName: formData.lastName,
    email: formData.email,
    phone: formData.phone || "",
    designation: formData.designation || "",
    companyName: formData.companyName,
    companyWebsite: formData.companyWebsite || "",
    message: formData.message,
    ...(turnstileToken ? { turnstileToken } : {})
  };

  return postEnquiry(payload, { signal });
}

export function getTrackingDiagnostics() {
  return getDiagnostics();
}
