import { Router } from "express";
import { validateOrigin } from "../../middleware/csrf.js";
import { trackingRateLimiter } from "../../middleware/rateLimiter.js";
import { validate } from "../../middleware/validate.js";
import ApiError from "../../utils/ApiError.js";
import * as trackingController from "./tracking.controller.js";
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

const router = Router();

router.use(validateOrigin);
router.use(trackingRateLimiter);
router.use(enforceTrackingPayloadLimit);

router.post("/events", validate(trackEventSchema), trackingController.ingestEvent);
router.post("/enquiries", validate(trackEnquirySchema), trackingController.ingestEnquiry);

export default router;
