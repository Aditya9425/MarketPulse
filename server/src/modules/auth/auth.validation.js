import { z } from "zod";
import { ROLE_VALUES } from "../../constants/roles.js";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, "Must be a valid ObjectId");

const strongPasswordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(254),
  password: z.string().min(1, "Password is required").max(128)
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(254),
  role: z.enum(ROLE_VALUES),
  managerId: objectIdSchema.nullable().optional()
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token").max(256),
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().min(1, "Last name is required").max(60),
  password: strongPasswordSchema
});

export const verifyInvitationQuerySchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token").max(256)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128),
  newPassword: strongPasswordSchema
});
