import mongoose from "mongoose";
import logger from "./logger.js";
import { env } from "./env.js";
import { assertSafeDemoConnectionDbName, assertSafeDemoMongoUri } from "./demoUriGuard.js";
import User from "../modules/users/user.model.js";
import Company from "../modules/companies/company.model.js";
import Contact from "../modules/contacts/contact.model.js";
import Lead from "../modules/leads/lead.model.js";
import Activity from "../modules/activities/activity.model.js";
import Enquiry from "../modules/tracking/enquiry.model.js";
import Campaign from "../modules/campaigns/campaign.model.js";
import CampaignAccount from "../modules/campaigns/campaignAccount.model.js";
import { registerDemoSessionModel } from "../modules/demo/demoSession.model.js";
import { registerDemoHandoffTicketModel } from "../modules/demo/demoHandoffTicket.model.js";

let demoConnection = null;
let demoModels = null;
let connectPromise = null;
let connectionGeneration = 0;

function registerModelOnDemoConnection(connection, modelName, schema) {
  if (!connection || connection === mongoose.connection) {
    throw new Error(`Refusing to register demo model "${modelName}" on default connection`);
  }
  return connection.models[modelName] || connection.model(modelName, schema);
}

/**
 * Build an independent demo model registry bound strictly to the provided
 * non-default Mongoose connection targeting the isolated demo database.
 *
 * Reuses existing compiled model `.schema` definitions without modifying
 * production model files (including protected stabilization models) and
 * never registers or falls back to the default production connection.
 *
 * IMPORTANT ARCHITECTURAL DISTINCTION:
 * - `DemoSession` is the actual passwordless demo authentication principal.
 * - `DemoUser` compiles production `User.schema` strictly on `demoConnection`
 *   (`marketpulse_demo.users`) solely for fictional CRM directory/display
 *   `.populate()` and reporting projections. It is NOT an authentication principal
 *   and must NEVER be passed into production `authenticate` or `auth.service`.
 *
 * @param {import("mongoose").Connection} connection
 * @param {{ allowTestDemoDb?: boolean }} [options]
 */
export function createDemoModelRegistry(connection, { allowTestDemoDb = false } = {}) {
  if (!connection || connection === mongoose.connection) {
    throw new Error("Demo model registry requires a dedicated non-default Mongoose connection");
  }

  assertSafeDemoConnectionDbName(connection, { allowTestDemoDb });

  const registry = {
    // Fictional CRM directory/display records ONLY — never an auth principal
    DemoUser: registerModelOnDemoConnection(connection, "User", User.schema),
    Company: registerModelOnDemoConnection(connection, "Company", Company.schema),
    Contact: registerModelOnDemoConnection(connection, "Contact", Contact.schema),
    Lead: registerModelOnDemoConnection(connection, "Lead", Lead.schema),
    Activity: registerModelOnDemoConnection(connection, "Activity", Activity.schema),
    Enquiry: registerModelOnDemoConnection(connection, "Enquiry", Enquiry.schema),
    Campaign: registerModelOnDemoConnection(connection, "Campaign", Campaign.schema),
    CampaignAccount: registerModelOnDemoConnection(
      connection,
      "CampaignAccount",
      CampaignAccount.schema
    ),
    // Actual demo authentication principal and handoff lifecycle models
    DemoSession: registerDemoSessionModel(connection),
    DemoHandoffTicket: registerDemoHandoffTicketModel(connection)
  };

  return Object.freeze(registry);
}

/**
 * Connect to the isolated `marketpulse_demo` database via a dedicated
 * `mongoose.createConnection()` instance and initialize its independent model registry.
 *
 * - Never initializes a connection when demo access is disabled.
 * - Never falls back to `MONGODB_URI` or the default Mongoose connection.
 * - Deduplicates concurrent initialization calls via an in-flight promise mutex.
 * - Safely closes stale connections if `disconnectDemoDatabase()` is called mid-flight.
 * - Never exposes partially initialized connection or registry state.
 *
 * @param {{
 *   uri?: string,
 *   enabled?: boolean,
 *   productionUri?: string,
 *   allowTestDemoDb?: boolean
 * }} [options]
 */
export async function connectDemoDatabase({
  uri = env.MONGODB_DEMO_URI,
  enabled = env.DEMO_ACCESS_ENABLED,
  productionUri = env.MONGODB_URI || "",
  allowTestDemoDb = env.NODE_ENV === "test"
} = {}) {
  if (!enabled) {
    return {
      connected: false,
      reason: "DEMO_ACCESS_DISABLED"
    };
  }

  if (!uri || typeof uri !== "string" || !uri.trim()) {
    throw new Error(
      "DEMO_DB_URI_REQUIRED: MONGODB_DEMO_URI is required when demo access is enabled"
    );
  }

  assertSafeDemoMongoUri(uri, { productionUri, allowTestDemoDb });

  if (demoConnection && demoConnection.readyState === 1 && demoModels) {
    return {
      connected: true,
      alreadyConnected: true,
      dbName: demoConnection.name
    };
  }

  if (connectPromise) {
    return connectPromise;
  }

  const myGeneration = ++connectionGeneration;
  const activePromise = (async () => {
    const nextConnection = mongoose.createConnection(uri, {
      serverSelectionTimeoutMS: 5000
    });

    nextConnection.on("error", (err) => {
      logger.error({ err: err.message }, "Demo MongoDB connection error");
    });

    nextConnection.on("disconnected", () => {
      logger.warn("Demo MongoDB disconnected");
    });

    try {
      await nextConnection.asPromise();

      if (myGeneration !== connectionGeneration) {
        await nextConnection.close().catch(() => {});
        throw new Error(
          "DEMO_DB_CONNECT_ABORTED: Demo database connection was invalidated during initialization"
        );
      }

      if (nextConnection === mongoose.connection) {
        throw new Error("Demo connection must never alias the default production connection");
      }

      assertSafeDemoConnectionDbName(nextConnection, { allowTestDemoDb });

      // Build complete frozen registry BEFORE publishing module state
      const nextModels = createDemoModelRegistry(nextConnection, { allowTestDemoDb });

      if (myGeneration !== connectionGeneration) {
        await nextConnection.close().catch(() => {});
        throw new Error(
          "DEMO_DB_CONNECT_ABORTED: Demo database connection was invalidated during initialization"
        );
      }

      demoConnection = nextConnection;
      demoModels = nextModels;

      logger.info(
        {
          host: nextConnection.host,
          database: nextConnection.name
        },
        "Connected to isolated demo MongoDB database"
      );

      return {
        connected: true,
        alreadyConnected: false,
        dbName: nextConnection.name
      };
    } catch (err) {
      await nextConnection.close().catch(() => {});
      if (demoConnection === nextConnection) {
        demoConnection = null;
        demoModels = null;
      }
      throw err;
    } finally {
      if (connectPromise === activePromise) {
        connectPromise = null;
      }
    }
  })();

  connectPromise = activePromise;
  return activePromise;
}

/**
 * Disconnect the isolated demo database connection, invalidate any in-flight
 * initialization, and clear the model registry.
 */
export async function disconnectDemoDatabase() {
  connectionGeneration += 1;
  const conn = demoConnection;
  demoConnection = null;
  demoModels = null;
  connectPromise = null;

  if (conn && conn.readyState !== 0) {
    await conn.close();
    logger.info("Disconnected from demo MongoDB database");
  }
}

/**
 * Return the active isolated demo Mongoose connection (fail-closed).
 * @returns {import("mongoose").Connection}
 */
export function getDemoConnection() {
  if (!demoConnection || demoConnection.readyState !== 1) {
    throw new Error("DEMO_DB_UNAVAILABLE: Isolated demo database connection is not ready");
  }
  return demoConnection;
}

/**
 * Return the frozen independent demo model registry (fail-closed).
 */
export function getDemoModels() {
  if (!demoConnection || demoConnection.readyState !== 1 || !demoModels) {
    throw new Error("DEMO_DB_UNAVAILABLE: Demo model registry is not initialized");
  }
  return demoModels;
}

/**
 * Check demo database health without exposing connection strings or credentials.
 * @returns {Promise<{ status: "disabled" | "connected" | "disconnected" }>}
 */
export async function checkDemoDatabaseHealth({ enabled = env.DEMO_ACCESS_ENABLED } = {}) {
  if (!enabled) {
    return { status: "disabled" };
  }

  if (!demoConnection || demoConnection.readyState !== 1 || !demoConnection.db) {
    return { status: "disconnected" };
  }

  try {
    await demoConnection.db.admin().ping();
    return { status: "connected" };
  } catch (err) {
    logger.error({ err: err.message }, "Demo database health ping failed");
    return { status: "disconnected" };
  }
}
