import ApiResponse from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { getHealthStatus } from "./health.service.js";

export function checkLiveness(_req, res) {
  return res.status(200).json({
    status: "ok",
    service: "marketpulse-api"
  });
}

export const checkHealth = asyncHandler(async (req, res) => {
  const health = await getHealthStatus();

  if (!health.isHealthy) {
    return res.status(503).json({
      success: false,
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Application is running, but database connectivity is unavailable",
        details: [
          {
            application: "ok",
            database: health.database,
            uptimeSeconds: health.uptimeSeconds,
            timestamp: health.timestamp
          }
        ]
      },
      requestId: req.id || "unknown"
    });
  }

  return res.status(200).json(
    new ApiResponse(
      {
        status: health.status,
        database: health.database,
        uptimeSeconds: health.uptimeSeconds,
        timestamp: health.timestamp
      },
      "Service is healthy"
    )
  );
});
