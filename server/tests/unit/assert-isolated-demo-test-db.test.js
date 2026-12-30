import { describe, expect, it, vi } from "vitest";
import {
  ALLOWED_DEMO_TEST_DB_NAME,
  assertIsolatedDemoTestDb,
  assertIsolatedDemoTestMongoUri,
  connectIsolatedDemoTestDb
} from "../helpers/assertIsolatedDemoTestDb.js";

describe("assertIsolatedDemoTestDb safety guard", () => {
  it("accepts safe localhost, loopback, IPv6, and CI test host URIs for marketpulse_test_demo", () => {
    expect(ALLOWED_DEMO_TEST_DB_NAME).toBe("marketpulse_test_demo");

    expect(
      assertIsolatedDemoTestMongoUri(
        "mongodb://127.0.0.1:27017/marketpulse_test_demo?replicaSet=rs0"
      )
    ).toEqual({
      dbName: "marketpulse_test_demo",
      hosts: ["127.0.0.1"],
      authSources: [],
      replicaSet: "rs0"
    });

    expect(
      assertIsolatedDemoTestMongoUri("mongodb://localhost:27017/marketpulse_test_demo")
    ).toEqual({
      dbName: "marketpulse_test_demo",
      hosts: ["localhost"],
      authSources: [],
      replicaSet: ""
    });

    expect(
      assertIsolatedDemoTestMongoUri(
        "mongodb://[::1]:27017/marketpulse_test_demo?replicaSet=rs0&authSource=admin"
      )
    ).toEqual({
      dbName: "marketpulse_test_demo",
      hosts: ["[::1]"],
      authSources: ["admin"],
      replicaSet: "rs0"
    });

    expect(
      assertIsolatedDemoTestMongoUri(
        "mongodb://mongodb-test:27017/marketpulse_test_demo?replicaSet=rs0"
      )
    ).toEqual({
      dbName: "marketpulse_test_demo",
      hosts: ["mongodb-test"],
      authSources: [],
      replicaSet: "rs0"
    });
  });

  it("rejects missing URIs, mongodb+srv, Atlas, remote hosts, and non-demo-test DB names", () => {
    expect(() => assertIsolatedDemoTestMongoUri("")).toThrow(/TEST_DEMO_MONGODB_URI is required/i);
    expect(() => assertIsolatedDemoTestMongoUri(undefined)).toThrow(
      /TEST_DEMO_MONGODB_URI is required/i
    );

    expect(() =>
      assertIsolatedDemoTestMongoUri(
        "mongodb+srv://user:secret@cluster0.abc12.mongodb.net/marketpulse_test_demo"
      )
    ).toThrow(/mongodb\+srv/i);

    expect(() =>
      assertIsolatedDemoTestMongoUri(
        "mongodb://cluster0.abc12.mongodb.net:27017/marketpulse_test_demo"
      )
    ).toThrow(/non-allowlisted host/i);

    for (const badDb of [
      "",
      "marketpulse",
      "marketpulse_test",
      "marketpulse_demo",
      "admin",
      "local",
      "config",
      "custom_other"
    ]) {
      expect(() =>
        assertIsolatedDemoTestMongoUri(`mongodb://127.0.0.1:27017/${badDb}?replicaSet=rs0`)
      ).toThrow(/non-demo-test database/i);
    }
  });

  it("rejects mixed safe + unsafe host lists, fragments, malformed encoding, and never leaks credentials", () => {
    expect(() =>
      assertIsolatedDemoTestMongoUri(
        "mongodb://demo:supersecret@127.0.0.1:27017,evil.example.com:27017/marketpulse_test_demo"
      )
    ).toThrow(/non-allowlisted host: evil\.example\.com/);

    expect(() =>
      assertIsolatedDemoTestMongoUri("mongodb://127.0.0.1:27017/marketpulse_test_demo%ZZ")
    ).toThrow(/invalid database name encoding/i);

    expect(() =>
      assertIsolatedDemoTestMongoUri("mongodb://127.0.0.1:27017/marketpulse#marketpulse_test_demo")
    ).toThrow(/non-demo-test database/i);

    try {
      assertIsolatedDemoTestMongoUri(
        "mongodb://admin:supersecret@evil.example.com:27017/marketpulse_test_demo"
      );
    } catch (err) {
      expect(err.message).not.toContain("supersecret");
      expect(err.message).not.toContain("admin:");
    }
  });

  it("rejects forbidden authSource values case-insensitively including duplicate params", () => {
    expect(() =>
      assertIsolatedDemoTestMongoUri(
        "mongodb://127.0.0.1:27017/marketpulse_test_demo?authSource=marketpulse"
      )
    ).toThrow(/forbidden authSource: marketpulse/i);

    expect(() =>
      assertIsolatedDemoTestMongoUri(
        "mongodb://127.0.0.1:27017/marketpulse_test_demo?authSource=admin&authsource=marketpulse_test"
      )
    ).toThrow(/forbidden authSource: marketpulse_test/i);
  });

  it("closes live connections when DB name, host, default-connection aliasing, or replica-set check fails", async () => {
    const defaultConn = {
      name: "marketpulse_test_demo",
      host: "127.0.0.1",
      close: vi.fn().mockResolvedValue(undefined)
    };
    await expect(
      assertIsolatedDemoTestDb(defaultConn, { defaultConnection: defaultConn })
    ).rejects.toThrow(/default Mongoose connection/i);
    expect(defaultConn.close).toHaveBeenCalledTimes(1);

    const wrongDbConn = {
      name: "marketpulse_test",
      host: "127.0.0.1",
      close: vi.fn().mockResolvedValue(undefined)
    };
    await expect(assertIsolatedDemoTestDb(wrongDbConn)).rejects.toThrow(/non-demo-test database/i);
    expect(wrongDbConn.close).toHaveBeenCalledTimes(1);

    const wrongHostConn = {
      name: "marketpulse_test_demo",
      host: "cluster0.abc.mongodb.net",
      close: vi.fn().mockResolvedValue(undefined)
    };
    await expect(assertIsolatedDemoTestDb(wrongHostConn)).rejects.toThrow(/non-allowlisted host/i);
    expect(wrongHostConn.close).toHaveBeenCalledTimes(1);

    const standaloneConn = {
      name: "marketpulse_test_demo",
      host: "127.0.0.1",
      close: vi.fn().mockResolvedValue(undefined),
      db: {
        admin: () => ({
          command: vi.fn().mockResolvedValue({ isWritablePrimary: true })
        })
      }
    };
    await expect(
      assertIsolatedDemoTestDb(standaloneConn, { requireReplicaSet: true })
    ).rejects.toThrow(/not a replica set/i);
    expect(standaloneConn.close).toHaveBeenCalledTimes(1);

    const rsConn = {
      name: "marketpulse_test_demo",
      host: "127.0.0.1",
      close: vi.fn().mockResolvedValue(undefined),
      db: {
        admin: () => ({
          command: vi.fn().mockResolvedValue({ setName: "rs0", isWritablePrimary: true })
        })
      }
    };
    await expect(assertIsolatedDemoTestDb(rsConn, { requireReplicaSet: true })).resolves.toEqual({
      dbName: "marketpulse_test_demo",
      hosts: ["127.0.0.1"],
      replicaSetName: "rs0"
    });
    expect(rsConn.close).not.toHaveBeenCalled();
  });

  it("refuses to call createConnection when URI validation fails", async () => {
    const createConnectionSpy = vi.fn();
    await expect(
      connectIsolatedDemoTestDb(
        { createConnection: createConnectionSpy, connection: {} },
        "mongodb+srv://prod.mongodb.net/marketpulse"
      )
    ).rejects.toThrow(/mongodb\+srv/i);
    expect(createConnectionSpy).not.toHaveBeenCalled();
  });
});
