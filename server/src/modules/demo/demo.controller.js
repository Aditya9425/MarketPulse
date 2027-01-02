import { env } from "../../config/env.js";
import { getTrustedClientIp } from "../../middleware/proxyAuth.js";
import ApiError from "../../utils/ApiError.js";
import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  clearDemoCookies,
  DEMO_CSRF_COOKIE_NAME,
  DEMO_SESSION_COOKIE_NAME,
  setDemoCookies
} from "./demoCookies.js";
import { isValidDemoCsrfToken } from "./demoCsrf.middleware.js";
import * as demoService from "./demo.service.js";
import * as demoHandoffService from "./demoHandoff.service.js";

export const getStatus = asyncHandler(async (_req, res) => {
  const status = await demoService.getDemoStatus();
  res.status(200).json(new ApiResponse(status, "Demo status retrieved"));
});

export const createSession = asyncHandler(async (req, res) => {
  const origin = new URL(env.CLIENT_URL).origin;
  const existingDemoToken = req.cookies?.[DEMO_SESSION_COOKIE_NAME] || null;

  try {
    const { rawSessionToken, csrfToken, principal } = await demoService.createDemoSession({
      existingDemoToken,
      origin,
      ip: getTrustedClientIp(req),
      userAgent: req.get("user-agent") || ""
    });

    setDemoCookies(res, { rawSessionToken, csrfToken });

    res.status(201).json(
      new ApiResponse(
        {
          ...principal,
          demoCsrfToken: csrfToken
        },
        "Demo session created"
      )
    );
  } catch (err) {
    clearDemoCookies(res);
    throw err;
  }
});

export const getCurrentSession = asyncHandler(async (req, res) => {
  const principal = demoService.getCurrentDemoSession(req.demoSession);
  const cookieCsrf = req.cookies?.[DEMO_CSRF_COOKIE_NAME];
  const payload = isValidDemoCsrfToken(cookieCsrf)
    ? { ...principal, demoCsrfToken: cookieCsrf }
    : principal;
  res.status(200).json(new ApiResponse(payload, "Current demo session retrieved"));
});

export const logout = asyncHandler(async (req, res) => {
  const rawDemoToken = req.cookies?.[DEMO_SESSION_COOKIE_NAME] || null;

  if (!rawDemoToken) {
    clearDemoCookies(res);
    res.status(200).json(new ApiResponse({}, "Demo session ended"));
    return;
  }

  try {
    if (!env.DEMO_ACCESS_ENABLED) {
      throw new ApiError(503, "DEMO_UNAVAILABLE", "Demo access is currently unavailable");
    }
    await demoService.revokeDemoSessionByToken(rawDemoToken);
  } finally {
    clearDemoCookies(res);
  }

  res.status(200).json(new ApiResponse({}, "Demo session ended"));
});

export const createHandoff = asyncHandler(async (req, res) => {
  const handoff = await demoHandoffService.createDemoHandoffTicket({
    demoSession: req.demoSession
  });
  res.status(201).json(new ApiResponse(handoff, "Demo handoff ticket created"));
});

export const exchangeHandoff = asyncHandler(async (req, res) => {
  const targetOrigin = new URL(env.DEMO_WEBSITE_URL).origin;
  const context = await demoHandoffService.exchangeDemoHandoffTicket({
    rawTicket: req.validated.body.ticket,
    audience: req.validated.body.audience,
    targetOrigin
  });
  res.status(200).json(new ApiResponse(context, "Demo handoff ticket exchanged"));
});
