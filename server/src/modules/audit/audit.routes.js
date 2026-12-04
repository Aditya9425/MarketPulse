import { Router } from "express";
import { z } from "zod";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { listAuditLogs } from "./audit.service.js";

const listAuditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().max(100).optional(),
  entityType: z.string().trim().max(60).optional()
});

const router = Router();

router.get(
  "/",
  authenticate,
  authorize(ROLES.ADMIN),
  validate(listAuditQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const result = await listAuditLogs(req.validated.query);
    res
      .status(200)
      .json(new ApiResponse({ auditLogs: result.items }, "Audit logs retrieved", result.meta));
  })
);

export default router;
