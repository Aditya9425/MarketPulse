import { checkDatabaseHealth } from "../../config/database.js";

/**
 * Collect application and verified database health status without exposing secrets.
 * @returns {Promise<{ isHealthy: boolean, status: string, database: string, uptimeSeconds: number, timestamp: string }>}
 */
export async function getHealthStatus() {
  const dbHealth = await checkDatabaseHealth();
  const isHealthy = dbHealth.status === "connected";

  return {
    isHealthy,
    status: isHealthy ? "ok" : "degraded",
    database: dbHealth.status,
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString()
  };
}
