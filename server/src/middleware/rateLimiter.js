import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { getTrustedClientIp } from "./proxyAuth.js";

function rateLimitKeyGenerator(req) {
  return getTrustedClientIp(req) || "unknown";
}

function rateLimitHandler(req, res) {
  res.status(429).json({
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests, please try again later",
      details: []
    },
    requestId: req.id || "unknown"
  });
}

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: rateLimitKeyGenerator,
  skip: () => env.NODE_ENV === "test",
  handler: rateLimitHandler
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: rateLimitKeyGenerator,
  skip: () => env.NODE_ENV === "test",
  handler: rateLimitHandler
});

export const trackingRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: rateLimitKeyGenerator,
  skip: () => env.NODE_ENV === "test",
  handler: rateLimitHandler
});

export const enquiryIpRateLimiter = rateLimit({
  windowMs: env.ENQUIRY_IP_RATE_LIMIT_WINDOW_MS,
  limit: env.ENQUIRY_IP_RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: rateLimitKeyGenerator,
  skip: () => env.NODE_ENV === "test",
  handler: rateLimitHandler
});
