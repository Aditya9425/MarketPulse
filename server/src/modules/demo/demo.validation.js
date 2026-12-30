import { z } from "zod";
import { DEMO_HANDOFF_AUDIENCE } from "./demoHandoffTicket.model.js";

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

/**
 * Strict empty request body schema for issuing an Aurelia demo handoff ticket.
 * Rejects any client-supplied audience, origin, or session identifier.
 */
export const createDemoHandoffSchema = z.object({}).strict();

/**
 * Strict request body schema for exchanging a single-use Aurelia handoff ticket.
 */
export const exchangeDemoHandoffSchema = z
  .object({
    ticket: z.string().regex(/^[a-f0-9]{64}$/, "Invalid handoff ticket format"),
    audience: z.literal(DEMO_HANDOFF_AUDIENCE)
  })
  .strict();
