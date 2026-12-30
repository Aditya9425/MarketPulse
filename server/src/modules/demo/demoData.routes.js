import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as demoDataController from "./demoData.controller.js";
import {
  analyticsChartsQuerySchema,
  analyticsOverviewQuerySchema,
  campaignAnalyticsQuerySchema,
  getCampaignByIdQuerySchema,
  getCompanyByIdQuerySchema,
  getContactByIdQuerySchema,
  getLeadByIdQuerySchema,
  listCampaignAudienceQuerySchema,
  listCampaignsQuerySchema,
  listCompaniesQuerySchema,
  listCompanyActivitiesQuerySchema,
  listContactsQuerySchema,
  listDemoActivitiesQuerySchema,
  listDemoEnquiriesQuerySchema,
  listLeadsQuerySchema
} from "./demoData.validation.js";
import {
  authorizeDemoDataAction,
  DEMO_DATA_ACTIONS,
  enforceDemoReadOnlyMethod
} from "./demoDataPolicy.js";
import { authenticateDemoSession, demoEnabledGuard } from "./demoSession.middleware.js";

export const DEMO_DATA_RATE_LIMIT_CONFIG = Object.freeze({
  windowMs: 15 * 60 * 1000,
  limit: 240
});

const demoDataRateLimiter = rateLimit({
  windowMs: DEMO_DATA_RATE_LIMIT_CONFIG.windowMs,
  limit: DEMO_DATA_RATE_LIMIT_CONFIG.limit,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Too many demo data requests, please try again later",
        details: []
      },
      requestId: req.id || "unknown"
    });
  }
});

const router = Router();

// Every demo data route requires demo enabled, rate limit, valid demo session,
// and strictly read-only HTTP method (any POST/PUT/PATCH/DELETE -> 403 DEMO_READ_ONLY).
router.use(
  demoEnabledGuard,
  demoDataRateLimiter,
  authenticateDemoSession,
  enforceDemoReadOnlyMethod
);

// 1. Dashboard KPIs and analytics
router.get(
  "/analytics/overview",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.ANALYTICS_OVERVIEW),
  validate(analyticsOverviewQuerySchema, "query"),
  demoDataController.getAnalyticsOverview
);

router.get(
  "/analytics/charts",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.ANALYTICS_CHARTS),
  validate(analyticsChartsQuerySchema, "query"),
  demoDataController.getAnalyticsCharts
);

// 2. Companies
router.get(
  "/companies",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.COMPANIES_LIST),
  validate(listCompaniesQuerySchema, "query"),
  demoDataController.listCompanies
);

router.get(
  "/companies/:id/activities",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.COMPANIES_ACTIVITIES),
  validateObjectIdParam("id"),
  validate(listCompanyActivitiesQuerySchema, "query"),
  demoDataController.listCompanyActivities
);

router.get(
  "/companies/:id/campaigns",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.COMPANIES_CAMPAIGNS),
  validateObjectIdParam("id"),
  demoDataController.listCompanyCampaigns
);

router.get(
  "/companies/:id",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.COMPANIES_READ),
  validateObjectIdParam("id"),
  validate(getCompanyByIdQuerySchema, "query"),
  demoDataController.getCompanyById
);

// 3. Contacts
router.get(
  "/contacts",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.CONTACTS_LIST),
  validate(listContactsQuerySchema, "query"),
  demoDataController.listContacts
);

router.get(
  "/contacts/:id",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.CONTACTS_READ),
  validateObjectIdParam("id"),
  validate(getContactByIdQuerySchema, "query"),
  demoDataController.getContactById
);

// 4. Leads
router.get(
  "/leads",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.LEADS_LIST),
  validate(listLeadsQuerySchema, "query"),
  demoDataController.listLeads
);

router.get(
  "/leads/:id",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.LEADS_READ),
  validateObjectIdParam("id"),
  validate(getLeadByIdQuerySchema, "query"),
  demoDataController.getLeadById
);

// 5. Campaigns
router.get(
  "/campaigns",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.CAMPAIGNS_LIST),
  validate(listCampaignsQuerySchema, "query"),
  demoDataController.listCampaigns
);

router.get(
  "/campaigns/:id/audience",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.CAMPAIGNS_AUDIENCE),
  validateObjectIdParam("id"),
  validate(listCampaignAudienceQuerySchema, "query"),
  demoDataController.getCampaignAudience
);

router.get(
  "/campaigns/:id/analytics",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.CAMPAIGNS_ANALYTICS),
  validateObjectIdParam("id"),
  validate(campaignAnalyticsQuerySchema, "query"),
  demoDataController.getCampaignAnalytics
);

router.get(
  "/campaigns/:id",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.CAMPAIGNS_READ),
  validateObjectIdParam("id"),
  validate(getCampaignByIdQuerySchema, "query"),
  demoDataController.getCampaignById
);

// 6. Activities
router.get(
  "/activities",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.ACTIVITIES_LIST),
  validate(listDemoActivitiesQuerySchema, "query"),
  demoDataController.listActivities
);

// 7. Enquiries
router.get(
  "/enquiries",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.ENQUIRIES_LIST),
  validate(listDemoEnquiriesQuerySchema, "query"),
  demoDataController.listEnquiries
);

router.get(
  "/enquiries/:id",
  authorizeDemoDataAction(DEMO_DATA_ACTIONS.ENQUIRIES_READ),
  validateObjectIdParam("id"),
  demoDataController.getEnquiryById
);

export default router;
