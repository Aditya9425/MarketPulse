import mongoose from "mongoose";
import logger from "./logger.js";
import { env } from "./env.js";

/**
 * Connect to MongoDB using Mongoose.
 * @param {string | undefined} uri
 */
export async function connectDatabase(uri = env.MONGODB_URI) {
  if (!uri) {
    throw new Error("Database connection failed: MONGODB_URI is not configured");
  }

  mongoose.connection.on("error", (err) => {
    logger.error({ err: err.message }, "MongoDB connection error");
  });

  mongoose.connection.on("disconnected", () => {
    logger.warn("MongoDB disconnected");
  });

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000
  });

  logger.info(
    {
      host: mongoose.connection.host,
      database: mongoose.connection.name
    },
    "Connected to MongoDB"
  );
}

/**
 * Disconnect from MongoDB gracefully.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info("Disconnected from MongoDB");
  }
}

/**
 * Verify live database connectivity via readyState and admin ping.
 * @param {import("mongoose").Connection} [connection]
 * @returns {Promise<{ status: "connected" | "disconnected" }>}
 */
export async function checkDatabaseHealth(connection = mongoose.connection) {
  if (connection.readyState !== 1 || !connection.db) {
    return { status: "disconnected" };
  }

  try {
    await connection.db.admin().ping();
    return { status: "connected" };
  } catch (err) {
    logger.error({ err: err.message }, "Database health ping failed");
    return { status: "disconnected" };
  }
}
