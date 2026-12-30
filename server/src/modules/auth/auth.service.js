import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { REFRESH_TOKEN_MAX_AGE_MS } from "../../config/cookies.js";
import { ROLES } from "../../constants/roles.js";
import ApiError from "../../utils/ApiError.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import {
  generateCsrfToken,
  generateOpaqueToken,
  hashOpaqueToken,
  signAccessToken
} from "../../utils/tokens.js";
import User from "../users/user.model.js";
import RefreshToken from "./refreshToken.model.js";
import Invitation from "./invitation.model.js";
import { recordAuditLog } from "../audit/audit.service.js";

// Precomputed dummy bcrypt hash to keep login timing uniform when email does not exist
const DUMMY_PASSWORD_HASH = "$2b$10$abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZ01234";
const MAX_REFRESH_TX_RETRIES = 3;

function hasTransactionErrorLabel(error, label) {
  if (!error) return false;
  if (typeof error.hasErrorLabel === "function") {
    return error.hasErrorLabel(label);
  }
  return Array.isArray(error.errorLabels) ? error.errorLabels.includes(label) : false;
}

/**
 * True only when the outer loop may safely re-run the entire transaction callback.
 *
 * Intentionally excludes `UnknownTransactionCommitResult`: Mongoose/MongoDB's
 * `withTransaction()` already retries commit-only uncertainty internally without
 * re-running the callback. Re-running `executeRefreshRotation()` after an
 * uncertain commit risks falsely revoking the user's own committed rotation as
 * token reuse or writing duplicate reuse-detection audit logs.
 */
function isRetryableCallbackTransactionError(error) {
  if (hasTransactionErrorLabel(error, "UnknownTransactionCommitResult")) {
    return false;
  }
  return hasTransactionErrorLabel(error, "TransientTransactionError");
}

function isTransactionUnsupportedError(error) {
  const message = String(error?.message || "");
  return (
    error?.code === 20 ||
    message.includes("Transaction numbers are only allowed on a replica set member or mongos") ||
    message.includes("does not support transactions")
  );
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    managerId: user.managerId ? String(user.managerId) : null,
    isActive: user.isActive,
    mustChangePassword: Boolean(user.mustChangePassword),
    emailVerifiedAt: user.emailVerifiedAt || null,
    lastLoginAt: user.lastLoginAt || null
  };
}

async function issueSessionTokens({ user, familyId = crypto.randomUUID(), req }) {
  const rawRefreshToken = generateOpaqueToken(32);
  const refreshTokenHash = hashOpaqueToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_MAX_AGE_MS);

  await RefreshToken.create({
    userId: user._id,
    tokenHash: refreshTokenHash,
    familyId,
    expiresAt,
    userAgent: req?.get?.("user-agent")?.slice(0, 512) || "",
    ipAddress: req?.ip || ""
  });

  const accessToken = signAccessToken({ userId: String(user._id), role: user.role });
  const csrfToken = generateCsrfToken();

  return { accessToken, rawRefreshToken, csrfToken };
}

/**
 * Create a single-use, expiring user invitation (Admin only).
 */
export async function createInvitation({ email, role, managerId = null, actor, req }) {
  const normalizedEmail = email.toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail }).lean();
  if (existingUser) {
    throw new ApiError(409, "EMAIL_IN_USE", "A user with this email already exists");
  }

  let resolvedManagerId = null;
  if (managerId) {
    const manager = await User.findById(managerId).select("_id role isActive").lean();
    if (!manager || !manager.isActive || manager.role !== ROLES.SALES_MANAGER) {
      throw new ApiError(
        422,
        "INVALID_MANAGER",
        "Reporting manager must be an active Sales Manager"
      );
    }
    resolvedManagerId = manager._id;
  }

  // Revoke any prior unused invitations for the same email
  await Invitation.updateMany(
    { email: normalizedEmail, usedAt: null, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + env.INVITATION_EXPIRES_HOURS * 60 * 60 * 1000);

  const invitation = await Invitation.create({
    email: normalizedEmail,
    role,
    managerId: resolvedManagerId,
    tokenHash,
    invitedBy: actor._id,
    expiresAt
  });

  await recordAuditLog({
    actorId: actor._id,
    action: "USER_INVITED",
    entityType: "Invitation",
    entityId: invitation._id,
    before: null,
    after: {
      email: invitation.email,
      role: invitation.role,
      managerId: invitation.managerId ? String(invitation.managerId) : null,
      expiresAt: invitation.expiresAt
    },
    req
  });

  return {
    invitation: {
      id: String(invitation._id),
      email: invitation.email,
      role: invitation.role,
      managerId: invitation.managerId ? String(invitation.managerId) : null,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt
    },
    inviteToken: rawToken
  };
}

/**
 * List invitations for Admin management view.
 */
export async function listInvitations() {
  const items = await Invitation.find({})
    .sort({ createdAt: -1 })
    .limit(50)
    .select("-tokenHash")
    .populate("invitedBy", "firstName lastName email")
    .lean();

  return items;
}

/**
 * Revoke an unused invitation (Admin only).
 */
export async function revokeInvitation({ invitationId, actor, req }) {
  const invitation = await Invitation.findOneAndUpdate(
    { _id: invitationId, usedAt: null, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { new: true }
  ).lean();

  if (!invitation) {
    throw new ApiError(404, "INVITATION_NOT_FOUND", "Active invitation not found");
  }

  await recordAuditLog({
    actorId: actor._id,
    action: "INVITATION_REVOKED",
    entityType: "Invitation",
    entityId: invitation._id,
    before: { revokedAt: null },
    after: { revokedAt: invitation.revokedAt, email: invitation.email },
    req
  });

  return { id: String(invitation._id), revokedAt: invitation.revokedAt };
}

/**
 * Validate an invitation token without consuming it (for UI prefill).
 */
export async function verifyInvitationToken(rawToken) {
  const tokenHash = hashOpaqueToken(rawToken);
  const invitation = await Invitation.findOne({
    tokenHash,
    usedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() }
  })
    .select("email role expiresAt")
    .lean();

  if (!invitation) {
    throw new ApiError(
      400,
      "INVITATION_INVALID_OR_EXPIRED",
      "Invitation is invalid or has expired"
    );
  }

  return {
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt
  };
}

/**
 * Atomically consume an invitation token, create the user, and issue session tokens.
 */
export async function acceptInvitation({ token, firstName, lastName, password, req }) {
  const tokenHash = hashOpaqueToken(token);
  const now = new Date();

  const invitation = await Invitation.findOneAndUpdate(
    {
      tokenHash,
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: now }
    },
    { $set: { usedAt: now } },
    { new: true }
  ).lean();

  if (!invitation) {
    throw new ApiError(
      400,
      "INVITATION_INVALID_OR_EXPIRED",
      "Invitation is invalid or has expired"
    );
  }

  const existingUser = await User.findOne({ email: invitation.email }).lean();
  if (existingUser) {
    throw new ApiError(409, "EMAIL_IN_USE", "A user with this email already exists");
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    firstName,
    lastName,
    email: invitation.email,
    passwordHash,
    role: invitation.role,
    managerId: invitation.managerId || null,
    isActive: true,
    emailVerifiedAt: now,
    invitedBy: invitation.invitedBy,
    lastLoginAt: now
  });

  const session = await issueSessionTokens({ user, req });

  await recordAuditLog({
    actorId: user._id,
    action: "USER_REGISTERED",
    entityType: "User",
    entityId: user._id,
    before: null,
    after: {
      email: user.email,
      role: user.role,
      invitedBy: String(invitation.invitedBy)
    },
    req
  });

  return {
    user: sanitizeUser(user),
    ...session
  };
}

/**
 * Authenticate a user with email and password.
 */
export async function loginUser({ email, password, req }) {
  const normalizedEmail = email.toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");

  const hashToCheck = user?.passwordHash || DUMMY_PASSWORD_HASH;
  const passwordValid = await verifyPassword(password, hashToCheck);

  if (!user || !passwordValid) {
    await recordAuditLog({
      actorId: user?._id || null,
      action: "USER_LOGIN_FAILED",
      entityType: "User",
      entityId: user?._id || null,
      before: null,
      after: { email: normalizedEmail, reason: "invalid_credentials" },
      req
    });
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  if (!user.isActive) {
    await recordAuditLog({
      actorId: user._id,
      action: "USER_LOGIN_FAILED",
      entityType: "User",
      entityId: user._id,
      before: null,
      after: { email: normalizedEmail, reason: "account_inactive" },
      req
    });
    throw new ApiError(403, "ACCOUNT_INACTIVE", "Account is deactivated");
  }

  user.lastLoginAt = new Date();
  await user.save();

  const session = await issueSessionTokens({ user, req });

  await recordAuditLog({
    actorId: user._id,
    action: "USER_LOGIN_SUCCESS",
    entityType: "User",
    entityId: user._id,
    before: null,
    after: { email: user.email, role: user.role },
    req
  });

  return {
    user: sanitizeUser(user),
    ...session
  };
}

/**
 * Execute one attempt of refresh-token rotation and reuse detection.
 *
 * Returns outcome objects rather than throwing on expected security rejections
 * so that family revocations and reuse-detection audit logs COMMIT inside the
 * MongoDB transaction before the HTTP error is thrown to the caller.
 */
async function executeRefreshRotation({ tokenHash, newTokenHash, now, req, session = null }) {
  const findAndUpdateOptions = session ? { new: false, session } : { new: false };
  const rotatedFrom = await RefreshToken.findOneAndUpdate(
    {
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: now }
    },
    {
      $set: {
        revokedAt: now,
        revokedReason: "rotated",
        replacedByTokenHash: newTokenHash
      }
    },
    findAndUpdateOptions
  ).lean();

  if (!rotatedFrom) {
    const existingQuery = RefreshToken.findOne({ tokenHash });
    if (session) existingQuery.session(session);
    const existing = await existingQuery.lean();

    if (existing && existing.revokedAt !== null) {
      const revokeArgs = [
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: "reuse_detected" } }
      ];
      if (session) revokeArgs.push({ session });
      await RefreshToken.updateMany(...revokeArgs);

      await recordAuditLog({
        actorId: existing.userId,
        action: "TOKEN_REFRESH_REUSE_DETECTED",
        entityType: "RefreshToken",
        entityId: existing._id,
        before: { familyId: existing.familyId, revokedReason: existing.revokedReason },
        after: { familyRevoked: true },
        req,
        ...(session ? { session } : {})
      });

      return {
        status: "error",
        error: new ApiError(
          401,
          "TOKEN_REUSE_DETECTED",
          "Refresh token reuse detected; session family revoked"
        )
      };
    }

    return {
      status: "error",
      error: new ApiError(401, "INVALID_REFRESH_TOKEN", "Invalid or expired refresh token")
    };
  }

  const userQuery = User.findById(rotatedFrom.userId);
  if (session) userQuery.session(session);
  const user = await userQuery.lean();

  if (!user || !user.isActive) {
    // Include the just-claimed token so it is accurately recorded as user_deactivated
    // with no dangling replacedByTokenHash, while preserving prior legitimately rotated rows.
    const deactivateArgs = [
      {
        familyId: rotatedFrom.familyId,
        $or: [{ revokedAt: null }, { _id: rotatedFrom._id }]
      },
      {
        $set: {
          revokedAt: now,
          revokedReason: "user_deactivated",
          replacedByTokenHash: null
        }
      }
    ];
    if (session) deactivateArgs.push({ session });
    await RefreshToken.updateMany(...deactivateArgs);
    return {
      status: "error",
      error: new ApiError(403, "ACCOUNT_INACTIVE", "User account is inactive or unavailable")
    };
  }

  const replacementDoc = {
    userId: user._id,
    tokenHash: newTokenHash,
    familyId: rotatedFrom.familyId,
    expiresAt: new Date(now.getTime() + REFRESH_TOKEN_MAX_AGE_MS),
    userAgent: req?.get?.("user-agent")?.slice(0, 512) || "",
    ipAddress: req?.ip || ""
  };

  if (session) {
    await RefreshToken.create([replacementDoc], { session });
  } else {
    await RefreshToken.create(replacementDoc);
  }

  return {
    status: "rotated",
    user
  };
}

/**
 * Atomically rotate a refresh token and detect token reuse across concurrent or replayed requests.
 *
 * When connected to MongoDB, wraps the rotation claim, user status check, replacement insert,
 * family revocation, and reuse-detection audit write in a single replica-set transaction so a
 * concurrent replay can never race past family revocation and leave an active token behind.
 */
export async function refreshSession({ rawRefreshToken, req }) {
  if (!rawRefreshToken) {
    throw new ApiError(401, "REFRESH_TOKEN_MISSING", "Refresh token is required");
  }

  const tokenHash = hashOpaqueToken(rawRefreshToken);
  const newRawRefreshToken = generateOpaqueToken(32);
  const newTokenHash = hashOpaqueToken(newRawRefreshToken);
  const now = new Date();

  let outcome = null;

  if (mongoose.connection?.readyState === 1 && typeof mongoose.startSession === "function") {
    for (let attempt = 1; attempt <= MAX_REFRESH_TX_RETRIES; attempt += 1) {
      const txSession = await mongoose.startSession();
      outcome = null;
      try {
        await txSession.withTransaction(async () => {
          outcome = null;
          outcome = await executeRefreshRotation({
            tokenHash,
            newTokenHash,
            now,
            req,
            session: txSession
          });
        });
        break;
      } catch (error) {
        if (isRetryableCallbackTransactionError(error) && attempt < MAX_REFRESH_TX_RETRIES) {
          continue;
        }
        if (isTransactionUnsupportedError(error)) {
          throw new ApiError(
            503,
            "DATABASE_TRANSACTIONS_REQUIRED",
            "MongoDB replica-set transactions are required for refresh-token rotation"
          );
        }
        throw error;
      } finally {
        await txSession.endSession();
      }
    }
  } else {
    if (env.NODE_ENV === "production") {
      throw new ApiError(
        503,
        "DATABASE_TRANSACTIONS_REQUIRED",
        "MongoDB replica-set transactions are required for refresh-token rotation"
      );
    }
    outcome = await executeRefreshRotation({
      tokenHash,
      newTokenHash,
      now,
      req,
      session: null
    });
  }

  if (!outcome || outcome.status !== "rotated") {
    throw (
      outcome?.error ||
      new ApiError(401, "INVALID_REFRESH_TOKEN", "Invalid or expired refresh token")
    );
  }

  const accessToken = signAccessToken({
    userId: String(outcome.user._id),
    role: outcome.user.role
  });
  const csrfToken = generateCsrfToken();

  return {
    user: sanitizeUser(outcome.user),
    accessToken,
    rawRefreshToken: newRawRefreshToken,
    csrfToken
  };
}

/**
 * Revoke the active refresh session on logout.
 */
export async function logoutUser({ rawRefreshToken, actor, req }) {
  if (rawRefreshToken) {
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    await RefreshToken.findOneAndUpdate(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: "logout" } }
    );
  }

  if (actor) {
    await recordAuditLog({
      actorId: actor._id,
      action: "USER_LOGOUT",
      entityType: "User",
      entityId: actor._id,
      before: null,
      after: { loggedOut: true },
      req
    });
  }
}

/**
 * Change the authenticated user's password and revoke all active refresh sessions.
 */
export async function changePassword({ userId, currentPassword, newPassword, req }) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user || !user.isActive) {
    throw new ApiError(403, "ACCOUNT_INACTIVE", "User account is inactive");
  }

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Current password is incorrect");
  }

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: "password_changed" } }
  );

  await recordAuditLog({
    actorId: user._id,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: user._id,
    before: null,
    after: { sessionsRevoked: true },
    req
  });
}
