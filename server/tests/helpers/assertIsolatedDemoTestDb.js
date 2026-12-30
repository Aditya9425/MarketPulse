const ALLOWED_DEMO_TEST_DB_NAME = "marketpulse_test_demo";
const ALLOWED_DEMO_TEST_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]", "mongodb-test"]);
const FORBIDDEN_AUTH_SOURCE_DB_NAMES = new Set(["marketpulse", "marketpulse_test"]);
const FORBIDDEN_EXACT_DB_NAMES = new Set([
  "marketpulse",
  "marketpulse_test",
  "marketpulse_demo",
  "admin",
  "local",
  "config"
]);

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

function isAllowedDemoTestHost(host) {
  const normalized = normalizeHost(host);
  if (!normalized) return false;
  if (normalized.endsWith(".mongodb.net") || normalized.includes("mongodb.net")) {
    return false;
  }
  return ALLOWED_DEMO_TEST_HOSTS.has(normalized);
}

/**
 * Strictly validate a MongoDB URI intended exclusively for isolated demo
 * integration tests against `marketpulse_test_demo`.
 *
 * - Rejects `mongodb+srv://`, Atlas (`*.mongodb.net`), and non-allowlisted hosts.
 * - Rejects production, system, `marketpulse_test`, and `marketpulse_demo` DB names.
 * - Requires the exact database name `marketpulse_test_demo`.
 * - Rejects any `authSource` parameter (case-insensitive, including duplicates)
 *   targeting `marketpulse` or `marketpulse_test`.
 * - Never includes credentials or raw URIs in thrown error messages.
 *
 * @param {string | undefined} rawUri
 * @returns {{ dbName: string, hosts: string[], authSources: string[], replicaSet: string }}
 */
export function assertIsolatedDemoTestMongoUri(rawUri) {
  const uri = typeof rawUri === "string" ? rawUri.trim() : "";
  if (!uri) {
    throw new Error("TEST_DEMO_MONGODB_URI is required for demo real MongoDB integration tests");
  }

  if (/^mongodb\+srv:\/\//i.test(uri)) {
    throw new Error(
      "Refusing to run demo integration tests against mongodb+srv:// URI (Atlas/production forbidden)"
    );
  }

  if (!/^mongodb:\/\//i.test(uri)) {
    throw new Error("TEST_DEMO_MONGODB_URI must use the mongodb:// protocol");
  }

  const withoutProtocol = uri.slice("mongodb://".length);
  const pathStartIdx = withoutProtocol.indexOf("/");
  const queryStartIdx = withoutProtocol.indexOf("?");
  const hashStartIdx = withoutProtocol.indexOf("#");

  let authorityEndIdx = withoutProtocol.length;
  for (const idx of [pathStartIdx, queryStartIdx, hashStartIdx]) {
    if (idx !== -1 && idx < authorityEndIdx) {
      authorityEndIdx = idx;
    }
  }

  const authority = withoutProtocol.slice(0, authorityEndIdx);
  const atIdx = authority.lastIndexOf("@");
  const hostsPart = atIdx !== -1 ? authority.slice(atIdx + 1) : authority;
  const rawHosts = hostsPart
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (rawHosts.length === 0) {
    throw new Error("TEST_DEMO_MONGODB_URI must specify a host");
  }

  const normalizedHosts = [];
  for (const rawHost of rawHosts) {
    const normalized = normalizeHost(rawHost);
    if (!isAllowedDemoTestHost(rawHost)) {
      throw new Error(
        `Refusing to run demo integration tests against non-allowlisted host: ${normalized || "invalid"}`
      );
    }
    normalizedHosts.push(normalized);
  }

  let dbName = "";
  if (pathStartIdx !== -1 && pathStartIdx < authorityEndIdx + 1) {
    const afterSlash = withoutProtocol.slice(pathStartIdx + 1);
    const dbQueryIdx = afterSlash.indexOf("?");
    const dbHashIdx = afterSlash.indexOf("#");
    let dbEndIdx = afterSlash.length;
    for (const idx of [dbQueryIdx, dbHashIdx]) {
      if (idx !== -1 && idx < dbEndIdx) {
        dbEndIdx = idx;
      }
    }
    const rawDb = afterSlash.slice(0, dbEndIdx);
    try {
      dbName = decodeURIComponent(rawDb).trim();
    } catch {
      throw new Error("TEST_DEMO_MONGODB_URI contains an invalid database name encoding");
    }
  }

  if (
    !dbName ||
    FORBIDDEN_EXACT_DB_NAMES.has(dbName.toLowerCase()) ||
    dbName !== ALLOWED_DEMO_TEST_DB_NAME
  ) {
    throw new Error(
      `Refusing to run demo integration tests on non-demo-test database: ${dbName || "<empty>"}`
    );
  }

  const authSources = [];
  let replicaSet = "";
  if (queryStartIdx !== -1) {
    const afterQuery = withoutProtocol.slice(queryStartIdx + 1);
    const queryString = afterQuery.split("#")[0];
    const params = new URLSearchParams(queryString);
    for (const [key, value] of params.entries()) {
      const lowerKey = key.toLowerCase();
      if (lowerKey === "authsource") {
        const normalizedAuthSource = value.trim().toLowerCase();
        if (FORBIDDEN_AUTH_SOURCE_DB_NAMES.has(normalizedAuthSource)) {
          throw new Error(
            `Refusing to run demo integration tests with forbidden authSource: ${normalizedAuthSource}`
          );
        }
        authSources.push(normalizedAuthSource);
      } else if (lowerKey === "replicaset") {
        replicaSet = value.trim();
      }
    }
  }

  return {
    dbName,
    hosts: normalizedHosts,
    authSources,
    replicaSet
  };
}

/**
 * Verify an active non-default Mongoose connection points strictly to
 * `marketpulse_test_demo` on allowlisted local/CI hosts, and optionally confirm
 * replica-set topology. Closes the connection before throwing on any failure.
 *
 * @param {import("mongoose").Connection} connection
 * @param {{ defaultConnection?: import("mongoose").Connection | null, requireReplicaSet?: boolean }} [options]
 * @returns {Promise<{ dbName: string, hosts: string[], replicaSetName: string | null }>}
 */
export async function assertIsolatedDemoTestDb(
  connection,
  { defaultConnection = null, requireReplicaSet = false } = {}
) {
  const closeSafely = async () => {
    if (typeof connection?.close === "function") {
      await Promise.resolve(connection.close()).catch(() => null);
    }
  };

  if (!connection) {
    throw new Error("Refusing to run demo integration tests without an active connection");
  }

  if (defaultConnection && connection === defaultConnection) {
    await closeSafely();
    throw new Error("Refusing to run demo integration tests on the default Mongoose connection");
  }

  const dbName = String(connection?.name || "").trim();
  const rawHost = String(connection?.host || "");
  const hosts = rawHost
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (dbName !== ALLOWED_DEMO_TEST_DB_NAME) {
    await closeSafely();
    throw new Error(
      `Refusing to run demo integration tests on non-demo-test database: ${dbName || "<empty>"}`
    );
  }

  if (hosts.length === 0 || !hosts.every(isAllowedDemoTestHost)) {
    await closeSafely();
    throw new Error(
      `Refusing to run demo integration tests on non-allowlisted host: ${hosts.map(normalizeHost).join(",") || "<empty>"}`
    );
  }

  let replicaSetName = null;
  if (requireReplicaSet) {
    if (!connection.db || typeof connection.db.admin !== "function") {
      await closeSafely();
      throw new Error("Refusing to run demo integration tests: cannot inspect MongoDB topology");
    }

    const hello = await connection.db.admin().command({ hello: 1 });
    replicaSetName = typeof hello?.setName === "string" ? hello.setName : null;
    if (!replicaSetName) {
      await closeSafely();
      throw new Error(
        "Refusing to run demo integration tests: target MongoDB server is not a replica set"
      );
    }
  }

  return {
    dbName,
    hosts: hosts.map(normalizeHost),
    replicaSetName
  };
}

/**
 * Validate `TEST_DEMO_MONGODB_URI` before opening a socket, connect using a
 * dedicated `createConnection()` instance, and verify the live connection.
 *
 * @param {typeof import("mongoose")} mongooseInstance
 * @param {string | undefined} uri
 * @param {{ requireReplicaSet?: boolean }} [options]
 */
export async function connectIsolatedDemoTestDb(
  mongooseInstance,
  uri,
  { requireReplicaSet = true } = {}
) {
  assertIsolatedDemoTestMongoUri(uri);
  const connection = mongooseInstance.createConnection(uri, {
    serverSelectionTimeoutMS: 5000
  });

  try {
    await connection.asPromise();
    const info = await assertIsolatedDemoTestDb(connection, {
      defaultConnection: mongooseInstance.connection,
      requireReplicaSet
    });
    return { connection, info };
  } catch (err) {
    await connection.close().catch(() => null);
    throw err;
  }
}

export { ALLOWED_DEMO_TEST_DB_NAME };
