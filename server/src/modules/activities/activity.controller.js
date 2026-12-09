import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as activityService from "./activity.service.js";

export const listCompanyActivities = asyncHandler(async (req, res) => {
  const { items, meta } = await activityService.listCompanyActivities({
    companyId: req.params.id,
    query: req.validated.query,
    actor: req.user
  });

  return res
    .status(200)
    .json(new ApiResponse({ activities: items }, "Company activities retrieved", meta));
});
