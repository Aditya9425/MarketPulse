import { ACCESS_COOKIE_NAME } from "../config/cookies.js";
import ApiError from "../utils/ApiError.js";
import { verifyAccessToken } from "../utils/tokens.js";
import User from "../modules/users/user.model.js";

/**
 * Authenticate requests using the HTTP-only JWT access cookie and verify active user status.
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
      .select("_id firstName lastName email role managerId isActive emailVerifiedAt lastLoginAt")
      .lean();

    if (!user) {
      throw new ApiError(401, "INVALID_ACCESS_TOKEN", "User account no longer exists");
    }

    if (!user.isActive) {
      throw new ApiError(403, "ACCOUNT_INACTIVE", "User account is deactivated");
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}
