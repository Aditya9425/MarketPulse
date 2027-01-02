import { env } from "./env.js";
import ApiError from "../utils/ApiError.js";
import { buildAllowedOriginsSet, normalizeOrigin } from "../utils/origin.js";

const allowedOrigins = buildAllowedOriginsSet([env.CLIENT_URL, env.DEMO_WEBSITE_URL]);

export const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (curl, health checks, Supertest) with no Origin header
    if (!origin) {
      callback(null, true);
      return;
    }

    const normalizedOrigin = normalizeOrigin(origin);
    if (normalizedOrigin && normalizedOrigin === origin && allowedOrigins.has(normalizedOrigin)) {
      callback(null, true);
      return;
    }

    callback(new ApiError(403, "CORS_ORIGIN_DENIED", "Origin is not allowed by CORS policy"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-CSRF-Token",
    "X-Request-Id",
    "X-MarketPulse-Site-Key"
  ]
};
