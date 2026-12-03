import { ZodError } from "zod";
import logger from "../config/logger.js";
import ApiError from "../utils/ApiError.js";
import { env } from "../config/env.js";

/**
 * Normalize operational, validation, syntax, and unexpected errors into the TDD error envelope.
 */
export function errorHandler(err, req, res, _next) {
  const requestId = req.id || "unknown";

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      },
      requestId
    });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message
    }));

    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "The provided data is invalid",
        details
      },
      requestId
    });
  }

  if (err?.type === "entity.parse.failed" && err instanceof SyntaxError) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request body",
        details: []
      },
      requestId
    });
  }

  logger.error(
    {
      requestId,
      err: {
        name: err?.name,
        message: err?.message,
        stack: env.NODE_ENV === "production" ? undefined : err?.stack
      }
    },
    "Unhandled application error"
  );

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected internal error occurred",
      details: []
    },
    requestId
  });
}
