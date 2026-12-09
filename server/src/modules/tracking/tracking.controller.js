import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as trackingService from "./tracking.service.js";

export const ingestEvent = asyncHandler(async (req, res) => {
  const { duplicate, activity } = await trackingService.recordBrowsingEvent({
    data: req.validated.body,
    req
  });

  if (duplicate) {
    return res
      .status(200)
      .json(new ApiResponse({ ...activity, duplicate: true }, "Activity already recorded"));
  }

  return res
    .status(201)
    .json(new ApiResponse({ ...activity, duplicate: false }, "Activity recorded"));
});

export const ingestEnquiry = asyncHandler(async (req, res) => {
  const result = await trackingService.submitEnquiry({
    data: req.validated.body,
    req
  });

  if (result.duplicate) {
    return res.status(200).json(new ApiResponse(result, "Enquiry already submitted"));
  }

  return res.status(201).json(new ApiResponse(result, "Enquiry submitted successfully"));
});
