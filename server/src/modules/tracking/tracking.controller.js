import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as trackingService from "./tracking.service.js";

export const ingestEvent = asyncHandler(async (req, res) => {
  const { duplicate, activity } = await trackingService.recordBrowsingEvent({
    data: req.validated.body,
    req
  });

  const publicPayload = {
    eventId: activity?.eventId || req.validated.body.eventId,
    accepted: true,
    duplicate: Boolean(duplicate)
  };

  if (duplicate) {
    return res.status(200).json(new ApiResponse(publicPayload, "Activity already recorded"));
  }

  return res.status(201).json(new ApiResponse(publicPayload, "Activity recorded"));
});

export const ingestEnquiry = asyncHandler(async (req, res) => {
  const result = await trackingService.submitEnquiry({
    data: req.validated.body,
    req
  });

  const publicPayload = {
    eventId: result.eventId,
    accepted: true,
    duplicate: Boolean(result.duplicate)
  };

  if (result.duplicate) {
    return res.status(200).json(new ApiResponse(publicPayload, "Enquiry already submitted"));
  }

  return res.status(201).json(new ApiResponse(publicPayload, "Enquiry submitted successfully"));
});
