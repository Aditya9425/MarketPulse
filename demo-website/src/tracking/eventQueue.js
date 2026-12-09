import { postTrackingEvent } from "../services/trackingApi.js";

export const EVENT_QUEUE_KEY = "aurelia_event_queue";
const MAX_QUEUE_SIZE = 50;
const MAX_INLINE_RETRY_DELAY_MS = 60_000;
const MAX_ATTEMPTS_PER_FLUSH = 3;
const BASE_BACKOFF_MS = 1000;

let flushGeneration = 0;
let isFlushing = false;
let activeAbortController = null;
let pendingTimerId = null;
const diagnostics = [];

function recordDiagnostic(entry) {
  diagnostics.push({ ...entry, at: new Date().toISOString() });
  if (diagnostics.length > 20) {
    diagnostics.shift();
  }
}

export function getDiagnostics() {
  return [...diagnostics];
}

export function readQueue() {
  try {
    const raw = window.localStorage.getItem(EVENT_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items) {
  try {
    window.localStorage.setItem(EVENT_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export function enqueueEvent(event) {
  const queue = readQueue();
  queue.push({ event, attempts: 0, nextAttemptAt: 0 });
  while (queue.length > MAX_QUEUE_SIZE) {
    queue.shift();
  }
  writeQueue(queue);
}

function removeHeadEvent(eventId) {
  const queue = readQueue();
  const next = queue.filter((item) => item?.event?.eventId !== eventId);
  writeQueue(next);
}

function updateQueuedEvent(eventId, updater) {
  const queue = readQueue();
  const next = queue.map((item) => (item?.event?.eventId === eventId ? updater(item) : item));
  writeQueue(next);
}

function sleepWithCancellation(ms, expectedGeneration) {
  return new Promise((resolve) => {
    pendingTimerId = setTimeout(() => {
      pendingTimerId = null;
      resolve(flushGeneration === expectedGeneration);
    }, ms);
  });
}

/**
 * Flush queued browsing events in order, preserving eventId across retries.
 * Rechecks consent before every transmission and retry.
 */
export async function flushQueue({ isConsentGranted, onEventAccepted } = {}) {
  if (isFlushing) return;
  if (typeof isConsentGranted === "function" && !isConsentGranted()) return;

  const myGeneration = flushGeneration;
  isFlushing = true;

  try {
    while (flushGeneration === myGeneration) {
      if (typeof isConsentGranted === "function" && !isConsentGranted()) {
        break;
      }

      const queue = readQueue();
      if (queue.length === 0) break;

      const head = queue[0];
      const now = Date.now();
      if (head.nextAttemptAt && head.nextAttemptAt > now) {
        const waitMs = head.nextAttemptAt - now;
        if (waitMs > MAX_INLINE_RETRY_DELAY_MS) {
          // Defer unusually long Retry-After delays to a later flush
          break;
        }
        const shouldContinue = await sleepWithCancellation(waitMs, myGeneration);
        if (!shouldContinue) break;
        continue;
      }

      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      activeAbortController = controller;

      let result;
      try {
        result = await postTrackingEvent(head.event, {
          signal: controller?.signal
        });
      } catch (error) {
        activeAbortController = null;
        if (error?.name === "AbortError" || flushGeneration !== myGeneration) {
          break;
        }

        const nextAttempts = (head.attempts || 0) + 1;
        const backoffMs = BASE_BACKOFF_MS * 2 ** (nextAttempts - 1);
        updateQueuedEvent(head.event.eventId, (item) => ({
          ...item,
          attempts: nextAttempts,
          nextAttemptAt: Date.now() + backoffMs
        }));

        if (nextAttempts >= MAX_ATTEMPTS_PER_FLUSH) {
          break;
        }
        const shouldContinue = await sleepWithCancellation(backoffMs, myGeneration);
        if (!shouldContinue) break;
        continue;
      } finally {
        if (activeAbortController === controller) {
          activeAbortController = null;
        }
      }

      if (flushGeneration !== myGeneration) {
        break;
      }

      if (result.ok) {
        removeHeadEvent(head.event.eventId);
        onEventAccepted?.(head.event);
        continue;
      }

      if (result.status === 429) {
        const nextAttempts = (head.attempts || 0) + 1;
        const fallbackBackoff = BASE_BACKOFF_MS * 2 ** (nextAttempts - 1);
        const delayMs =
          typeof result.retryAfterMs === "number"
            ? Math.max(1000, result.retryAfterMs)
            : fallbackBackoff;

        updateQueuedEvent(head.event.eventId, (item) => ({
          ...item,
          attempts: nextAttempts,
          nextAttemptAt: Date.now() + delayMs
        }));

        if (delayMs > MAX_INLINE_RETRY_DELAY_MS || nextAttempts >= MAX_ATTEMPTS_PER_FLUSH) {
          // Never retry earlier than Retry-After; defer long delays to a later flush
          break;
        }

        const shouldContinue = await sleepWithCancellation(delayMs, myGeneration);
        if (!shouldContinue) break;
        continue;
      }

      if (result.status >= 500) {
        const nextAttempts = (head.attempts || 0) + 1;
        const backoffMs = BASE_BACKOFF_MS * 2 ** (nextAttempts - 1);
        updateQueuedEvent(head.event.eventId, (item) => ({
          ...item,
          attempts: nextAttempts,
          nextAttemptAt: Date.now() + backoffMs
        }));

        if (nextAttempts >= MAX_ATTEMPTS_PER_FLUSH) {
          break;
        }
        const shouldContinue = await sleepWithCancellation(backoffMs, myGeneration);
        if (!shouldContinue) break;
        continue;
      }

      // Other 4xx (400, 403, 404, 413, 422): permanent failure -> drop and record diagnostic
      removeHeadEvent(head.event.eventId);
      recordDiagnostic({
        eventId: head.event.eventId,
        status: result.status,
        code: result.body?.error?.code || "CLIENT_REJECTED"
      });
    }
  } finally {
    isFlushing = false;
  }
}

/**
 * Immediately shut down queue processing, abort any in-flight browsing request,
 * cancel pending retry timers, and purge all queued browsing events.
 */
export function shutdownAndClearQueue() {
  flushGeneration += 1;

  if (pendingTimerId !== null) {
    clearTimeout(pendingTimerId);
    pendingTimerId = null;
  }

  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  try {
    window.localStorage.removeItem(EVENT_QUEUE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function resetQueueDiagnosticsForTest() {
  diagnostics.length = 0;
  isFlushing = false;
}
