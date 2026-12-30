import ApiError from "../../utils/ApiError.js";

/**
 * Explicit default-deny allowlist of demo actions permitted in D-03b.
 * Never imports production ROLES, ROLE_PERMISSIONS, ownership.service, or DemoUser.
 */
export const DEMO_ACTIONS = Object.freeze({
  STATUS: "demo:status",
  ME: "demo:me",
  LOGOUT: "demo:logout"
});

const ALLOWED_DEMO_ACTIONS = new Set(Object.values(DEMO_ACTIONS));

/**
 * Enforce fail-closed, default-deny authorization for demo requests.
 * - Rejects unknown/un-allowlisted actions.
 * - Rejects if a production `req.user` principal is present.
 * - Requires `req.demoSession` with `principalType === "demo"`.
 *
 * @param {string} action
 * @returns {import("express").RequestHandler}
 */
export function authorizeDemoAction(action) {
  return (req, _res, next) => {
    if (typeof action !== "string" || !ALLOWED_DEMO_ACTIONS.has(action)) {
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

    return next();
  };
}

/**
 * Build a minimal, sanitized demo identity payload from a DemoSession object.
 * Never exposes MongoDB document IDs, token hashes, origins, IP hashes,
 * user agents, revocation fields, or any DemoUser directory record.
 *
 * @param {{
 *   sessionId: string,
 *   principalType: string,
 *   createdAt: Date | string,
 *   expiresAt: Date | string
 * }} session
 * @param {{ now?: Date }} [options]
 */
export function buildDemoPrincipal(session, { now = new Date() } = {}) {
  if (!session || typeof session !== "object") {
    throw new Error("A valid demo session object is required");
  }
  if (session.principalType !== "demo") {
    throw new Error("Invalid demo principal type");
  }
  if (!session.sessionId || typeof session.sessionId !== "string") {
    throw new Error("Demo sessionId must be a non-empty string");
  }

  const createdAt =
    session.createdAt instanceof Date ? session.createdAt : new Date(session.createdAt);
  const expiresAt =
    session.expiresAt instanceof Date ? session.expiresAt : new Date(session.expiresAt);
  const nowDate = now instanceof Date ? now : new Date(now);

  if (
    Number.isNaN(createdAt.getTime()) ||
    Number.isNaN(expiresAt.getTime()) ||
    Number.isNaN(nowDate.getTime())
  ) {
    throw new Error("Demo session timestamps must be valid dates");
  }

  const remainingSeconds = Math.max(
    0,
    Math.floor((expiresAt.getTime() - nowDate.getTime()) / 1000)
  );

  return {
    user: {
      id: `demo_${session.sessionId}`,
      principalType: "demo",
      isDemo: true,
      mode: "read_only",
      firstName: "Demo",
      lastName: "Explorer",
      displayName: "Demo Explorer",
      email: null,
      role: "demo_viewer",
      roleLabel: "Demo Workspace (Read-Only)"
    },
    demo: {
      sessionId: session.sessionId,
      startedAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      remainingSeconds
    }
  };
}
