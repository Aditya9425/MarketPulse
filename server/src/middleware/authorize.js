import ApiError from "../utils/ApiError.js";
import { getRoleScope, hasCapability } from "../constants/roles.js";

/**
 * Enforce that the authenticated user has one of the permitted roles.
 * @param {...string} allowedRoles
 * @returns {import("express").RequestHandler}
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "AUTHENTICATION_REQUIRED", "Authentication required"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(403, "PERMISSION_DENIED", "You do not have permission to perform this action")
      );
    }

    return next();
  };
}

/**
 * Enforce that the authenticated user's role grants the requested capability
 * and attach the resolved data scope to req.permissionScope.
 * @param {string} capability
 * @returns {import("express").RequestHandler}
 */
export function authorizeCapability(capability) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "AUTHENTICATION_REQUIRED", "Authentication required"));
    }

    if (!hasCapability(req.user.role, capability)) {
      return next(
        new ApiError(403, "PERMISSION_DENIED", "You do not have permission to perform this action")
      );
    }

    req.permissionScope = getRoleScope(req.user.role, capability);
    return next();
  };
}
