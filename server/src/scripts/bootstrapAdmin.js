import path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { env } from "../config/env.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import logger from "../config/logger.js";
import { ROLES } from "../constants/roles.js";
import { hashPassword } from "../utils/password.js";
import User from "../modules/users/user.model.js";
import AuditLog from "../modules/audit/auditLog.model.js";

const bootstrapEnvSchema = z.object({
  ADMIN_BOOTSTRAP_EMAIL: z.string().trim().email("ADMIN_BOOTSTRAP_EMAIL must be a valid email"),
  ADMIN_BOOTSTRAP_PASSWORD: z
    .string()
    .min(12, "ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters"),
  ADMIN_BOOTSTRAP_FIRST_NAME: z.string().trim().min(1).max(60),
  ADMIN_BOOTSTRAP_LAST_NAME: z.string().trim().min(1).max(60)
});

/**
 * Idempotently create the initial admin user from environment variables.
 * Never logs plaintext passwords.
 */
export async function bootstrapInitialAdmin(rawConfig = env) {
  const parsed = bootstrapEnvSchema.safeParse(rawConfig);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid admin bootstrap configuration: ${details}`);
  }

  const email = parsed.data.ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  const existingAdmin = await User.findOne({ email }).lean();
  if (existingAdmin) {
    logger.info({ email, userId: existingAdmin._id }, "Initial admin already exists; skipping");
    return { created: false, userId: existingAdmin._id };
  }

  const passwordHash = await hashPassword(parsed.data.ADMIN_BOOTSTRAP_PASSWORD);
  const adminUser = await User.create({
    firstName: parsed.data.ADMIN_BOOTSTRAP_FIRST_NAME,
    lastName: parsed.data.ADMIN_BOOTSTRAP_LAST_NAME,
    email,
    passwordHash,
    role: ROLES.ADMIN,
    isActive: true,
    emailVerifiedAt: new Date()
  });

  await AuditLog.create({
    actorId: adminUser._id,
    action: "ADMIN_BOOTSTRAPPED",
    entityType: "User",
    entityId: adminUser._id,
    before: null,
    after: {
      email: adminUser.email,
      role: adminUser.role,
      isActive: adminUser.isActive
    },
    requestId: "cli-bootstrap"
  });

  logger.info({ email: adminUser.email, userId: adminUser._id }, "Initial admin bootstrapped");
  return { created: true, userId: adminUser._id };
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  connectDatabase()
    .then(() => bootstrapInitialAdmin())
    .then(async () => {
      await disconnectDatabase();
      process.exit(0);
    })
    .catch(async (error) => {
      logger.error({ err: error.message }, "Admin bootstrap failed");
      await disconnectDatabase().catch(() => {});
      process.exit(1);
    });
}
