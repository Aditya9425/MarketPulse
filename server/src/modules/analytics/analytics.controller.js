import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as analyticsService from "./analytics.service.js";

export const getAnalyticsOverview = asyncHandler(async (req, res) => {
  const overview = await analyticsService.getAnalyticsOverview({
    query: req.validated.query,
    actor: req.user
  });
  res.status(200).json(new ApiResponse(overview, "Analytics overview retrieved"));
});

export const getAnalyticsCharts = asyncHandler(async (req, res) => {
  const charts = await analyticsService.getAnalyticsCharts({
    query: req.validated.query,
    actor: req.user
  });
  res.status(200).json(new ApiResponse(charts, "Analytics charts retrieved"));
});
