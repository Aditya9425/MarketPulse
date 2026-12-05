import { Router } from "express";
import { CAPABILITIES, ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize, authorizeCapability } from "../../middleware/authorize.js";
import { csrfProtection } from "../../middleware/csrf.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as contactController from "./contact.controller.js";
import {
  createContactSchema,
  getContactByIdQuerySchema,
  listContactsQuerySchema,
  updateContactSchema
} from "./contact.validation.js";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorizeCapability(CAPABILITIES.MANAGE_CONTACTS),
  csrfProtection,
  validate(createContactSchema),
  contactController.createContact
);

router.get(
  "/",
  authorizeCapability(CAPABILITIES.VIEW_CONTACTS),
  validate(listContactsQuerySchema, "query"),
  contactController.listContacts
);

router.get(
  "/:id",
  authorizeCapability(CAPABILITIES.VIEW_CONTACTS),
  validateObjectIdParam("id"),
  validate(getContactByIdQuerySchema, "query"),
  contactController.getContactById
);

router.patch(
  "/:id",
  authorizeCapability(CAPABILITIES.MANAGE_CONTACTS),
  csrfProtection,
  validateObjectIdParam("id"),
  validate(updateContactSchema),
  contactController.updateContact
);

router.patch(
  "/:id/archive",
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  contactController.archiveContact
);

router.patch(
  "/:id/restore",
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  contactController.restoreContact
);

export default router;
