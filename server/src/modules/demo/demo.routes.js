import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env.js";
import { validate } from "../../middleware/validate.js";
import * as demoController from "./demo.controller.js";
import demoDataRoutes from "./demoData.routes.js";
import { demoLogoutSchema, startDemoSessionSchema } from "./demo.validation.js";
import { demoCsrfProtection } from "./demoCsrf.middleware.js";
import { DEMO_SESSION_COOKIE_NAME } from "./demoCookies.js";
import { requireDemoOrigin } from "./demoOrigin.middleware.js";
import { authorizeDemoAction, DEMO_ACTIONS } from "./demoPolicy.js";
import {
  authenticateDemoSession,
  demoEnabledGuard,
  rejectActiveProductionSession
} from "./demoSession.middleware.js";

/**
 * Approved D-03b rate-limit thresholds (per IP).
 */
export const DEMO_RATE_LIMIT_CONFIG = Object.freeze({
  status: Object.freeze({ windowMs: 60 * 1000, limit: 60 }),
  session: Object.freeze({ windowMs: 15 * 60 * 1000, limit: 10 }),
  me: Object.freeze({ windowMs: 15 * 60 * 1000, limit: 120 }),
  logout: Object.freeze({ windowMs: 15 * 60 * 1000, limit: 30 })
});

function demoRateLimitHandler(req, res) {
  res.status(429).json({
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many demo requests, please try again later",
      details: []
    },
    requestId: req.id || "unknown"
  });
}

/**
 * Factory for demo-scoped rate limiters following existing repository conventions.
 */
export function createDemoRateLimiter({ windowMs, limit, skip = () => env.NODE_ENV === "test" }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip,
    handler: demoRateLimitHandler
  });
}

const demoStatusRateLimiter = createDemoRateLimiter(DEMO_RATE_LIMIT_CONFIG.status);
const demoSessionRateLimiter = createDemoRateLimiter(DEMO_RATE_LIMIT_CONFIG.session);
const demoMeRateLimiter = createDemoRateLimiter(DEMO_RATE_LIMIT_CONFIG.me);
const demoLogoutRateLimiter = createDemoRateLimiter(DEMO_RATE_LIMIT_CONFIG.logout);

const router = Router();

router.get("/status", demoStatusRateLimiter, demoController.getStatus);

router.post(
  "/session",
  demoEnabledGuard,
  demoSessionRateLimiter,
  requireDemoOrigin(() => env.CLIENT_URL),
  rejectActiveProductionSession,
  validate(startDemoSessionSchema),
  demoController.createSession
);

router.get(
  "/me",
  demoEnabledGuard,
  demoMeRateLimiter,
  authenticateDemoSession,
  authorizeDemoAction(DEMO_ACTIONS.ME),
  demoController.getCurrentSession
);

function conditionalDemoLogoutCsrf(req, res, next) {
  if (!req.cookies?.[DEMO_SESSION_COOKIE_NAME]) {
    return next();
  }
  return demoCsrfProtection(req, res, next);
}

router.post(
  "/logout",
  demoLogoutRateLimiter,
  requireDemoOrigin(() => env.CLIENT_URL),
  conditionalDemoLogoutCsrf,
  validate(demoLogoutSchema),
  demoController.logout
);

router.use("/data", demoDataRoutes);

export default router;
