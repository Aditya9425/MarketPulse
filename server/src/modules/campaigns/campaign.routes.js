import { Router } from "express";
import { CAPABILITIES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeCapability } from "../../middleware/authorize.js";
import { csrfProtection } from "../../middleware/csrf.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as campaignController from "./campaign.controller.js";
import {
  campaignAnalyticsQuerySchema,
  createCampaignSchema,
  getCampaignByIdQuerySchema,
  listCampaignAudienceQuerySchema,
  listCampaignsQuerySchema,
  manageCampaignAudienceSchema,
  updateCampaignSchema
} from "./campaign.validation.js";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  csrfProtection,
  validate(createCampaignSchema),
  campaignController.createCampaign
);

router.get(
  "/",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  validate(listCampaignsQuerySchema, "query"),
  campaignController.listCampaigns
);

router.get(
  "/:id",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  validateObjectIdParam("id"),
  validate(getCampaignByIdQuerySchema, "query"),
  campaignController.getCampaignById
);

router.patch(
  "/:id",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(updateCampaignSchema),
  campaignController.updateCampaign
);

router.patch(
  "/:id/archive",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  csrfProtection,
  validateObjectIdParam("id"),
  campaignController.archiveCampaign
);

router.patch(
  "/:id/restore",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  csrfProtection,
  validateObjectIdParam("id"),
  campaignController.restoreCampaign
);

router.get(
  "/:id/audience",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGN_AUDIENCE),
  validateObjectIdParam("id"),
  validate(listCampaignAudienceQuerySchema, "query"),
  campaignController.getCampaignAudience
);

router.post(
  "/:id/audience",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGN_AUDIENCE),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(manageCampaignAudienceSchema),
  campaignController.addCompaniesToAudience
);

router.delete(
  "/:id/audience/:companyId",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGN_AUDIENCE),
  csrfProtection,
  validateObjectIdParam("id"),
  validateObjectIdParam("companyId"),
  campaignController.removeCompanyFromAudience
);

router.get(
  "/:id/analytics",
  authorizeCapability(CAPABILITIES.MANAGE_CAMPAIGNS),
  validateObjectIdParam("id"),
  validate(campaignAnalyticsQuerySchema, "query"),
  campaignController.getCampaignAnalytics
);

export default router;
