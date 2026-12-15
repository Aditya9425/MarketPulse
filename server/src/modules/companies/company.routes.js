import { Router } from "express";
import { CAPABILITIES, ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize, authorizeCapability } from "../../middleware/authorize.js";
import { csrfProtection } from "../../middleware/csrf.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as activityController from "../activities/activity.controller.js";
import { listCompanyActivitiesQuerySchema } from "../activities/activity.validation.js";
import * as companyController from "./company.controller.js";
import {
  assignCompanySchema,
  createCompanySchema,
  getCompanyByIdQuerySchema,
  listCompaniesQuerySchema,
  recoverCompanyScoringSchema,
  updateCompanySchema
} from "./company.validation.js";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorizeCapability(CAPABILITIES.CREATE_COMPANIES),
  csrfProtection,
  validate(createCompanySchema),
  companyController.createCompany
);

router.get(
  "/",
  authorizeCapability(CAPABILITIES.VIEW_COMPANIES),
  validate(listCompaniesQuerySchema, "query"),
  companyController.listCompanies
);

router.get(
  "/:id/activities",
  authorizeCapability(CAPABILITIES.VIEW_COMPANIES),
  validateObjectIdParam("id"),
  validate(listCompanyActivitiesQuerySchema, "query"),
  activityController.listCompanyActivities
);

router.get(
  "/:id/campaigns",
  authorizeCapability(CAPABILITIES.VIEW_COMPANIES),
  validateObjectIdParam("id"),
  companyController.listCompanyCampaigns
);

router.get(
  "/:id",
  authorizeCapability(CAPABILITIES.VIEW_COMPANIES),
  validateObjectIdParam("id"),
  validate(getCompanyByIdQuerySchema, "query"),
  companyController.getCompanyById
);

router.patch(
  "/:id",
  authorizeCapability(CAPABILITIES.EDIT_COMPANIES),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(updateCompanySchema),
  companyController.updateCompany
);

router.patch(
  "/:id/assign",
  authorize(ROLES.ADMIN, ROLES.SALES_MANAGER),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(assignCompanySchema),
  companyController.assignCompany
);

router.patch(
  "/:id/archive",
  authorizeCapability(CAPABILITIES.ARCHIVE_COMPANIES),
  csrfProtection,
  validateObjectIdParam("id"),
  companyController.archiveCompany
);

router.patch(
  "/:id/restore",
  authorizeCapability(CAPABILITIES.ARCHIVE_COMPANIES),
  csrfProtection,
  validateObjectIdParam("id"),
  companyController.restoreCompany
);

router.post(
  "/:id/recalculate-intent",
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  companyController.recalculateCompanyIntent
);

router.post(
  "/:id/recover-scoring",
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(recoverCompanyScoringSchema),
  companyController.recoverCompanyScoring
);

export default router;
