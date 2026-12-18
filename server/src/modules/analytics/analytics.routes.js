import { Router } from "express";
import { CAPABILITIES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorizeCapability } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import * as analyticsController from "./analytics.controller.js";
import {
  analyticsChartsQuerySchema,
  analyticsOverviewQuerySchema
} from "./analytics.validation.js";

const router = Router();

router.use(authenticate);

router.get(
  "/overview",
  authorizeCapability(CAPABILITIES.VIEW_ANALYTICS),
  validate(analyticsOverviewQuerySchema, "query"),
  analyticsController.getAnalyticsOverview
);

router.get(
  "/charts",
  authorizeCapability(CAPABILITIES.VIEW_ANALYTICS),
  validate(analyticsChartsQuerySchema, "query"),
  analyticsController.getAnalyticsCharts
);

export default router;
