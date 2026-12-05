import { Router } from "express";
import { CAPABILITIES, ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize, authorizeCapability } from "../../middleware/authorize.js";
import { csrfProtection } from "../../middleware/csrf.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as leadController from "./lead.controller.js";
import {
  addLeadNoteSchema,
  assignLeadSchema,
  createLeadSchema,
  getLeadByIdQuerySchema,
  listLeadsQuerySchema,
  transitionLeadStatusSchema,
  updateLeadSchema
} from "./lead.validation.js";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorizeCapability(CAPABILITIES.CREATE_UPDATE_LEADS),
  csrfProtection,
  validate(createLeadSchema),
  leadController.createLead
);

router.get(
  "/",
  authorizeCapability(CAPABILITIES.VIEW_LEADS),
  validate(listLeadsQuerySchema, "query"),
  leadController.listLeads
);

router.get(
  "/:id",
  authorizeCapability(CAPABILITIES.VIEW_LEADS),
  validateObjectIdParam("id"),
  validate(getLeadByIdQuerySchema, "query"),
  leadController.getLeadById
);

router.patch(
  "/:id",
  authorizeCapability(CAPABILITIES.CREATE_UPDATE_LEADS),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(updateLeadSchema),
  leadController.updateLead
);

router.patch(
  "/:id/status",
  authorizeCapability(CAPABILITIES.CREATE_UPDATE_LEADS),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(transitionLeadStatusSchema),
  leadController.transitionLeadStatus
);

router.patch(
  "/:id/assign",
  authorizeCapability(CAPABILITIES.ASSIGN_LEADS),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(assignLeadSchema),
  leadController.assignLead
);

router.post(
  "/:id/notes",
  authorizeCapability(CAPABILITIES.CREATE_UPDATE_LEADS),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(addLeadNoteSchema),
  leadController.addLeadNote
);

router.patch(
  "/:id/archive",
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  leadController.archiveLead
);

router.patch(
  "/:id/restore",
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  leadController.restoreLead
);

export default router;
