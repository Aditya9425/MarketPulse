import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ROLES } from "../../src/constants/roles.js";
import User from "../../src/modules/users/user.model.js";
import RefreshToken from "../../src/modules/auth/refreshToken.model.js";
import Invitation from "../../src/modules/auth/invitation.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import {
  acceptInvitation,
  changePassword,
  createInvitation,
  loginUser,
  logoutUser,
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
    vi.restoreAllMocks();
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
    expect(reuseAudit.after).toEqual({ familyRevoked: true });
    await expect(AuditLog.updateOne({}, { action: "TAMPER" })).rejects.toThrow(/append-only/);
  });

  it("rotates cleanly when uncontended and revokes entire family on sequential reuse", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    await User.create({
      firstName: "Riya",
      lastName: "Verma",
      email: "riya-rot@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    const loginRes = await loginUser({
      email: "riya-rot@marketpulse.test",
      password: "UserPass123!"
    });

    const rotated = await refreshSession({ rawRefreshToken: loginRes.rawRefreshToken });
    expect(rotated.rawRefreshToken).not.toBe(loginRes.rawRefreshToken);
    expect(rotated.accessToken).toBeTruthy();

    const oldDoc = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(loginRes.rawRefreshToken)
    }).lean();
    const newDoc = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(rotated.rawRefreshToken)
    }).lean();

    expect(oldDoc.revokedReason).toBe("rotated");
    expect(oldDoc.replacedByTokenHash).toBe(newDoc.tokenHash);
    expect(newDoc.familyId).toBe(oldDoc.familyId);
    expect(newDoc.revokedAt).toBeNull();

    // Sequential reuse of the already-rotated original token must revoke the replacement
    await expect(
      refreshSession({ rawRefreshToken: loginRes.rawRefreshToken })
    ).rejects.toMatchObject({ code: "TOKEN_REUSE_DETECTED" });

    expect(await RefreshToken.countDocuments({ familyId: oldDoc.familyId, revokedAt: null })).toBe(
      0
    );
    const updatedNewDoc = await RefreshToken.findById(newDoc._id).lean();
    expect(updatedNewDoc.revokedReason).toBe("reuse_detected");

    const reuseAudit = await AuditLog.findOne({ action: "TOKEN_REFRESH_REUSE_DETECTED" }).lean();
    expect(reuseAudit).toBeTruthy();
    expect(reuseAudit.after).toEqual({ familyRevoked: true });
  });

  it("prevents active tokens from surviving across repeated concurrent replays (2-way & 3-way)", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    await User.create({
      firstName: "Kabir",
      lastName: "Sen",
      email: "kabir-race@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    for (let round = 0; round < 10; round += 1) {
      const loginRes = await loginUser({
        email: "kabir-race@marketpulse.test",
        password: "UserPass123!"
      });
      const initialDoc = await RefreshToken.findOne({
        tokenHash: hashOpaqueToken(loginRes.rawRefreshToken)
      }).lean();

      const attempts = round < 5 ? 2 : 3;
      const results = await Promise.allSettled(
        Array.from({ length: attempts }, () =>
          refreshSession({ rawRefreshToken: loginRes.rawRefreshToken })
        )
      );

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(attempts - 1);
      for (const failure of rejected) {
        expect(failure.reason.code).toBe("TOKEN_REUSE_DETECTED");
        expect(failure.reason.rawRefreshToken).toBeUndefined();
        expect(failure.reason.accessToken).toBeUndefined();
      }

      const activeInFamily = await RefreshToken.countDocuments({
        familyId: initialDoc.familyId,
        revokedAt: null
      });
      expect(activeInFamily).toBe(0);
    }
  }, 30_000);

  it("retries TransientTransactionError after an aborted attempt, cleans up every session, and leaves no duplicates", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    await User.create({
      firstName: "Meera",
      lastName: "Retry",
      email: "meera-retry@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    const loginRes = await loginUser({
      email: "meera-retry@marketpulse.test",
      password: "UserPass123!"
    });

    const origStartSession = mongoose.startSession.bind(mongoose);
    let sessionCall = 0;
    const endSpies = [];
    const startSessionSpy = vi.spyOn(mongoose, "startSession").mockImplementation(async () => {
      sessionCall += 1;
      const realSession = await origStartSession();
      const endSpy = vi.spyOn(realSession, "endSession");
      endSpies.push(endSpy);

      if (sessionCall === 1) {
        vi.spyOn(realSession, "withTransaction").mockImplementation(async (fn) => {
          // Run callback inside a real MongoDB transaction, abort & roll back, then
          // surface TransientTransactionError to verify the outer retry loop cleanly.
          realSession.startTransaction();
          try {
            await fn();
          } finally {
            if (realSession.inTransaction()) {
              await realSession.abortTransaction();
            }
          }
          const transientErr = new Error("WriteConflict");
          transientErr.code = 112;
          transientErr.errorLabels = ["TransientTransactionError"];
          throw transientErr;
        });
      }
      return realSession;
    });

    const rotated = await refreshSession({ rawRefreshToken: loginRes.rawRefreshToken });
    startSessionSpy.mockRestore();

    expect(sessionCall).toBe(2);
    expect(endSpies).toHaveLength(2);
    for (const spy of endSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
    expect(rotated.rawRefreshToken).not.toBe(loginRes.rawRefreshToken);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "TOKEN_REFRESH_REUSE_DETECTED" })).toBe(0);
  });

  it("does not rerun callback on UnknownTransactionCommitResult after an uncertain committed rotation or reuse detection", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    await User.create({
      firstName: "Nikhil",
      lastName: "Uncertain",
      email: "nikhil-uncertain@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    // Case A: normal rotation actually committed, then UnknownTransactionCommitResult escaped
    const loginA = await loginUser({
      email: "nikhil-uncertain@marketpulse.test",
      password: "UserPass123!"
    });
    const origStartSession = mongoose.startSession.bind(mongoose);
    let callsA = 0;
    let endSpyA;
    let spy = vi.spyOn(mongoose, "startSession").mockImplementation(async () => {
      callsA += 1;
      const realSession = await origStartSession();
      endSpyA = vi.spyOn(realSession, "endSession");
      const origWithTx = realSession.withTransaction.bind(realSession);
      vi.spyOn(realSession, "withTransaction").mockImplementation(async (fn) => {
        await origWithTx(fn);
        const uncertainErr = new Error("Uncertain commit outcome");
        uncertainErr.errorLabels = ["TransientTransactionError", "UnknownTransactionCommitResult"];
        throw uncertainErr;
      });
      return realSession;
    });

    await expect(refreshSession({ rawRefreshToken: loginA.rawRefreshToken })).rejects.toThrow(
      "Uncertain commit outcome"
    );
    spy.mockRestore();

    expect(callsA).toBe(1);
    expect(endSpyA).toHaveBeenCalledTimes(1);
    // Must NOT trigger false-positive family revocation or reuse audit log
    expect(await AuditLog.countDocuments({ action: "TOKEN_REFRESH_REUSE_DETECTED" })).toBe(0);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(1);

    // Case B: reuse detection actually committed, then UnknownTransactionCommitResult escaped
    const loginB = await loginUser({
      email: "nikhil-uncertain@marketpulse.test",
      password: "UserPass123!"
    });
    await refreshSession({ rawRefreshToken: loginB.rawRefreshToken });

    let callsB = 0;
    let endSpyB;
    spy = vi.spyOn(mongoose, "startSession").mockImplementation(async () => {
      callsB += 1;
      const realSession = await origStartSession();
      endSpyB = vi.spyOn(realSession, "endSession");
      const origWithTx = realSession.withTransaction.bind(realSession);
      vi.spyOn(realSession, "withTransaction").mockImplementation(async (fn) => {
        await origWithTx(fn);
        const uncertainErr = new Error("Uncertain reuse commit outcome");
        uncertainErr.errorLabels = ["UnknownTransactionCommitResult"];
        throw uncertainErr;
      });
      return realSession;
    });

    await expect(refreshSession({ rawRefreshToken: loginB.rawRefreshToken })).rejects.toThrow(
      "Uncertain reuse commit outcome"
    );
    spy.mockRestore();

    expect(callsB).toBe(1);
    expect(endSpyB).toHaveBeenCalledTimes(1);
    // Must NOT write a duplicate reuse-detection audit event
    expect(await AuditLog.countDocuments({ action: "TOKEN_REFRESH_REUSE_DETECTED" })).toBe(1);
    const loginBDoc = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(loginB.rawRefreshToken)
    }).lean();
    expect(
      await RefreshToken.countDocuments({ familyId: loginBDoc.familyId, revokedAt: null })
    ).toBe(0);
  });

  it("marks presented token as user_deactivated with null replacedByTokenHash when user is inactive mid-rotation", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    const user = await User.create({
      firstName: "Pooja",
      lastName: "Inactive",
      email: "pooja-inactive@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    const loginRes = await loginUser({
      email: "pooja-inactive@marketpulse.test",
      password: "UserPass123!"
    });
    const rotated = await refreshSession({ rawRefreshToken: loginRes.rawRefreshToken });

    await User.updateOne({ _id: user._id }, { $set: { isActive: false } });

    await expect(
      refreshSession({ rawRefreshToken: rotated.rawRefreshToken })
    ).rejects.toMatchObject({ statusCode: 403, code: "ACCOUNT_INACTIVE" });

    const firstTokenDoc = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(loginRes.rawRefreshToken)
    }).lean();
    const secondTokenDoc = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(rotated.rawRefreshToken)
    }).lean();

    // Earlier legitimate rotation metadata stays intact
    expect(firstTokenDoc.revokedReason).toBe("rotated");
    expect(firstTokenDoc.replacedByTokenHash).toBe(secondTokenDoc.tokenHash);

    // Presented token during deactivation accurately records user_deactivated and no phantom hash
    expect(secondTokenDoc.revokedAt).toBeInstanceOf(Date);
    expect(secondTokenDoc.revokedReason).toBe("user_deactivated");
    expect(secondTokenDoc.replacedByTokenHash).toBeNull();
    expect(
      await RefreshToken.countDocuments({ familyId: firstTokenDoc.familyId, revokedAt: null })
    ).toBe(0);
    expect(await AuditLog.countDocuments({ action: "TOKEN_REFRESH_REUSE_DETECTED" })).toBe(0);
  });

  it("rolls back reuse-detection audit event if the transaction fails before commit", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    await User.create({
      firstName: "Dev",
      lastName: "Abort",
      email: "dev-abort@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    const loginRes = await loginUser({
      email: "dev-abort@marketpulse.test",
      password: "UserPass123!"
    });
    const rotated = await refreshSession({ rawRefreshToken: loginRes.rawRefreshToken });

    // Force AuditLog.create inside the transaction to fail so the tx aborts cleanly
    vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("Simulated audit write failure"));

    await expect(refreshSession({ rawRefreshToken: loginRes.rawRefreshToken })).rejects.toThrow(
      "Simulated audit write failure"
    );

    // Both the reuse audit event AND the family revocation rolled back together
    expect(await AuditLog.countDocuments({ action: "TOKEN_REFRESH_REUSE_DETECTED" })).toBe(0);
    expect(
      await RefreshToken.countDocuments({
        tokenHash: hashOpaqueToken(rotated.rawRefreshToken),
        revokedAt: null
      })
    ).toBe(1);
  });

  it("preserves logout and password-change revocation behavior on real MongoDB", async () => {
    const passwordHash = await hashPassword("UserPass123!");
    const user = await User.create({
      firstName: "Anil",
      lastName: "Revoke",
      email: "anil-revoke@marketpulse.test",
      passwordHash,
      role: ROLES.SALES_REPRESENTATIVE,
      isActive: true
    });

    const session1 = await loginUser({
      email: "anil-revoke@marketpulse.test",
      password: "UserPass123!"
    });
    await logoutUser({ rawRefreshToken: session1.rawRefreshToken, actor: user });
    const loggedOutDoc = await RefreshToken.findOne({
      tokenHash: hashOpaqueToken(session1.rawRefreshToken)
    }).lean();
    expect(loggedOutDoc.revokedReason).toBe("logout");

    await loginUser({ email: "anil-revoke@marketpulse.test", password: "UserPass123!" });
    await loginUser({ email: "anil-revoke@marketpulse.test", password: "UserPass123!" });
    expect(await RefreshToken.countDocuments({ userId: user._id, revokedAt: null })).toBe(2);

    await changePassword({
      userId: user._id,
      currentPassword: "UserPass123!",
      newPassword: "NewStrongPass456!"
    });
    expect(await RefreshToken.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    const pwdRevokedCount = await RefreshToken.countDocuments({
      userId: user._id,
      revokedReason: "password_changed"
    });
    expect(pwdRevokedCount).toBe(2);
  });
});
