import { z } from "zod";
import ApiError from "./ApiError.js";

export const PAGINATION_DEFAULTS = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100
});

/**
 * Reusable Zod schema fields for API-01 compliant pagination query parameters.
 */
export const paginationQueryFields = {
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.MAX_LIMIT)
    .default(PAGINATION_DEFAULTS.DEFAULT_LIMIT)
};

/**
 * Parse and validate pagination parameters against API-01 defaults and bounds.
 * @param {{ page?: number | string, limit?: number | string }} [query]
 * @returns {{ page: number, limit: number, skip: number }}
 */
export function parsePagination({
  page = PAGINATION_DEFAULTS.DEFAULT_PAGE,
  limit = PAGINATION_DEFAULTS.DEFAULT_LIMIT
} = {}) {
  const parsedPage = Number(page);
  const parsedLimit = Number(limit);

  if (!Number.isInteger(parsedPage) || parsedPage < 1) {
    throw new ApiError(400, "INVALID_PAGINATION", "Page must be a positive integer");
  }

  if (
    !Number.isInteger(parsedLimit) ||
    parsedLimit < 1 ||
    parsedLimit > PAGINATION_DEFAULTS.MAX_LIMIT
  ) {
    throw new ApiError(
      400,
      "INVALID_PAGINATION",
      `Limit must be an integer between 1 and ${PAGINATION_DEFAULTS.MAX_LIMIT}`
    );
  }

  return {
    page: parsedPage,
    limit: parsedLimit,
    skip: (parsedPage - 1) * parsedLimit
  };
}

/**
 * Build standard API-01 pagination metadata.
 * @param {number} page
 * @param {number} limit
 * @param {number} total
 * @returns {{ page: number, limit: number, total: number, totalPages: number }}
 */
export function buildPaginationMeta(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit))
  };
}
