import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseRetryAfterMs } from "../src/services/trackingApi.js";
import {
  EVENT_QUEUE_KEY,
  flushQueue,
  getDiagnostics,
  readQueue,
  resetQueueDiagnosticsForTest,
  shutdownAndClearQueue
} from "../src/tracking/eventQueue.js";
import {
  HAS_PRIOR_SESSION_KEY,
  LAST_REPEAT_VISIT_KEY,
  SESSION_STORAGE_KEY,
  SESSION_TIMEOUT_MS,
  getOrCreateSession
} from "../src/tracking/session.js";
import {
  CONSENT_STORAGE_KEY,
  getConsentStatus,
  grantConsent,
  isConsentGranted,
  submitEnquiry,
  trackBrochureDownload,
  trackPageVisit,
  withdrawConsent
} from "../src/tracking/tracker.js";
import { VISITOR_ID_KEY, getVisitorId } from "../src/tracking/visitor.js";

describe("P5-04 Demo Website Tracking SDK", () => {
  beforeEach(() => {
    window.localStorage.clear();
    shutdownAndClearQueue();
    resetQueueDiagnosticsForTest();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    shutdownAndClearQueue();
  });

  it("blocks all browsing events and identifiers before tracking consent is granted", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    expect(getConsentStatus()).toBeNull();
    expect(isConsentGranted()).toBe(false);
    expect(trackPageVisit("/")).toBe(false);
    expect(trackBrochureDownload("/product")).toBe(false);

    expect(getVisitorId()).toBeNull();
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(readQueue()).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("initializes visitor/session on opt-in and tracks page visits & brochure downloads", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers(),
      json: async () => ({ success: true, data: { duplicate: false } })
    });

    grantConsent("/");
    expect(isConsentGranted()).toBe(true);
    expect(getVisitorId()).toMatch(/^vis_/);

    trackPageVisit("/product");
    trackPageVisit("/pricing");
    trackBrochureDownload("/pricing");

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(4);
    });

    const sentTypes = fetchSpy.mock.calls.map(([, init]) => JSON.parse(init.body).eventType);
    expect(sentTypes).toEqual([
      "homepage_visit",
      "product_page_visit",
      "pricing_page_visit",
      "brochure_download"
    ]);
    expect(readQueue()).toEqual([]);
  });

  it("reuses sessionId across tabs within 30m and updates aurelia_last_repeat_visit_at ONLY after 2xx", async () => {
    const t0 = 1_700_000_000_000;
    const s1 = getOrCreateSession(t0);
    const s2 = getOrCreateSession(t0 + 10 * 60 * 1000);

    expect(s1.isNewSession).toBe(true);
    expect(s1.repeatVisitCandidate).toBe(false);
    expect(s2.isNewSession).toBe(false);
    expect(s2.sessionId).toBe(s1.sessionId);

    // Expire session (> 30m) and verify repeated_visit candidate is generated
    const tExpired = t0 + SESSION_TIMEOUT_MS + 10 * 60 * 1000 + 1000;
    const s3 = getOrCreateSession(tExpired);
    expect(s3.isNewSession).toBe(true);
    expect(s3.repeatVisitCandidate).toBe(true);
    // Must NOT mark LAST_REPEAT_VISIT_KEY until backend accepts (2xx)
    expect(window.localStorage.getItem(LAST_REPEAT_VISIT_KEY)).toBeNull();

    // Now simulate grantConsent + expired session + failed 400 vs 201 acceptance
    window.localStorage.clear();
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "granted");
    window.localStorage.setItem(VISITOR_ID_KEY, "vis_existing_1234");
    window.localStorage.setItem(HAS_PRIOR_SESSION_KEY, "true");
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        sessionId: "ses_old_1234",
        startedAt: t0,
        lastActivityAt: Date.now() - SESSION_TIMEOUT_MS - 5000
      })
    );

    // First attempt returns 500 -> should NOT mark LAST_REPEAT_VISIT_KEY yet
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        headers: new Headers(),
        json: async () => ({ success: false })
      })
      .mockResolvedValue({
        ok: true,
        status: 201,
        headers: new Headers(),
        json: async () => ({ success: true })
      });

    trackPageVisit("/");
    await vi.waitFor(
      () => {
        expect(window.localStorage.getItem(LAST_REPEAT_VISIT_KEY)).not.toBeNull();
      },
      { timeout: 3000 }
    );

    // Both retries of repeated_visit used the exact same eventId
    const firstId = JSON.parse(fetchSpy.mock.calls[0][1].body).eventId;
    const retryId = JSON.parse(fetchSpy.mock.calls[1][1].body).eventId;
    expect(firstId).toBe(retryId);
  });

  it("aborts in-flight browsing requests, clears queue/identifiers, and halts retries on consent withdrawal", async () => {
    let capturedSignal = null;
    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      capturedSignal = init.signal;
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    });

    grantConsent("/");
    await vi.waitFor(() => {
      expect(capturedSignal).not.toBeNull();
    });
    expect(capturedSignal.aborted).toBe(false);

    withdrawConsent();

    expect(capturedSignal.aborted).toBe(true);
    expect(getConsentStatus()).toBe("denied");
    expect(getVisitorId()).toBeNull();
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(EVENT_QUEUE_KEY)).toBeNull();
    expect(trackPageVisit("/pricing")).toBe(false);
  });

  it("parses Retry-After (seconds & HTTP-date, >=1s) and defers long 429 delays without retrying early", async () => {
    expect(parseRetryAfterMs("0")).toBe(1000);
    expect(parseRetryAfterMs("12")).toBe(12000);
    const futureDate = new Date(1_700_000_030_000).toUTCString();
    expect(parseRetryAfterMs(futureDate, 1_700_000_000_000)).toBeGreaterThanOrEqual(29000);

    window.localStorage.setItem(CONSENT_STORAGE_KEY, "granted");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({ "Retry-After": "120" }),
      json: async () => ({ success: false })
    });

    trackPageVisit("/pricing");
    await vi.waitFor(() => {
      const queued = readQueue();
      expect(queued).toHaveLength(1);
      expect(queued[0].nextAttemptAt).toBeGreaterThan(Date.now() + 60_000);
    });

    // Calling flushQueue again before nextAttemptAt must not retry early
    await flushQueue({ isConsentGranted });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("drops permanent 4xx errors with diagnostics and submits contact enquiries independently of browsing consent", async () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "granted");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        headers: new Headers(),
        json: async () => ({ success: false, error: { code: "VALIDATION_ERROR" } })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: new Headers(),
        json: async () => ({ success: true, data: { eventId: "evt_enq_indep" } })
      });

    trackPageVisit("/");
    await vi.waitFor(() => {
      expect(getDiagnostics()).toHaveLength(1);
    });
    expect(readQueue()).toEqual([]);
    expect(getDiagnostics()[0].status).toBe(400);

    // Now withdraw browsing consent and verify Contact enquiry still submits with ephemeral IDs
    withdrawConsent();
    const enquiryRes = await submitEnquiry(
      {
        firstName: "Aarav",
        lastName: "Mehta",
        email: "aarav@zaveri.in",
        companyName: "Zaveri Jewels",
        message: "Demo request"
      },
      { eventId: "evt_enq_indep" }
    );

    expect(enquiryRes.ok).toBe(true);
    expect(isConsentGranted()).toBe(false);
    const sentEnquiry = JSON.parse(fetchSpy.mock.calls[1][1].body);
    expect(sentEnquiry.visitorId).toMatch(/^vis_eph_/);
    expect(sentEnquiry.sessionId).toMatch(/^ses_eph_/);
  });
});
