import crypto from "node:crypto";
import logger from "../config/logger.js";

/**
 * Attach a requestId and log structured HTTP request metadata without sensitive headers.
 */
export function requestLogger(req, res, next) {
  const incomingId = req.get("x-request-id");
  const requestId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();

  req.id = requestId;
  res.setHeader("X-Request-Id", requestId);

  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const logPayload = {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2))
    };

    if (res.statusCode >= 500) {
      logger.error(logPayload, "HTTP request failed");
    } else if (res.statusCode >= 400) {
      logger.warn(logPayload, "HTTP client error");
    } else {
      logger.info(logPayload, "HTTP request completed");
    }
  });

  next();
}
