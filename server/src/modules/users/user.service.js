import { ROLES } from "../../constants/roles.js";
import { getTeamMemberIds } from "../../services/authorization/ownership.service.js";
import ApiError from "../../utils/ApiError.js";
import { generateTemporaryPassword, hashPassword } from "../../utils/password.js";
import RefreshToken from "../auth/refreshToken.model.js";
import { recordAuditLog } from "../audit/audit.service.js";
import User from "./user.model.js";

/**
 * List users with server-side pagination and safe field projection (Admin only).
 */
export async function listUsers({ page = 1, limit = 20, role, isActive, search }) {
  const filter = {};
  if (role) filter.role = role;
  if (typeof isActive === "boolean") filter.isActive = isActive;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ firstName: regex }, { lastName: regex }, { email: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    User.find(filter)
      .select("-passwordHash -__v")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("managerId", "firstName lastName email")
      .lean(),
    User.countDocuments(filter)
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

/**
 * Update a user's role and optional reporting manager (Admin only).
 */
export async function updateUserRole({ userId, role, managerId, actor, req }) {
  const target = await User.findById(userId).select("-passwordHash");
  if (!target) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  if (String(target._id) === String(actor._id) && role !== ROLES.ADMIN) {
    throw new ApiError(409, "SELF_ROLE_DEMOTION_FORBIDDEN", "Admins cannot demote their own role");
  }

  let resolvedManagerId = managerId === undefined ? target.managerId : managerId;
  if (role !== ROLES.SALES_REPRESENTATIVE) {
    resolvedManagerId = null;
  } else if (resolvedManagerId) {
    if (String(resolvedManagerId) === String(target._id)) {
      throw new ApiError(422, "INVALID_MANAGER", "A user cannot report to themselves");
    }
    const manager = await User.findById(resolvedManagerId).select("_id role isActive").lean();
    if (!manager || !manager.isActive || manager.role !== ROLES.SALES_MANAGER) {
      throw new ApiError(
        422,
        "INVALID_MANAGER",
        "Reporting manager must be an active Sales Manager"
      );
    }
  }

  const before = {
    role: target.role,
    managerId: target.managerId ? String(target.managerId) : null
  };

  target.role = role;
  target.managerId = resolvedManagerId;
  await target.save();

  await recordAuditLog({
    actorId: actor._id,
    action: "USER_ROLE_CHANGED",
    entityType: "User",
    entityId: target._id,
    before,
    after: {
      role: target.role,
      managerId: target.managerId ? String(target.managerId) : null
    },
    req
  });

  return target.toJSON();
}

/**
 * Activate or deactivate a user account (Admin only).
 * Deactivation revokes all active refresh sessions for that user.
 */
export async function updateUserStatus({ userId, isActive, actor, req }) {
  const target = await User.findById(userId).select("-passwordHash");
  if (!target) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  if (String(target._id) === String(actor._id) && !isActive) {
    throw new ApiError(
      409,
      "SELF_DEACTIVATION_FORBIDDEN",
      "Admins cannot deactivate their own account"
    );
  }

  const before = { isActive: target.isActive };
  target.isActive = isActive;
  await target.save();

  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: target._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: "user_deactivated" } }
    );
  }

  await recordAuditLog({
    actorId: actor._id,
    action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entityType: "User",
    entityId: target._id,
    before,
    after: { isActive: target.isActive },
    req
  });

  return target.toJSON();
}

/**
 * Generate a one-time temporary password for a target user, force password change,
 * revoke all active refresh sessions, and record ADMIN_PASSWORD_RESET (Admin only).
 */
export async function resetUserPassword({ userId, actor, req }) {
  if (String(userId) === String(actor._id)) {
    throw new ApiError(
      409,
      "SELF_PASSWORD_RESET_FORBIDDEN",
      "Admins cannot reset their own password through this endpoint"
    );
  }

  const target = await User.findById(userId).select("+passwordHash");
  if (!target) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  const previousHash = target.passwordHash;
  const previousMustChange = Boolean(target.mustChangePassword);

  const temporaryPassword = generateTemporaryPassword(16);
  const newHash = await hashPassword(temporaryPassword);

  target.passwordHash = newHash;
  target.mustChangePassword = true;
  await target.save();

  try {
    await RefreshToken.updateMany(
      { userId: target._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: "admin_revoked" } }
    );
  } catch (error) {
    // Roll back user password fields if session revocation fails
    target.passwordHash = previousHash;
    target.mustChangePassword = previousMustChange;
    await target.save().catch(() => {});
    throw error;
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "ADMIN_PASSWORD_RESET",
    entityType: "User",
    entityId: target._id,
    before: { mustChangePassword: previousMustChange },
    after: { email: target.email, mustChangePassword: true, sessionsRevoked: true },
    req
  });

  return {
    user: target.toJSON(),
    temporaryPassword
  };
}

const ASSIGNABLE_ROLES = [ROLES.ADMIN, ROLES.SALES_MANAGER, ROLES.SALES_REPRESENTATIVE];

/**
 * List active sales-eligible users that the actor is permitted to assign companies or leads to.
 * Admin receives all active eligible users; Sales Manager receives only active team members.
 */
export async function listAssignableUsers(actor) {
  const filter = {
    isActive: true,
    role: { $in: ASSIGNABLE_ROLES }
  };

  if (actor.role === ROLES.SALES_MANAGER) {
    const teamIds = await getTeamMemberIds(actor._id);
    filter._id = { $in: teamIds };
  }

  return User.find(filter)
    .select("_id firstName lastName email role managerId")
    .sort({ firstName: 1, lastName: 1 })
    .lean();
}
