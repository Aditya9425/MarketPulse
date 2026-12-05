import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { csrfProtection } from "../../middleware/csrf.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as userController from "./user.controller.js";
import {
  listUsersQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema
} from "./user.validation.js";

const router = Router();

router.get(
  "/assignable",
  authenticate,
  authorize(ROLES.ADMIN, ROLES.SALES_MANAGER),
  userController.listAssignableUsers
);

router.use(authenticate, authorize(ROLES.ADMIN));

router.get("/", validate(listUsersQuerySchema, "query"), userController.listUsers);
router.patch(
  "/:id/role",
  csrfProtection,
  validateObjectIdParam("id"),
  validate(updateUserRoleSchema),
  userController.updateUserRole
);
router.patch(
  "/:id/status",
  csrfProtection,
  validateObjectIdParam("id"),
  validate(updateUserStatusSchema),
  userController.updateUserStatus
);
router.post(
  "/:id/password-reset",
  csrfProtection,
  validateObjectIdParam("id"),
  userController.resetUserPassword
);

export default router;
