import http from "node:http";
import mongoose from "mongoose";
import app from "./app.js";
import { env } from "./config/env.js";
import logger from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { connectDemoDatabase, disconnectDemoDatabase } from "./config/demoDatabase.js";
import { reconcilePendingAndDriftedScoring } from "./modules/scoring/scoring.service.js";

const SWEEPER_INTERVAL_MS = 60 * 1000;
const server = http.createServer(app);
let sweeperTimer = null;
let isSweeping = false;

export async function assertReplicaSetForProduction() {
  if (env.NODE_ENV !== "production") {
    return;
  }

  const helloInfo = await mongoose.connection.db.admin().command({ hello: 1 });
  const supportsTransactions = Boolean(helloInfo?.setName) || helloInfo?.msg === "isdbgrid";
  if (!supportsTransactions) {
    throw new Error(
      "MongoDB replica-set (or mongos) with transaction support is required in production"
    );
  }
}

async function runSweeperTick() {
  if (isSweeping) return;
  isSweeping = true;
  try {
    await reconcilePendingAndDriftedScoring();
  } catch (err) {
    logger.warn({ err: err.message }, "Periodic scoring reconciliation tick failed");
  } finally {
    isSweeping = false;
  }
}

async function startServer() {
  try {
    await connectDatabase();
    await assertReplicaSetForProduction();

    if (env.DEMO_ACCESS_ENABLED) {
      try {
        await connectDemoDatabase();
      } catch (demoErr) {
        logger.error(
          { err: demoErr?.message || "Demo DB connection error" },
          "Demo database startup failed; continuing production startup with demo failing closed"
        );
      }
    }

    await runSweeperTick();
    sweeperTimer = setInterval(runSweeperTick, SWEEPER_INTERVAL_MS);
    sweeperTimer.unref?.();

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

  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
  }

  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr.message }, "Error closing HTTP server");
      process.exit(1);
    }

    try {
      await disconnectDemoDatabase().catch((demoErr) => {
        logger.error({ err: demoErr?.message }, "Error disconnecting from demo MongoDB");
      });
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
