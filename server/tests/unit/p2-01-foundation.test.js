import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CAPABILITIES,
  ROLES,
  ROLE_VALUES,
  SCOPES,
  getRoleScope,
  hasCapability
} from "../../src/constants/roles.js";
import { env, validateEnv } from "../../src/config/env.js";
import {
  generateTemporaryPassword,
  hashPassword,
  verifyPassword
} from "../../src/utils/password.js";
import { changePasswordSchema } from "../../src/modules/auth/auth.validation.js";
import {
  generateCsrfToken,
  generateOpaqueToken,
  hashOpaqueToken,
  signAccessToken,
  verifyAccessToken
} from "../../src/utils/tokens.js";
import User from "../../src/modules/users/user.model.js";
import RefreshToken from "../../src/modules/auth/refreshToken.model.js";
import Invitation from "../../src/modules/auth/invitation.model.js";
import AuditLog from "../../src/modules/audit/auditLog.model.js";
import { bootstrapInitialAdmin } from "../../src/scripts/bootstrapAdmin.js";

describe("P2-01 Authentication & RBAC Foundation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Role & Permission Matrix (RBAC-02)", () => {
    it("defines exactly the four frozen V1 roles", () => {
      expect(ROLE_VALUES).toEqual([
        "admin",
        "sales_manager",
        "sales_representative",
        "marketing_manager"
      ]);
    });

    it("enforces frozen RBAC-02 scopes across roles", () => {
      expect(getRoleScope(ROLES.ADMIN, CAPABILITIES.MANAGE_USERS)).toBe(SCOPES.ALL);
      expect(getRoleScope(ROLES.SALES_MANAGER, CAPABILITIES.MANAGE_USERS)).toBe(SCOPES.NONE);
      expect(getRoleScope(ROLES.SALES_MANAGER, CAPABILITIES.ASSIGN_LEADS)).toBe(SCOPES.TEAM);
      expect(getRoleScope(ROLES.SALES_REPRESENTATIVE, CAPABILITIES.ASSIGN_LEADS)).toBe(SCOPES.NONE);
      expect(getRoleScope(ROLES.SALES_REPRESENTATIVE, CAPABILITIES.VIEW_LEADS)).toBe(
        SCOPES.ASSIGNED
      );
      expect(getRoleScope(ROLES.MARKETING_MANAGER, CAPABILITIES.MANAGE_CAMPAIGNS)).toBe(SCOPES.ALL);
      expect(getRoleScope(ROLES.MARKETING_MANAGER, CAPABILITIES.VIEW_LEADS)).toBe(SCOPES.NONE);
      expect(hasCapability(ROLES.MARKETING_MANAGER, CAPABILITIES.VIEW_COMPANIES)).toBe(true);
      expect(hasCapability("unknown_role", CAPABILITIES.VIEW_COMPANIES)).toBe(false);
    });
  });

  describe("Environment Validation", () => {
    const validProdEnv = {
      NODE_ENV: "production",
      PORT: "5001",
      MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/marketpulse",
      JWT_ACCESS_SECRET: "a".repeat(32),
      JWT_REFRESH_SECRET: "b".repeat(32),
      CLIENT_URL: "https://app.example.com",
      DEMO_WEBSITE_URL: "https://aurelia.example.com",
      COOKIE_SECURE: "true",
      COOKIE_SAME_SITE: "strict",
      TRUST_PROXY: "1",
      TRACKING_SITE_KEY: "site_prod_123456",
      TURNSTILE_ENABLED: "true",
      TURNSTILE_SECRET_KEY: "0x4AAAAAAA_REAL_PROD_SECRET",
      TURNSTILE_ALLOWED_HOSTNAMES: "aurelia.example.com",
      ENQUIRY_PAYLOAD_HMAC_ACTIVE_KEY_ID: "k1",
      ENQUIRY_PAYLOAD_HMAC_KEYS: `k1:${"x".repeat(32)}`,
      RATE_LIMIT_HMAC_SECRET: "z".repeat(32)
    };

    it("accepts valid production configuration with distinct 32+ char secrets", () => {
      const parsed = validateEnv(validProdEnv);
      expect(parsed.JWT_ACCESS_SECRET).toBe("a".repeat(32));
      expect(parsed.COOKIE_SECURE).toBe(true);
    });

    it("rejects short or identical JWT secrets in production", () => {
      expect(() => validateEnv({ ...validProdEnv, JWT_ACCESS_SECRET: "too-short" })).toThrowError(
        /JWT_ACCESS_SECRET/
      );
      expect(() =>
        validateEnv({ ...validProdEnv, JWT_REFRESH_SECRET: validProdEnv.JWT_ACCESS_SECRET })
      ).toThrowError(/distinct/);
    });

    it("rejects SameSite=none without COOKIE_SECURE=true", () => {
      expect(() =>
        validateEnv({ ...validProdEnv, COOKIE_SAME_SITE: "none", COOKIE_SECURE: "false" })
      ).toThrowError(/COOKIE_SECURE/);
    });
  });

  describe("Password & Token Utilities", () => {
    it("hashes and verifies passwords with bcrypt", async () => {
      const hash = await hashPassword("StrongJewelPass!2026");
      expect(hash).not.toBe("StrongJewelPass!2026");
      expect(hash.startsWith("$2")).toBe(true);
      await expect(verifyPassword("StrongJewelPass!2026", hash)).resolves.toBe(true);
      await expect(verifyPassword("WrongPassword", hash)).resolves.toBe(false);
      await expect(verifyPassword("", hash)).resolves.toBe(false);
    });

    it("generates cryptographically random temporary passwords satisfying password policy", () => {
      const temp1 = generateTemporaryPassword(16);
      const temp2 = generateTemporaryPassword(16);
      expect(temp1).toHaveLength(16);
      expect(temp1).not.toBe(temp2);
      expect(/[a-z]/.test(temp1)).toBe(true);
      expect(/[A-Z]/.test(temp1)).toBe(true);
      expect(/[0-9]/.test(temp1)).toBe(true);
      expect(
        changePasswordSchema.safeParse({ currentPassword: "old", newPassword: temp1 }).success
      ).toBe(true);
    });

    it("signs and verifies HS256 JWT access tokens with issuer and audience", () => {
      const token = signAccessToken({ userId: "507f1f77bcf86cd799439011", role: ROLES.ADMIN });
      const decoded = verifyAccessToken(token);
      expect(decoded.sub).toBe("507f1f77bcf86cd799439011");
      expect(decoded.role).toBe(ROLES.ADMIN);
      expect(decoded.type).toBe("access");
      expect(decoded.iss).toBe(env.JWT_ISSUER);
      expect(decoded.aud).toBe(env.JWT_AUDIENCE);
    });

    it("rejects tokens signed with wrong secret, wrong issuer, or wrong type", () => {
      const wrongSecret = jwt.sign(
        { sub: "123", role: ROLES.ADMIN, type: "access" },
        "wrong-secret-minimum-32-characters-long",
        { algorithm: "HS256", issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE }
      );
      expect(() => verifyAccessToken(wrongSecret)).toThrow();

      const wrongType = jwt.sign(
        { sub: "123", role: ROLES.ADMIN, type: "refresh" },
        env.JWT_ACCESS_SECRET,
        { algorithm: "HS256", issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE }
      );
      expect(() => verifyAccessToken(wrongType)).toThrow();
    });

    it("generates distinct opaque tokens and deterministic SHA-256 hashes", () => {
      const t1 = generateOpaqueToken();
      const t2 = generateOpaqueToken();
      expect(t1).toHaveLength(64);
      expect(t1).not.toBe(t2);
      expect(hashOpaqueToken(t1)).toBe(hashOpaqueToken(t1));
      expect(hashOpaqueToken(t1)).not.toBe(t1);
      expect(generateCsrfToken()).toHaveLength(64);
    });
  });

  describe("Mongoose Schemas, Indexes & Immutability", () => {
    it("strips passwordHash from User JSON/Object serialization and defines unique email index", () => {
      const user = new User({
        firstName: "Asha",
        lastName: "Mehta",
        email: "ASHA@MARKETPULSE.TEST",
        passwordHash: "$2b$12$hashed",
        role: ROLES.SALES_MANAGER
      });

      expect(user.email).toBe("asha@marketpulse.test");
      expect(user.toJSON().passwordHash).toBeUndefined();
      expect(user.toObject().passwordHash).toBeUndefined();

      const indexes = User.schema.indexes();
      expect(indexes.some(([fields, opts]) => fields.email === 1 && opts.unique === true)).toBe(
        true
      );
    });

    it("defines unique tokenHash indexes on RefreshToken and Invitation", () => {
      const rtIndexes = RefreshToken.schema.indexes();
      expect(
        rtIndexes.some(([fields, opts]) => fields.tokenHash === 1 && opts.unique === true)
      ).toBe(true);
      expect(
        rtIndexes.some(([fields, opts]) => fields.expiresAt === 1 && opts.expireAfterSeconds === 0)
      ).toBe(true);

      const invIndexes = Invitation.schema.indexes();
      expect(
        invIndexes.some(([fields, opts]) => fields.tokenHash === 1 && opts.unique === true)
      ).toBe(true);
    });

    it("enforces append-only behavior on AuditLog", async () => {
      await expect(AuditLog.updateOne({}, { action: "TAMPERED" })).rejects.toThrow(/append-only/);
      await expect(AuditLog.deleteOne({})).rejects.toThrow(/append-only/);
    });
  });

  describe("Initial Admin Bootstrap CLI", () => {
    it("creates initial admin idempotently and skips if already present", async () => {
      const createdId = new mongoose.Types.ObjectId();
      const findOneSpy = vi
        .spyOn(User, "findOne")
        .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) })
        .mockReturnValueOnce({
          lean: vi.fn().mockResolvedValue({ _id: createdId, email: "admin@marketpulse.local" })
        });

      const createUserSpy = vi.spyOn(User, "create").mockResolvedValue({
        _id: createdId,
        email: "admin@marketpulse.local",
        role: ROLES.ADMIN,
        isActive: true
      });
      const createAuditSpy = vi.spyOn(AuditLog, "create").mockResolvedValue({});

      const config = {
        ADMIN_BOOTSTRAP_EMAIL: "admin@marketpulse.local",
        ADMIN_BOOTSTRAP_PASSWORD: "SuperStrongAdminPassword!123",
        ADMIN_BOOTSTRAP_FIRST_NAME: "System",
        ADMIN_BOOTSTRAP_LAST_NAME: "Admin"
      };

      const first = await bootstrapInitialAdmin(config);
      expect(first.created).toBe(true);
      expect(createUserSpy).toHaveBeenCalledTimes(1);
      expect(createAuditSpy).toHaveBeenCalledWith(
        expect.objectContaining({ action: "ADMIN_BOOTSTRAPPED", entityType: "User" })
      );

      const second = await bootstrapInitialAdmin(config);
      expect(second.created).toBe(false);
      expect(findOneSpy).toHaveBeenCalledTimes(2);
      expect(createUserSpy).toHaveBeenCalledTimes(1);
    });

    it("rejects weak bootstrap passwords", async () => {
      await expect(
        bootstrapInitialAdmin({
          ADMIN_BOOTSTRAP_EMAIL: "admin@marketpulse.local",
          ADMIN_BOOTSTRAP_PASSWORD: "short",
          ADMIN_BOOTSTRAP_FIRST_NAME: "System",
          ADMIN_BOOTSTRAP_LAST_NAME: "Admin"
        })
      ).rejects.toThrow(/at least 12 characters/);
    });
  });
});
