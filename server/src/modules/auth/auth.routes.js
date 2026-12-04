import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { csrfProtection, validateOrigin } from "../../middleware/csrf.js";
import { authRateLimiter } from "../../middleware/rateLimiter.js";
import { validate, validateObjectIdParam } from "../../middleware/validate.js";
import * as authController from "./auth.controller.js";
import {
  acceptInvitationSchema,
  changePasswordSchema,
  createInvitationSchema,
  loginSchema,
  verifyInvitationQuerySchema
} from "./auth.validation.js";

const router = Router();

router.get("/csrf", authController.getCsrfToken);
router.post("/login", authRateLimiter, validateOrigin, validate(loginSchema), authController.login);
router.post("/refresh", authRateLimiter, csrfProtection, authController.refresh);
router.post("/logout", authenticate, csrfProtection, authController.logout);
router.get("/me", authenticate, authController.me);
router.post(
  "/change-password",
  authenticate,
  csrfProtection,
  validate(changePasswordSchema),
  authController.changePassword
);

router.get(
  "/invitations/verify",
  validate(verifyInvitationQuerySchema, "query"),
  authController.verifyInvitation
);
router.post(
  "/invitations/accept",
  authRateLimiter,
  validateOrigin,
  validate(acceptInvitationSchema),
  authController.acceptInvitation
);
router.post(
  "/invitations",
  authenticate,
  authorize(ROLES.ADMIN),
  csrfProtection,
  validate(createInvitationSchema),
  authController.createInvitation
);
router.get("/invitations", authenticate, authorize(ROLES.ADMIN), authController.listInvitations);
router.delete(
  "/invitations/:id",
  authenticate,
  authorize(ROLES.ADMIN),
  csrfProtection,
  validateObjectIdParam("id"),
  authController.revokeInvitation
);

export default router;
