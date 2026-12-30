export const DEMO_DB_NAME = "marketpulse_demo";
export const TEST_DEMO_DB_NAME = "marketpulse_test_demo";

const FORBIDDEN_DEMO_DB_NAMES = new Set([
  "marketpulse",
  "marketpulse_test",
  "admin",
  "local",
  "config"
]);

// Auth databases that must never be used as demo authSource.
// Note: "admin" is intentionally NOT forbidden here because Atlas/standard
// MongoDB deployments commonly authenticate least-privilege DB users against admin.
const FORBIDDEN_AUTH_SOURCE_DB_NAMES = new Set(["marketpulse", "marketpulse_test"]);

function normalizeHost(rawHost) {
  const trimmed = String(rawHost || "")
    .trim()
    .toLowerCase();
  if (!trimmed) return "";

  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    return closeIdx === -1 ? "" : trimmed.slice(0, closeIdx + 1);
  }

  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx !== -1 && trimmed.indexOf(":") === colonIdx) {
    return trimmed.slice(0, colonIdx);
  }
  return trimmed;
}

/**
 * Parse protocol, normalized host list, decoded database name, and all authSource
 * query parameters (case-insensitive key matching) from a MongoDB URI without ever
 * exposing credentials or the raw URI string in thrown errors.
 *
 * @param {string | undefined} rawUri
 * @returns {{ protocol: "mongodb" | "mongodb+srv", hosts: string[], dbName: string, authSource: string, authSources: string[] }}
 */
export function parseMongoUriInfo(rawUri) {
  const uri = typeof rawUri === "string" ? rawUri.trim() : "";
  if (!uri) {
    throw new Error("MongoDB URI is required");
  }

  let protocol;
  let withoutProtocol;
  if (/^mongodb\+srv:\/\//i.test(uri)) {
    protocol = "mongodb+srv";
    withoutProtocol = uri.slice("mongodb+srv://".length);
  } else if (/^mongodb:\/\//i.test(uri)) {
    protocol = "mongodb";
    withoutProtocol = uri.slice("mongodb://".length);
  } else {
    throw new Error("MongoDB URI must use the mongodb:// or mongodb+srv:// protocol");
  }

  const pathStartIdx = withoutProtocol.indexOf("/");
  const queryStartIdx = withoutProtocol.indexOf("?");
  const authorityEndIdx =
    pathStartIdx !== -1
      ? pathStartIdx
      : queryStartIdx !== -1
        ? queryStartIdx
        : withoutProtocol.length;

  const authority = withoutProtocol.slice(0, authorityEndIdx);
  const atIdx = authority.lastIndexOf("@");
  const hostsPart = atIdx !== -1 ? authority.slice(atIdx + 1) : authority;
  const hosts = hostsPart
    .split(",")
    .map((entry) => normalizeHost(entry))
    .filter(Boolean)
    .sort();

  if (hosts.length === 0) {
    throw new Error("MongoDB URI must specify at least one host");
  }

  let dbName = "";
  if (pathStartIdx !== -1) {
    const afterSlash = withoutProtocol.slice(pathStartIdx + 1);
    const dbEndIdx = afterSlash.indexOf("?");
    const rawDb = dbEndIdx !== -1 ? afterSlash.slice(0, dbEndIdx) : afterSlash;
    try {
      dbName = decodeURIComponent(rawDb).trim();
    } catch {
      throw new Error("MongoDB URI contains an invalid database name encoding");
    }
  }

  const authSources = [];
  if (queryStartIdx !== -1) {
    const queryString = withoutProtocol.slice(queryStartIdx + 1).split("#")[0];
    const params = new URLSearchParams(queryString);
    for (const [key, value] of params.entries()) {
      if (key.toLowerCase() === "authsource") {
        const normalized = value.trim().toLowerCase();
        if (normalized) {
          authSources.push(normalized);
        }
      }
    }
  }

  return {
    protocol,
    hosts,
    dbName,
    authSource: authSources[0] || "",
    authSources
  };
}

/**
 * Strictly validate a MongoDB URI intended for the isolated demo database.
 * - Requires explicit database name matching `marketpulse_demo`
 *   (or `marketpulse_test_demo` only when `allowTestDemoDb` is true).
 * - Rejects known production/system database names.
 * - Rejects `authSource` targeting forbidden production/test databases
 *   (while permitting legitimate `admin` or demo DB authSource).
 * - Rejects any URI targeting the same host(s) and database name as `productionUri`.
 * - Ignores malformed `productionUri` so callers report production URI errors accurately.
 *
 * @param {string | undefined} demoUri
 * @param {{ productionUri?: string, allowTestDemoDb?: boolean }} [options]
 * @returns {{ protocol: "mongodb" | "mongodb+srv", hosts: string[], dbName: string, authSource: string }}
 */
export function assertSafeDemoMongoUri(
  demoUri,
  { productionUri = "", allowTestDemoDb = false } = {}
) {
  const demoInfo = parseMongoUriInfo(demoUri);

  if (!demoInfo.dbName) {
    throw new Error(`Demo MongoDB URI must explicitly specify database name "${DEMO_DB_NAME}"`);
  }

  if (FORBIDDEN_DEMO_DB_NAMES.has(demoInfo.dbName.toLowerCase())) {
    throw new Error(
      `Refusing to use forbidden database "${demoInfo.dbName}" as the demo database target`
    );
  }

  const allowedNames = allowTestDemoDb
    ? new Set([DEMO_DB_NAME, TEST_DEMO_DB_NAME])
    : new Set([DEMO_DB_NAME]);

  if (!allowedNames.has(demoInfo.dbName)) {
    throw new Error(`Demo MongoDB URI must target "${DEMO_DB_NAME}" (got "${demoInfo.dbName}")`);
  }

  for (const authSource of demoInfo.authSources) {
    if (FORBIDDEN_AUTH_SOURCE_DB_NAMES.has(authSource)) {
      throw new Error(
        `Demo MongoDB URI authSource must not target forbidden database "${authSource}"`
      );
    }
  }

  if (productionUri && typeof productionUri === "string" && productionUri.trim()) {
    let prodInfo = null;
    try {
      prodInfo = parseMongoUriInfo(productionUri);
    } catch {
      // Malformed MONGODB_URI is validated by its own check; do not misattribute to MONGODB_DEMO_URI
      prodInfo = null;
    }

    if (prodInfo) {
      const prodDbLower = prodInfo.dbName ? prodInfo.dbName.toLowerCase() : "";
      if (
        prodDbLower &&
        prodDbLower !== "admin" &&
        demoInfo.authSources.some((src) => src === prodDbLower)
      ) {
        throw new Error("Demo MongoDB URI authSource must not target the production database");
      }

      const sameDb = prodInfo.dbName.toLowerCase() === demoInfo.dbName.toLowerCase();
      const demoHostsSet = new Set(demoInfo.hosts);
      const sharesHost = prodInfo.hosts.some((host) => demoHostsSet.has(host));

      if (sameDb && sharesHost) {
        throw new Error(
          "Demo MongoDB URI must not target the same host and database as MONGODB_URI"
        );
      }
    }

    if (productionUri.trim() === String(demoUri).trim()) {
      throw new Error("Demo MongoDB URI must be distinct from MONGODB_URI");
    }
  }

  return demoInfo;
}

/**
 * Verify a live Mongoose connection points strictly to the allowed demo database name.
 *
 * @param {import("mongoose").Connection} connection
 * @param {{ allowTestDemoDb?: boolean }} [options]
 */
export function assertSafeDemoConnectionDbName(connection, { allowTestDemoDb = false } = {}) {
  const dbName = String(connection?.name || "").trim();
  const allowedNames = allowTestDemoDb
    ? new Set([DEMO_DB_NAME, TEST_DEMO_DB_NAME])
    : new Set([DEMO_DB_NAME]);

  if (!dbName || FORBIDDEN_DEMO_DB_NAMES.has(dbName.toLowerCase()) || !allowedNames.has(dbName)) {
    throw new Error(`Refusing to bind demo registry to non-demo database "${dbName || "<empty>"}"`);
  }
}
