import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { corsOptions } from "./config/cors.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { verifyProxySecret } from "./middleware/proxyAuth.js";
import { apiRateLimiter } from "./middleware/rateLimiter.js";
import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";
import healthRoutes from "./modules/health/health.routes.js";
import { checkLiveness } from "./modules/health/health.controller.js";
import authRoutes from "./modules/auth/auth.routes.js";
import demoRoutes from "./modules/demo/demo.routes.js";
import companyRoutes from "./modules/companies/company.routes.js";
import contactRoutes from "./modules/contacts/contact.routes.js";
import leadRoutes from "./modules/leads/lead.routes.js";
import trackingRoutes from "./modules/tracking/tracking.routes.js";
import campaignRoutes from "./modules/campaigns/campaign.routes.js";
import analyticsRoutes from "./modules/analytics/analytics.routes.js";
import userRoutes from "./modules/users/user.routes.js";
import auditRoutes from "./modules/audit/audit.routes.js";

/**
 * Create and configure the Express application without starting the HTTP server.
 * @returns {import("express").Express}
 */
export function createApp() {
  const app = express();

  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: true, limit: "100kb" }));
  app.use(cookieParser());
  app.use(requestLogger);

  app.get("/health", checkLiveness);
  app.use("/api/v1/health", healthRoutes);

  app.use("/api/v1", verifyProxySecret, apiRateLimiter);
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/demo", demoRoutes);
  app.use("/api/v1/users", userRoutes);
  app.use("/api/v1/companies", companyRoutes);
  app.use("/api/v1/contacts", contactRoutes);
  app.use("/api/v1/leads", leadRoutes);
  app.use("/api/v1/tracking", trackingRoutes);
  app.use("/api/v1/campaigns", campaignRoutes);
  app.use("/api/v1/analytics", analyticsRoutes);
  app.use("/api/v1/audit-logs", auditRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
