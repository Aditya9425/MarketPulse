import ApiError from "../utils/ApiError.js";

/**
 * Validate request body, query, or params against a Zod schema.
 * @param {import("zod").ZodTypeAny} schema
 * @param {"body" | "query" | "params"} [target]
 * @returns {import("express").RequestHandler}
 */
export function validate(schema, target = "body") {
  return (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return next(result.error);
    }

    if (!req.validated) {
      req.validated = {};
    }
    req.validated[target] = result.data;

    if (target === "body") {
      req.body = result.data;
    }

    return next();
  };
}

/**
 * Validate a MongoDB ObjectId route parameter.
 * @param {string} [paramName]
 * @returns {import("express").RequestHandler}
 */
export function validateObjectIdParam(paramName = "id") {
  return (req, _res, next) => {
    const value = req.params?.[paramName];
    if (!value || !/^[a-fA-F0-9]{24}$/.test(value)) {
      return next(new ApiError(400, "INVALID_ID", `Invalid ${paramName} parameter`));
    }
    return next();
  };
}
