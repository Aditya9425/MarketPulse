import ApiError from "../utils/ApiError.js";

/**
 * Forward unmatched routes to the centralized error handler as 404 NOT_FOUND.
 */
export function notFound(req, _res, next) {
  next(new ApiError(404, "NOT_FOUND", `Route ${req.method} ${req.originalUrl} not found`));
}
