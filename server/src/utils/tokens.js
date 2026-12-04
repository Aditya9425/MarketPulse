import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

/**
 * Generate a cryptographically random opaque token.
 * @param {number} [bytes]
 * @returns {string}
 */
export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

/**
 * Hash an opaque token using SHA-256 before database persistence.
 * @param {string} rawToken
 * @returns {string}
 */
export function hashOpaqueToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Sign a short-lived HS256 JWT access token.
 * @param {{ userId: string, role: string }} payload
 * @returns {string}
 */
export function signAccessToken({ userId, role }) {
  return jwt.sign(
    {
      sub: String(userId),
      role,
      type: "access"
    },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: "HS256",
      expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE
    }
  );
}

/**
 * Verify a JWT access token enforcing HS256, issuer, and audience.
 * @param {string} token
 * @returns {jwt.JwtPayload}
 */
export function verifyAccessToken(token) {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE
  });

  if (!decoded || typeof decoded === "string" || decoded.type !== "access" || !decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid access token payload");
  }

  return decoded;
}

/**
 * Generate a cryptographically random CSRF token.
 * @returns {string}
 */
export function generateCsrfToken() {
  return generateOpaqueToken(32);
}
