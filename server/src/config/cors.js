import { env } from "./env.js";
import ApiError from "../utils/ApiError.js";

const allowedOrigins = new Set([env.CLIENT_URL, env.DEMO_WEBSITE_URL]);

export const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (curl, health checks, Supertest) with no Origin header
    if (!origin || allowedOrigins.has(origin)) {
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
