import { describe, expect, it, vi } from "vitest";
import {
  assertIsolatedTestDb,
  assertIsolatedTestMongoUri,
  connectIsolatedTestDb
} from "../helpers/assertIsolatedTestDb.js";

describe("assertIsolatedTestDb safety guard", () => {
  it("accepts safe localhost, loopback, IPv6, and CI test host URIs for marketpulse_test", () => {
    expect(
      assertIsolatedTestMongoUri("mongodb://127.0.0.1:27017/marketpulse_test?replicaSet=rs0")
    ).toEqual({ dbName: "marketpulse_test", hosts: ["127.0.0.1"] });

    expect(assertIsolatedTestMongoUri("mongodb://localhost:27017/marketpulse_test")).toEqual({
      dbName: "marketpulse_test",
      hosts: ["localhost"]
    });

    expect(
      assertIsolatedTestMongoUri("mongodb://[::1]:27017/marketpulse_test?replicaSet=rs0")
    ).toEqual({ dbName: "marketpulse_test", hosts: ["[::1]"] });

    expect(
      assertIsolatedTestMongoUri("mongodb://mongodb-test:27017/marketpulse_test?replicaSet=rs0")
    ).toEqual({ dbName: "marketpulse_test", hosts: ["mongodb-test"] });
  });

  it("rejects mongodb+srv:// Atlas URIs and production database names", () => {
    expect(() =>
      assertIsolatedTestMongoUri(
        "mongodb+srv://user:secret@marketpulse-cluster.abc12.mongodb.net/marketpulse_test"
      )
    ).toThrow(/mongodb\+srv/i);

    expect(() =>
      assertIsolatedTestMongoUri(
        "mongodb://marketpulse-cluster.abc12.mongodb.net:27017/marketpulse_test"
      )
    ).toThrow(/non-allowlisted host/i);

    expect(() =>
      assertIsolatedTestMongoUri("mongodb://127.0.0.1:27017/marketpulse?replicaSet=rs0")
    ).toThrow(/non-test database/i);

    expect(() => assertIsolatedTestMongoUri("mongodb://127.0.0.1:27017/")).toThrow(
      /non-test database/i
    );

    expect(() => assertIsolatedTestMongoUri("mongodb://127.0.0.1:27017/prod_db")).toThrow(
      /non-test database/i
    );
  });

  it("rejects mixed safe + unsafe replica-set host lists and never leaks credentials", () => {
    expect(() =>
      assertIsolatedTestMongoUri(
        "mongodb://admin:supersecret@127.0.0.1:27017,evil.example.com:27017/marketpulse_test"
      )
    ).toThrowError(/non-allowlisted host: evil\.example\.com/);

    try {
      assertIsolatedTestMongoUri(
        "mongodb://admin:supersecret@evil.example.com:27017/marketpulse_test"
      );
    } catch (err) {
      expect(err.message).not.toContain("supersecret");
      expect(err.message).not.toContain("admin:");
    }
  });

  it("closes active connection before throwing when live connection fails validation", async () => {
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    await expect(
      assertIsolatedTestDb({ name: "marketpulse", host: "127.0.0.1", close: closeSpy })
    ).rejects.toThrow(/non-test database/i);
    expect(closeSpy).toHaveBeenCalledTimes(1);

    const closeHostSpy = vi.fn().mockResolvedValue(undefined);
    await expect(
      assertIsolatedTestDb({
        name: "marketpulse_test",
        host: "cluster0.abc.mongodb.net",
        close: closeHostSpy
      })
    ).rejects.toThrow(/non-allowlisted host/i);
    expect(closeHostSpy).toHaveBeenCalledTimes(1);
  });

  it("refuses to call mongoose.connect when URI fails validation", async () => {
    const connectSpy = vi.fn();
    const disconnectSpy = vi.fn();
    await expect(
      connectIsolatedTestDb(
        { connect: connectSpy, disconnect: disconnectSpy },
        "mongodb+srv://prod.mongodb.net/marketpulse"
      )
    ).rejects.toThrow(/mongodb\+srv/i);
    expect(connectSpy).not.toHaveBeenCalled();
  });
});
