const ALLOWED_TEST_DB_NAME = "marketpulse_test";
const ALLOWED_TEST_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]", "mongodb-test"]);

function normalizeHost(rawHost) {
  const trimmed = String(rawHost || "")
    .trim()
    .toLowerCase();
  if (!trimmed) return "";

  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx === -1) return "";
    return trimmed.slice(0, closeIdx + 1);
  }

  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx !== -1 && trimmed.indexOf(":") === colonIdx) {
    return trimmed.slice(0, colonIdx);
  }
  return trimmed;
}

function isAllowedTestHost(host) {
  const normalized = normalizeHost(host);
  if (!normalized) return false;
  if (normalized.endsWith(".mongodb.net") || normalized.includes("mongodb.net")) {
    return false;
  }
  return ALLOWED_TEST_HOSTS.has(normalized);
}

/**
 * Validate a MongoDB URI strictly for isolated local or CI test execution.
 * Rejects mongodb+srv://, Atlas (*.mongodb.net), non-allowlisted hosts, and non-test DB names.
 * Never includes credentials or full URIs in thrown error messages.
 *
 * @param {string | undefined} rawUri
 * @returns {{ dbName: string, hosts: string[] }}
 */
export function assertIsolatedTestMongoUri(rawUri) {
  const uri = typeof rawUri === "string" ? rawUri.trim() : "";
  if (!uri) {
    throw new Error("TEST_MONGODB_URI is required for real MongoDB integration tests");
  }

  if (/^mongodb\+srv:\/\//i.test(uri)) {
    throw new Error(
      "Refusing to run destructive test suite against mongodb+srv:// URI (Atlas/production forbidden)"
    );
  }

  if (!/^mongodb:\/\//i.test(uri)) {
    throw new Error("TEST_MONGODB_URI must use the mongodb:// protocol");
  }

  const withoutProtocol = uri.slice("mongodb://".length);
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
  const rawHosts = hostsPart
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (rawHosts.length === 0) {
    throw new Error("TEST_MONGODB_URI must specify a host");
  }

  const normalizedHosts = [];
  for (const rawHost of rawHosts) {
    const normalized = normalizeHost(rawHost);
    if (!isAllowedTestHost(rawHost)) {
      throw new Error(
        `Refusing to run destructive test suite against non-allowlisted host: ${normalized || "invalid"}`
      );
    }
    normalizedHosts.push(normalized);
  }

  let dbName = "";
  if (pathStartIdx !== -1) {
    const afterSlash = withoutProtocol.slice(pathStartIdx + 1);
    const dbEndIdx = afterSlash.indexOf("?");
    dbName = decodeURIComponent(
      dbEndIdx !== -1 ? afterSlash.slice(0, dbEndIdx) : afterSlash
    ).trim();
  }

  if (dbName !== ALLOWED_TEST_DB_NAME) {
    throw new Error(
      `Refusing to run destructive test setup on non-test database: ${dbName || "<empty>"}`
    );
  }

  return { dbName, hosts: normalizedHosts };
}

/**
 * Verify an active Mongoose connection points strictly to marketpulse_test on an allowed test host.
 * Closes the connection before throwing if any check fails.
 *
 * @param {import("mongoose").Connection} connection
 */
export async function assertIsolatedTestDb(connection) {
  const dbName = connection?.name || "";
  const rawHost = connection?.host || "";
  const hosts = rawHost
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (dbName !== ALLOWED_TEST_DB_NAME) {
    if (typeof connection?.close === "function") {
      await connection.close().catch(() => null);
    }
    throw new Error(
      `Refusing to run destructive test setup on non-test database: ${dbName || "<empty>"}`
    );
  }

  if (hosts.length === 0 || !hosts.every(isAllowedTestHost)) {
    if (typeof connection?.close === "function") {
      await connection.close().catch(() => null);
    }
    throw new Error(
      `Refusing to run destructive test setup on non-allowlisted host: ${hosts.map(normalizeHost).join(",") || "<empty>"}`
    );
  }
}

/**
 * Validate the URI before opening a socket, connect Mongoose, and verify the live connection.
 *
 * @param {typeof import("mongoose")} mongooseInstance
 * @param {string | undefined} uri
 */
export async function connectIsolatedTestDb(mongooseInstance, uri) {
  assertIsolatedTestMongoUri(uri);
  await mongooseInstance.connect(uri);
  try {
    await assertIsolatedTestDb(mongooseInstance.connection);
  } catch (err) {
    await mongooseInstance.disconnect().catch(() => null);
    throw err;
  }
}
