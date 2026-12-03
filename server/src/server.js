import http from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import logger from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";

const server = http.createServer(app);

async function startServer() {
  try {
    await connectDatabase();

    server.listen(env.PORT, () => {
      logger.info({ port: env.PORT, env: env.NODE_ENV }, "MarketPulse server listening");
    });
  } catch (err) {
    logger.fatal({ err: err.message }, "Failed to start MarketPulse server");
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info({ signal }, "Graceful shutdown initiated");

  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr.message }, "Error closing HTTP server");
      process.exit(1);
    }

    try {
      await disconnectDatabase();
      logger.info("Graceful shutdown completed");
      process.exit(0);
    } catch (dbErr) {
      logger.error({ err: dbErr.message }, "Error disconnecting from MongoDB");
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
