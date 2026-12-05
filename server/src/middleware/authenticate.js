import { ACCESS_COOKIE_NAME } from "../config/cookies.js";
import ApiError from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/tokens.js";
import User from "../modules/users/user.model.js";

const PASSWORD_CHANGE_ALLOWED_PATHS = new Set([
  "/api/v1/auth/me",
  "/api/v1/auth/change-password",
  "/api/v1/auth/logout"
]);

/**
 * Authenticate requests using the HTTP-only JWT access cookie and verify active user status.
 * When mustChangePassword is true, restricts access to session-info, password-change, and logout.
 */
export async function authenticate(req, _res, next) {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (!token) {
      throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Authentication required");
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw new ApiError(401, "INVALID_ACCESS_TOKEN", "Invalid or expired access token");
    }

    const user = await User.findById(decoded.sub)
      .select(
        "_id firstName lastName email role managerId isActive mustChangePassword emailVerifiedAt lastLoginAt"
      )
      .lean();

    if (!user) {
      throw new ApiError(401, "INVALID_ACCESS_TOKEN", "User account no longer exists");
    }

    if (!user.isActive) {
      throw new ApiError(403, "ACCOUNT_INACTIVE", "User account is deactivated");
    }

    if (user.mustChangePassword) {
      const requestPath = (req.originalUrl || "").split("?")[0];
      if (!PASSWORD_CHANGE_ALLOWED_PATHS.has(requestPath)) {
        throw new ApiError(
          403,
          "PASSWORD_CHANGE_REQUIRED",
          "You must change your temporary password before accessing this resource"
        );
      }
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}
