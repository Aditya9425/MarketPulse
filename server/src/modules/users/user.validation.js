import { z } from "zod";
import { ROLE_VALUES } from "../../constants/roles.js";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Must be a valid ObjectId");

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z.enum(ROLE_VALUES).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().max(100).optional()
});

export const updateUserRoleSchema = z.object({
  role: z.enum(ROLE_VALUES),
  managerId: objectIdSchema.nullable().optional()
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean()
});
