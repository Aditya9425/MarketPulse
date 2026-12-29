import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ROLES } from "../../src/constants/roles.js";
import User from "../../src/modules/users/user.model.js";
import RefreshToken from "../../src/modules/auth/refreshToken.model.js";
import Invitation from "../../src/modules/auth/invitation.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import {
  acceptInvitation,
  createInvitation,
  loginUser,
  refreshSession
} from "../../src/modules/auth/auth.service.js";
import { hashPassword } from "../../src/utils/password.js";
import { hashOpaqueToken } from "../../src/utils/tokens.js";
import { assertIsolatedTestDb, connectIsolatedTestDb } from "../helpers/assertIsolatedTestDb.js";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI?.trim();

describe.skipIf(!TEST_MONGODB_URI)("H-01 Real MongoDB Integration Tests (TEST_MONGODB_URI)", () => {
  beforeAll(async () => {
    await connectIsolatedTestDb(mongoose, TEST_MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      RefreshToken.syncIndexes(),
      Invitation.syncIndexes(),
      AuditLog.syncIndexes()
    ]);
  });

  afterEach(async () => {
    await assertIsolatedTestDb(mongoose.connection);
    await Promise.all([
      RefreshToken.deleteMany({}),
      Invitation.deleteMany({}),
      User.deleteMany({}),
      AuditLog.collection.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  it("enforces unique email, unique tokenHash constraints, and RefreshToken TTL index", async () => {
    const passwordHash = await hashPassword("StrongPass123!");
    const user = await User.create({
      firstName: "Aarav",
      lastName: "Shah",
      email: "unique@marketpulse.test",
      passwordHash,
      role: ROLES.ADMIN
    });

    await expect(
      User.create({
        firstName: "Dup",
        lastName: "User",
        email: "UNIQUE@marketpulse.test",
        passwordHash,
        role: ROLES.ADMIN
      })
    ).rejects.toThrow(/E11000/);

    const rtHash = hashOpaqueToken("rt-unique-1");
    await RefreshToken.create({
      userId: user._id,
      tokenHash: rtHash,
      familyId: "fam-1",
      expiresAt: new Date(Date.now() + 60_000)
    });
    await expect(
      RefreshToken.create({
        userId: user._id,
        tokenHash: rtHash,
        familyId: "fam-2",
        expiresAt: new Date(Date.now() + 60_000)
      })
    ).rejects.toThrow(/E11000/);

    const invHash = hashOpaqueToken("inv-unique-1");
    await Invitation.create({
      email: "inv@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      tokenHash: invHash,
      invitedBy: user._id,
      expiresAt: new Date(Date.now() + 60_000)
    });
    await expect(
      Invitation.create({
        email: "inv2@marketpulse.test",
        role: ROLES.SALES_REPRESENTATIVE,
        tokenHash: invHash,
        invitedBy: user._id,
        expiresAt: new Date(Date.now() + 60_000)
      })
    ).rejects.toThrow(/E11000/);

    const indexes = await RefreshToken.collection.indexes();
    const ttlIndex = indexes.find(
      (idx) => idx.key?.expiresAt === 1 && idx.expireAfterSeconds === 0
    );
    expect(ttlIndex).toBeDefined();
  });

  it("allows exactly one concurrent acceptInvitation call to succeed", async () => {
    const passwordHash = await hashPassword("AdminPass123!");
    const admin = await User.create({
      firstName: "Admin",
      lastName: "One",
      email: "admin-db@marketpulse.test",
      passwordHash,
      role: ROLES.ADMIN
    });

    const { inviteToken } = await createInvitation({
      email: "concurrent@marketpulse.test",
      role: ROLES.SALES_REPRESENTATIVE,
      actor: admin
    });

    const results = await Promise.allSettled([
      acceptInvitation({
        token: inviteToken,
        firstName: "Rep",
        lastName: "One",
        password: "StrongPassword123!"
      }),
      acceptInvitation({
        token: inviteToken,
        firstName: "Rep",
        lastName: "Two",
        password: "StrongPassword123!"
      })
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it("handles concurrent refresh rotation atomically and revokes token family on reuse", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    await User.create({
      firstName: "Neha",
      lastName: "Joshi",
      email: "neha-db@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    const loginRes = await loginUser({
      email: "neha-db@marketpulse.test",
      password: "UserPass123!"
    });

    const results = await Promise.allSettled([
      refreshSession({ rawRefreshToken: loginRes.rawRefreshToken }),
      refreshSession({ rawRefreshToken: loginRes.rawRefreshToken })
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.code).toBe("TOKEN_REUSE_DETECTED");

    const activeTokens = await RefreshToken.countDocuments({ revokedAt: null });
    expect(activeTokens).toBe(0);

    const reuseAudit = await AuditLog.findOne({ action: "TOKEN_REFRESH_REUSE_DETECTED" }).lean();
    expect(reuseAudit).toBeTruthy();
    await expect(AuditLog.updateOne({}, { action: "TAMPER" })).rejects.toThrow(/append-only/);
  });
});
