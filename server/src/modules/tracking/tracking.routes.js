import { Router } from "express";
import { enquiryIpRateLimiter, trackingRateLimiter } from "../../middleware/rateLimiter.js";
import {
  requireTrackingOrigin,
  verifyTrackingSiteKey,
  verifyTurnstileToken
} from "../../middleware/trackingSecurity.js";
import { validate } from "../../middleware/validate.js";
import ApiError from "../../utils/ApiError.js";
import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import * as trackingController from "./tracking.controller.js";
import * as trackingService from "./tracking.service.js";
import { trackEnquirySchema, trackEventSchema } from "./tracking.validation.js";

const MAX_TRACKING_PAYLOAD_BYTES = 16 * 1024;

function enforceTrackingPayloadLimit(req, _res, next) {
  const contentLength = Number(req.get("content-length") || 0);
  if (contentLength > MAX_TRACKING_PAYLOAD_BYTES) {
    return next(
      new ApiError(413, "PAYLOAD_TOO_LARGE", "Tracking payload exceeds 16KB maximum size")
    );
  }

  if (
    req.body &&
    Buffer.byteLength(JSON.stringify(req.body), "utf8") > MAX_TRACKING_PAYLOAD_BYTES
  ) {
    return next(
      new ApiError(413, "PAYLOAD_TOO_LARGE", "Tracking payload exceeds 16KB maximum size")
    );
  }

  return next();
}

const checkCompletedEnquiryRetry = asyncHandler(async (req, res, next) => {
  const duplicateResult = await trackingService.resolveCompletedEnquiryRetry(
    req.validated.body,
    req
  );
  if (duplicateResult) {
    return res.status(200).json(new ApiResponse(duplicateResult, "Enquiry already submitted"));
  }
  return next();
});

const router = Router();

router.use(requireTrackingOrigin);
router.use(verifyTrackingSiteKey);
router.use(enforceTrackingPayloadLimit);

router.post(
  "/events",
  trackingRateLimiter,
  validate(trackEventSchema),
  trackingController.ingestEvent
);

router.post(
  "/enquiries",
  enquiryIpRateLimiter,
  validate(trackEnquirySchema),
  checkCompletedEnquiryRetry,
  verifyTurnstileToken,
  trackingController.ingestEnquiry
);

export default router;
