import ApiError from "../../utils/ApiError.js";

/**
 * Explicit default-deny allowlist of D-04 read-only demo data actions.
 * Kept separate from D-03b's `DEMO_ACTIONS` so existing D-03b policy contracts remain unchanged.
 * Never imports production ROLES, ROLE_PERMISSIONS, ownership.service, or DemoUser.
 */
export const DEMO_DATA_ACTIONS = Object.freeze({
  ANALYTICS_OVERVIEW: "demo:data:analytics:overview",
  ANALYTICS_CHARTS: "demo:data:analytics:charts",
  COMPANIES_LIST: "demo:data:companies:list",
  COMPANIES_READ: "demo:data:companies:read",
  COMPANIES_ACTIVITIES: "demo:data:companies:activities",
  COMPANIES_CAMPAIGNS: "demo:data:companies:campaigns",
  CONTACTS_LIST: "demo:data:contacts:list",
  CONTACTS_READ: "demo:data:contacts:read",
  LEADS_LIST: "demo:data:leads:list",
  LEADS_READ: "demo:data:leads:read",
  CAMPAIGNS_LIST: "demo:data:campaigns:list",
  CAMPAIGNS_READ: "demo:data:campaigns:read",
  CAMPAIGNS_AUDIENCE: "demo:data:campaigns:audience",
  CAMPAIGNS_ANALYTICS: "demo:data:campaigns:analytics",
  ACTIVITIES_LIST: "demo:data:activities:list",
  ENQUIRIES_LIST: "demo:data:enquiries:list",
  ENQUIRIES_READ: "demo:data:enquiries:read"
});

const ALLOWED_DEMO_DATA_ACTIONS = new Set(Object.values(DEMO_DATA_ACTIONS));
const READ_ONLY_METHODS = new Set(["GET", "HEAD"]);

/**
 * Reject any non-read-only HTTP method under `/api/v1/demo/data/*` with 403 DEMO_READ_ONLY.
 * Applied after `authenticateDemoSession` so unauthenticated callers still receive 401.
 *
 * @type {import("express").RequestHandler}
 */
export function enforceDemoReadOnlyMethod(req, _res, next) {
  if (!READ_ONLY_METHODS.has(req.method)) {
    return next(
      new ApiError(403, "DEMO_READ_ONLY", "Demo workspace is read-only; mutations are not allowed")
    );
  }
  return next();
}

/**
 * Enforce fail-closed, default-deny authorization for D-04 demo data read endpoints.
 * - Rejects unknown/un-allowlisted actions.
 * - Rejects any non-GET/HEAD method.
 * - Rejects if a production `req.user` principal is present.
 * - Requires `req.demoSession` with `principalType === "demo"`.
 *
 * @param {string} action
 * @returns {import("express").RequestHandler}
 */
export function authorizeDemoDataAction(action) {
  return (req, _res, next) => {
    if (typeof action !== "string" || !ALLOWED_DEMO_DATA_ACTIONS.has(action)) {
      return next(new ApiError(403, "DEMO_FORBIDDEN", "Action is not permitted in demo mode"));
    }

    if (req.user) {
      return next(
        new ApiError(
          403,
          "DEMO_FORBIDDEN",
          "Production user context cannot invoke demo-scoped actions"
        )
      );
    }

    if (!req.demoSession || typeof req.demoSession !== "object") {
      return next(new ApiError(401, "DEMO_SESSION_REQUIRED", "Demo session required"));
    }

    if (req.demoSession.principalType !== "demo") {
      return next(new ApiError(403, "DEMO_FORBIDDEN", "Invalid demo principal type"));
    }

    if (!READ_ONLY_METHODS.has(req.method)) {
      return next(
        new ApiError(
          403,
          "DEMO_READ_ONLY",
          "Demo workspace is read-only; mutations are not allowed"
        )
      );
    }

    return next();
  };
}
