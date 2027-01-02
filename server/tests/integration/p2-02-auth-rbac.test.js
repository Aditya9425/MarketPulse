import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { ROLES } from "../../src/constants/roles.js";
import { hashPassword, verifyPassword } from "../../src/utils/password.js";
import { hashOpaqueToken, signAccessToken } from "../../src/utils/tokens.js";
import User from "../../src/modules/users/user.model.js";
import RefreshToken from "../../src/modules/auth/refreshToken.model.js";
import Invitation from "../../src/modules/auth/invitation.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";

function extractCookies(setCookieHeaders = []) {
  const jar = {};
  for (const header of setCookieHeaders) {
    const [pair] = header.split(";");
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      jar[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
    }
  }
  return jar;
}

function buildCookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function mockFindByIdLean(userDoc) {
  return vi.spyOn(User, "findById").mockReturnValue({
    select: vi.fn().mockReturnValue({
      lean: vi.fn().mockResolvedValue(userDoc)
    }),
    lean: vi.fn().mockResolvedValue(userDoc)
  });
}

describe("P2-02 Auth APIs, Refresh Rotation, CSRF & RBAC Integration Tests", () => {
  const adminId = new mongoose.Types.ObjectId();
  const repId = new mongoose.Types.ObjectId();

  const adminUser = {
    _id: adminId,
    firstName: "Aarav",
    lastName: "Shah",
    email: "admin@marketpulse.test",
    role: ROLES.ADMIN,
    managerId: null,
    isActive: true,
    emailVerifiedAt: new Date()
  };

  const repUser = {
    _id: repId,
    firstName: "Neha",
    lastName: "Joshi",
    email: "neha@marketpulse.test",
    role: ROLES.SALES_REPRESENTATIVE,
    managerId: null,
    isActive: true,
    emailVerifiedAt: new Date()
  };

  beforeEach(() => {
    vi.spyOn(AuditLog, "create").mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Login, Me, Logout & Inactive User Rejection", () => {
    it("logs in with valid credentials and sets HttpOnly access/refresh + CSRF cookies", async () => {
      const passwordHash = await hashPassword("JewelERP!2026");
      const userDoc = {
        ...adminUser,
        passwordHash,
        save: vi.fn().mockResolvedValue(true)
      };

      vi.spyOn(User, "findOne").mockReturnValue({
        select: vi.fn().mockResolvedValue(userDoc)
      });
      vi.spyOn(RefreshToken, "create").mockResolvedValue({});

      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "admin@marketpulse.test", password: "JewelERP!2026" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe("admin@marketpulse.test");
      expect(res.body.data.user.passwordHash).toBeUndefined();

      const setCookies = res.headers["set-cookie"] || [];
      expect(
        setCookies.some((c) => c.startsWith("mp_access_token=") && c.includes("HttpOnly"))
      ).toBe(true);
      expect(
        setCookies.some((c) => c.startsWith("mp_refresh_token=") && c.includes("HttpOnly"))
      ).toBe(true);
      expect(setCookies.some((c) => c.startsWith("mp_csrf_token="))).toBe(true);
      const jar = extractCookies(setCookies);
      expect(res.body.data.csrfToken).toBe(jar.mp_csrf_token);
    });

    it("returns generic 401 for wrong password and 403 for inactive user", async () => {
      const passwordHash = await hashPassword("JewelERP!2026");
      vi.spyOn(User, "findOne")
        .mockReturnValueOnce({
          select: vi.fn().mockResolvedValue({ ...adminUser, passwordHash })
        })
        .mockReturnValueOnce({
          select: vi.fn().mockResolvedValue({ ...adminUser, isActive: false, passwordHash })
        });

      const wrongPass = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "admin@marketpulse.test", password: "WrongPassword123!" });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.error.code).toBe("INVALID_CREDENTIALS");

      const inactive = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "admin@marketpulse.test", password: "JewelERP!2026" });
      expect(inactive.status).toBe(403);
      expect(inactive.body.error.code).toBe("ACCOUNT_INACTIVE");
    });

    it("rejects inactive user on /me even with an otherwise valid JWT", async () => {
      const token = signAccessToken({ userId: String(repId), role: ROLES.SALES_REPRESENTATIVE });
      mockFindByIdLean({ ...repUser, isActive: false });

      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", `mp_access_token=${token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("ACCOUNT_INACTIVE");
    });

    it("revokes refresh token on logout and clears cookies", async () => {
      const token = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      mockFindByIdLean(adminUser);
      const revokeSpy = vi.spyOn(RefreshToken, "findOneAndUpdate").mockResolvedValue({});

      const res = await request(app)
        .post("/api/v1/auth/logout")
        .set("Cookie", `mp_access_token=${token}; mp_refresh_token=raw-rt; mp_csrf_token=csrf-123`)
        .set("X-CSRF-Token", "csrf-123");

      expect(res.status).toBe(200);
      expect(revokeSpy).toHaveBeenCalledWith(
        { tokenHash: hashOpaqueToken("raw-rt"), revokedAt: null },
        expect.objectContaining({
          $set: expect.objectContaining({ revokedReason: "logout" })
        })
      );
    });
  });

  describe("CSRF & Origin Protection", () => {
    it("rejects state-changing requests with missing or mismatched CSRF token or disallowed Origin", async () => {
      const token = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      mockFindByIdLean(adminUser);

      const missingCsrf = await request(app)
        .post("/api/v1/auth/logout")
        .set("Cookie", `mp_access_token=${token}; mp_csrf_token=csrf-123`);
      expect(missingCsrf.status).toBe(403);
      expect(missingCsrf.body.error.code).toBe("CSRF_TOKEN_INVALID");

      const badOrigin = await request(app)
        .post("/api/v1/auth/logout")
        .set("Origin", "https://evil.example.com")
        .set("Cookie", `mp_access_token=${token}; mp_csrf_token=csrf-123`)
        .set("X-CSRF-Token", "csrf-123");
      expect(badOrigin.status).toBe(403);

      // H-03: Origin/Referer enforcement on /login and /invitations/accept
      const loginBadOrigin = await request(app)
        .post("/api/v1/auth/login")
        .set("Origin", "https://evil.example.com")
        .send({ email: "admin@marketpulse.test", password: "JewelERP!2026" });
      expect(loginBadOrigin.status).toBe(403);
      expect(loginBadOrigin.body.error.code).toBe("CORS_ORIGIN_DENIED");

      const acceptBadReferer = await request(app)
        .post("/api/v1/auth/invitations/accept")
        .set("Referer", "https://evil.example.com/phish")
        .send({
          token: "a".repeat(32),
          firstName: "Priya",
          lastName: "Verma",
          password: "StrongPassword123!"
        });
      expect(acceptBadReferer.status).toBe(403);
      expect(acceptBadReferer.body.error.code).toBe("CSRF_ORIGIN_DENIED");

      // Valid Origin on /invitations/accept reaches validation/service layer
      vi.spyOn(Invitation, "findOneAndUpdate").mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue(null)
      });
      const acceptValidOrigin = await request(app)
        .post("/api/v1/auth/invitations/accept")
        .set("Origin", "http://localhost:5173")
        .send({
          token: "a".repeat(32),
          firstName: "Priya",
          lastName: "Verma",
          password: "StrongPassword123!"
        });
      expect(acceptValidOrigin.status).toBe(400);
      expect(acceptValidOrigin.body.error.code).toBe("INVITATION_INVALID_OR_EXPIRED");
    });
  });

  describe("Refresh Token Rotation, Reuse Detection & Concurrency", () => {
    it("rotates refresh token atomically and revokes family on token reuse / concurrent replay", async () => {
      const familyId = "family-123";
      const tokenRecord = {
        _id: new mongoose.Types.ObjectId(),
        userId: adminId,
        tokenHash: hashOpaqueToken("rt-1"),
        familyId,
        revokedAt: null
      };

      // First call succeeds (atomic findOneAndUpdate returns record); second concurrent call gets null
      vi.spyOn(RefreshToken, "findOneAndUpdate")
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(tokenRecord) })
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) });

      vi.spyOn(RefreshToken, "findOne").mockReturnValue({
        lean: vi
          .fn()
          .mockResolvedValue({ ...tokenRecord, revokedAt: new Date(), revokedReason: "rotated" })
      });
      const revokeFamilySpy = vi.spyOn(RefreshToken, "updateMany").mockResolvedValue({});
      vi.spyOn(RefreshToken, "create").mockResolvedValue({});
      vi.spyOn(User, "findById").mockReturnValue({
        lean: vi.fn().mockResolvedValue(adminUser)
      });

      const [res1, res2] = await Promise.all([
        request(app)
          .post("/api/v1/auth/refresh")
          .set("Cookie", "mp_refresh_token=rt-1; mp_csrf_token=csrf-1")
          .set("X-CSRF-Token", "csrf-1"),
        request(app)
          .post("/api/v1/auth/refresh")
          .set("Cookie", "mp_refresh_token=rt-1; mp_csrf_token=csrf-1")
          .set("X-CSRF-Token", "csrf-1")
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 401]);

      const failed = res1.status === 401 ? res1 : res2;
      expect(failed.body.error.code).toBe("TOKEN_REUSE_DETECTED");
      expect(revokeFamilySpy).toHaveBeenCalledWith(
        { familyId, revokedAt: null },
        expect.objectContaining({
          $set: expect.objectContaining({ revokedReason: "reuse_detected" })
        })
      );
      expect(AuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({ action: "TOKEN_REFRESH_REUSE_DETECTED" })
      );
    });
  });

  describe("Invitation Workflow & Admin User Management RBAC", () => {
    it("allows Admin to create invitation and blocks non-admin", async () => {
      const repToken = signAccessToken({ userId: String(repId), role: ROLES.SALES_REPRESENTATIVE });
      mockFindByIdLean(repUser);

      const forbidden = await request(app)
        .post("/api/v1/auth/invitations")
        .set("Cookie", `mp_access_token=${repToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1")
        .send({ email: "new@marketpulse.test", role: ROLES.SALES_REPRESENTATIVE });
      expect(forbidden.status).toBe(403);

      const adminToken = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      mockFindByIdLean(adminUser);
      vi.spyOn(User, "findOne").mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });
      vi.spyOn(Invitation, "updateMany").mockResolvedValue({});
      vi.spyOn(Invitation, "create").mockResolvedValue({
        _id: new mongoose.Types.ObjectId(),
        email: "new@marketpulse.test",
        role: ROLES.SALES_REPRESENTATIVE,
        managerId: null,
        expiresAt: new Date(Date.now() + 86400000),
        createdAt: new Date()
      });

      const created = await request(app)
        .post("/api/v1/auth/invitations")
        .set("Cookie", `mp_access_token=${adminToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1")
        .send({ email: "new@marketpulse.test", role: ROLES.SALES_REPRESENTATIVE });

      expect(created.status).toBe(201);
      expect(created.body.data.inviteToken).toHaveLength(64);
    });

    it("rejects expired or already-used invitations on accept", async () => {
      vi.spyOn(Invitation, "findOneAndUpdate").mockReturnValue({
        lean: vi.fn().mockResolvedValue(null)
      });

      const res = await request(app)
        .post("/api/v1/auth/invitations/accept")
        .send({
          token: "a".repeat(32),
          firstName: "Priya",
          lastName: "Verma",
          password: "StrongPassword123!"
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVITATION_INVALID_OR_EXPIRED");
    });

    it("blocks non-admin from user management and audit logs; revokes sessions on admin deactivation", async () => {
      const repToken = signAccessToken({ userId: String(repId), role: ROLES.SALES_REPRESENTATIVE });
      mockFindByIdLean(repUser);

      const usersForbidden = await request(app)
        .get("/api/v1/users")
        .set("Cookie", `mp_access_token=${repToken}`);
      expect(usersForbidden.status).toBe(403);

      const auditForbidden = await request(app)
        .get("/api/v1/audit-logs")
        .set("Cookie", `mp_access_token=${repToken}`);
      expect(auditForbidden.status).toBe(403);

      // Admin deactivates repUser
      const adminToken = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      const targetDoc = {
        ...repUser,
        save: vi.fn().mockResolvedValue(true),
        toJSON: () => ({ ...repUser, isActive: false })
      };
      vi.spyOn(User, "findById")
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(adminUser) })
        })
        .mockReturnValueOnce({ select: vi.fn().mockResolvedValue(targetDoc) });

      const revokeSpy = vi.spyOn(RefreshToken, "updateMany").mockResolvedValue({});

      const deactivated = await request(app)
        .patch(`/api/v1/users/${repId}/status`)
        .set("Cookie", `mp_access_token=${adminToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1")
        .send({ isActive: false });

      expect(deactivated.status).toBe(200);
      expect(deactivated.body.data.user.isActive).toBe(false);
      expect(revokeSpy).toHaveBeenCalledWith(
        { userId: repId, revokedAt: null },
        expect.objectContaining({
          $set: expect.objectContaining({ revokedReason: "user_deactivated" })
        })
      );
    });

    it("validates managerId on role update, logs change, and rejects invalid/non-manager targets", async () => {
      const managerId = new mongoose.Types.ObjectId();
      const adminToken = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      const targetDoc = {
        ...repUser,
        save: vi.fn().mockResolvedValue(true),
        toJSON: () => ({ ...repUser, managerId })
      };

      vi.spyOn(User, "findById")
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(adminUser) })
        })
        .mockReturnValueOnce({ select: vi.fn().mockResolvedValue(targetDoc) })
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue({
              _id: managerId,
              role: ROLES.SALES_MANAGER,
              isActive: true
            })
          })
        });

      const assigned = await request(app)
        .patch(`/api/v1/users/${repId}/role`)
        .set("Cookie", `mp_access_token=${adminToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1")
        .send({ role: ROLES.SALES_REPRESENTATIVE, managerId: String(managerId) });

      expect(assigned.status).toBe(200);
      expect(AuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "USER_ROLE_CHANGED",
          after: expect.objectContaining({ managerId: String(managerId) })
        })
      );

      // Reject non-manager as managerId
      vi.spyOn(User, "findById")
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(adminUser) })
        })
        .mockReturnValueOnce({ select: vi.fn().mockResolvedValue(targetDoc) })
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue({
              _id: managerId,
              role: ROLES.SALES_REPRESENTATIVE,
              isActive: true
            })
          })
        });

      const invalidMgr = await request(app)
        .patch(`/api/v1/users/${repId}/role`)
        .set("Cookie", `mp_access_token=${adminToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1")
        .send({ role: ROLES.SALES_REPRESENTATIVE, managerId: String(managerId) });

      expect(invalidMgr.status).toBe(422);
      expect(invalidMgr.body.error.code).toBe("INVALID_MANAGER");
    });

    it("enforces Admin-only password reset, rejects self-reset, revokes sessions, and audits safely", async () => {
      const repToken = signAccessToken({ userId: String(repId), role: ROLES.SALES_REPRESENTATIVE });
      mockFindByIdLean(repUser);

      const forbidden = await request(app)
        .post(`/api/v1/users/${adminId}/password-reset`)
        .set("Cookie", `mp_access_token=${repToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1");
      expect(forbidden.status).toBe(403);

      const adminToken = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      mockFindByIdLean(adminUser);

      const selfReset = await request(app)
        .post(`/api/v1/users/${adminId}/password-reset`)
        .set("Cookie", `mp_access_token=${adminToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1");
      expect(selfReset.status).toBe(409);
      expect(selfReset.body.error.code).toBe("SELF_PASSWORD_RESET_FORBIDDEN");

      const targetDoc = {
        ...repUser,
        passwordHash: "old-hash",
        mustChangePassword: false,
        save: vi.fn().mockResolvedValue(true),
        toJSON: () => ({ ...repUser, mustChangePassword: true })
      };

      vi.spyOn(User, "findById")
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(adminUser) })
        })
        .mockReturnValueOnce({ select: vi.fn().mockResolvedValue(targetDoc) });

      const revokeSpy = vi.spyOn(RefreshToken, "updateMany").mockResolvedValue({});

      const resetRes = await request(app)
        .post(`/api/v1/users/${repId}/password-reset`)
        .set("Cookie", `mp_access_token=${adminToken}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1");

      expect(resetRes.status).toBe(200);
      const tempPass = resetRes.body.data.temporaryPassword;
      expect(tempPass).toHaveLength(16);
      expect(targetDoc.mustChangePassword).toBe(true);
      await expect(verifyPassword(tempPass, targetDoc.passwordHash)).resolves.toBe(true);
      expect(revokeSpy).toHaveBeenCalledWith(
        { userId: repId, revokedAt: null },
        expect.objectContaining({
          $set: expect.objectContaining({ revokedReason: "admin_revoked" })
        })
      );
      expect(AuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ADMIN_PASSWORD_RESET",
          entityType: "User",
          entityId: repId,
          after: expect.objectContaining({ mustChangePassword: true, sessionsRevoked: true })
        })
      );
      const auditCall = AuditLog.create.mock.calls.find(
        ([arg]) => arg.action === "ADMIN_PASSWORD_RESET"
      )?.[0];
      expect(JSON.stringify(auditCall)).not.toContain(tempPass);
      expect(JSON.stringify(auditCall)).not.toContain(targetDoc.passwordHash);
    });

    it("enforces mustChangePassword on business/admin APIs and clears it on change-password", async () => {
      const tempHash = await hashPassword("TempPass123!ABCD");
      const forcedUser = {
        ...adminUser,
        mustChangePassword: true,
        passwordHash: tempHash,
        save: vi.fn().mockResolvedValue(true)
      };

      const token = signAccessToken({ userId: String(adminId), role: ROLES.ADMIN });
      mockFindByIdLean(forcedUser);

      // Blocked on normal/admin APIs
      const blockedUsers = await request(app)
        .get("/api/v1/users")
        .set("Cookie", `mp_access_token=${token}`);
      expect(blockedUsers.status).toBe(403);
      expect(blockedUsers.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");

      // Allowed on /auth/me
      const allowedMe = await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", `mp_access_token=${token}`);
      expect(allowedMe.status).toBe(200);
      expect(allowedMe.body.data.user.mustChangePassword).toBe(true);

      // Allowed on /auth/change-password and clears mustChangePassword + invalidates temp password
      vi.spyOn(User, "findById")
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(forcedUser) })
        })
        .mockReturnValueOnce({ select: vi.fn().mockResolvedValue(forcedUser) });
      const revokeSpy = vi.spyOn(RefreshToken, "updateMany").mockResolvedValue({});

      const changeRes = await request(app)
        .post("/api/v1/auth/change-password")
        .set("Cookie", `mp_access_token=${token}; mp_csrf_token=csrf-1`)
        .set("X-CSRF-Token", "csrf-1")
        .send({ currentPassword: "TempPass123!ABCD", newPassword: "NewStrongPassword!99" });

      expect(changeRes.status).toBe(200);
      expect(forcedUser.mustChangePassword).toBe(false);
      await expect(verifyPassword("TempPass123!ABCD", forcedUser.passwordHash)).resolves.toBe(
        false
      );
      await expect(verifyPassword("NewStrongPassword!99", forcedUser.passwordHash)).resolves.toBe(
        true
      );
      expect(revokeSpy).toHaveBeenCalledWith(
        { userId: adminId, revokedAt: null },
        expect.objectContaining({
          $set: expect.objectContaining({ revokedReason: "password_changed" })
        })
      );
    });
  });

  describe("Helper sanity", () => {
    it("parses cookie headers cleanly", () => {
      const jar = extractCookies(["a=1; Path=/; HttpOnly", "b=2; Path=/"]);
      expect(buildCookieHeader(jar)).toBe("a=1; b=2");
    });
  });
});
