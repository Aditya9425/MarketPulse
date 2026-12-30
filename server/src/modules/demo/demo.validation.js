import { z } from "zod";

/**
 * Strict empty request body schema for passwordless demo session creation.
 * Rejects any unexpected fields.
 */
export const startDemoSessionSchema = z.object({}).strict();

/**
 * Strict empty request body schema for demo session logout.
 * Rejects any unexpected fields.
 */
export const demoLogoutSchema = z.object({}).strict();
