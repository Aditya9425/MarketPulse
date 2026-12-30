import { env } from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";
import { isValidOrigin } from "./demoHandoffTicket.model.js";

function resolveAllowedOrigin(allowedOriginSource) {
  const raw =
    typeof allowedOriginSource === "function" ? allowedOriginSource() : allowedOriginSource;
  if (typeof raw !== "string" || !isValidOrigin(raw)) {
    return null;
  }
  return raw;
}

/**
 * Strictly enforce exact Origin (or Referer fallback when Origin is absent)
 * matching a single validated http(s) origin with no wildcards, no substrings,
 * no "null" origin, and no paths/queries/fragments.
 *
 * Missing both Origin and Referer fails closed with 403 DEMO_ORIGIN_DENIED.
 *
 * @param {string | (() => string)} [allowedOriginSource]
 * @returns {import("express").RequestHandler}
 */
export function requireDemoOrigin(allowedOriginSource = () => env.CLIENT_URL) {
  return (req, _res, next) => {
    const allowedOrigin = resolveAllowedOrigin(allowedOriginSource);
    if (!allowedOrigin) {
      return next(
        new ApiError(403, "DEMO_ORIGIN_DENIED", "Configured demo origin is invalid or missing")
      );
    }

    const originHeader = req.get("origin");
    if (originHeader !== undefined) {
      if (
        typeof originHeader !== "string" ||
        originHeader === "null" ||
        !isValidOrigin(originHeader) ||
        originHeader !== allowedOrigin
      ) {
        return next(new ApiError(403, "DEMO_ORIGIN_DENIED", "Demo origin is not allowed"));
      }
      return next();
    }

    const refererHeader = req.get("referer");
    if (refererHeader !== undefined && typeof refererHeader === "string" && refererHeader.trim()) {
      try {
        const refererOrigin = new URL(refererHeader).origin;
        if (
          refererOrigin === "null" ||
          !isValidOrigin(refererOrigin) ||
          refererOrigin !== allowedOrigin
        ) {
          return next(
            new ApiError(403, "DEMO_ORIGIN_DENIED", "Demo referer origin is not allowed")
          );
        }
        return next();
      } catch {
        return next(new ApiError(403, "DEMO_ORIGIN_DENIED", "Invalid demo referer header"));
      }
    }

    return next(new ApiError(403, "DEMO_ORIGIN_DENIED", "Origin or Referer header is required"));
  };
}
