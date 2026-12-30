import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import mongoose from "mongoose";
import { z } from "zod";
import app from "../../src/app.js";
import * as database from "../../src/config/database.js";
import * as demoDatabase from "../../src/config/demoDatabase.js";
import { validateEnv } from "../../src/config/env.js";
import ApiError from "../../src/utils/ApiError.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import { requestLogger } from "../../src/middleware/requestLogger.js";
import { notFound } from "../../src/middleware/notFound.js";

describe("Backend Foundation Integration Tests", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("GET /health", () => {
    it("returns 200 with minimal JSON payload and no authentication required", async () => {
      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/application\/json/i);
      expect(res.headers["x-powered-by"]).toBeUndefined();
      expect(res.headers["x-request-id"]).toBeTruthy();
      expect(res.body).toEqual({
        status: "ok",
        service: "marketpulse-api"
      });
    });

    it("does not perform any production or demo database checks", async () => {
      const prodHealthSpy = vi.spyOn(database, "checkDatabaseHealth");
      const demoHealthSpy = vi.spyOn(demoDatabase, "checkDemoDatabaseHealth");

      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(prodHealthSpy).not.toHaveBeenCalled();
      expect(demoHealthSpy).not.toHaveBeenCalled();
    });

    it("supports HEAD /health with 200 for lightweight uptime monitors", async () => {
      const prodHealthSpy = vi.spyOn(database, "checkDatabaseHealth");

      const res = await request(app).head("/health");

      expect(res.status).toBe(200);
      expect(prodHealthSpy).not.toHaveBeenCalled();
    });
  });

  describe("GET /api/v1/health", () => {
    it("returns 200 and standard success envelope when database ping succeeds", async () => {
      vi.spyOn(database, "checkDatabaseHealth").mockResolvedValue({ status: "connected" });

      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(200);
      expect(res.headers["x-powered-by"]).toBeUndefined();
      expect(res.headers["x-request-id"]).toBeTruthy();
      expect(res.body).toMatchObject({
        success: true,
        message: "Service is healthy",
        data: {
          status: "ok",
          database: "connected"
        },
        meta: {}
      });
      expect(typeof res.body.data.uptimeSeconds).toBe("number");
      expect(typeof res.body.data.timestamp).toBe("string");
    });

    it("returns 503 and standard error envelope when database is disconnected", async () => {
      vi.spyOn(database, "checkDatabaseHealth").mockResolvedValue({ status: "disconnected" });

      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({
        success: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Application is running, but database connectivity is unavailable",
          details: [
            {
              application: "ok",
              database: "disconnected"
            }
          ]
        }
      });
      expect(typeof res.body.requestId).toBe("string");
    });
  });

  describe("Database Health & Connection Failure Handling", () => {
    it("reports disconnected when mongoose readyState is not 1", async () => {
      const result = await database.checkDatabaseHealth({ readyState: 0, db: null });
      expect(result).toEqual({ status: "disconnected" });
    });

    it("reports connected when mongoose readyState is 1 and admin ping succeeds", async () => {
      const pingMock = vi.fn().mockResolvedValue({ ok: 1 });
      const mockConnection = {
        readyState: 1,
        db: { admin: () => ({ ping: pingMock }) }
      };

      const result = await database.checkDatabaseHealth(mockConnection);
      expect(pingMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ status: "connected" });
    });

    it("reports disconnected when admin ping throws an error", async () => {
      const mockConnection = {
        readyState: 1,
        db: { admin: () => ({ ping: vi.fn().mockRejectedValue(new Error("Ping timeout")) }) }
      };

      const result = await database.checkDatabaseHealth(mockConnection);
      expect(result).toEqual({ status: "disconnected" });
    });

    it("throws a clear error when connectDatabase is called without MONGODB_URI", async () => {
      await expect(database.connectDatabase("")).rejects.toThrow(
        "Database connection failed: MONGODB_URI is not configured"
      );
    });

    it("propagates connection error when mongoose.connect fails", async () => {
      vi.spyOn(mongoose, "connect").mockRejectedValue(new Error("ECONNREFUSED"));

      await expect(
        database.connectDatabase("mongodb://127.0.0.1:27017/marketpulse_test")
      ).rejects.toThrow("ECONNREFUSED");
    });
  });

  describe("Not-Found & Centralized Error Handling", () => {
    it("returns 404 with standard error envelope for unknown routes", async () => {
      const res = await request(app).get("/api/v1/does-not-exist");

      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Route GET /api/v1/does-not-exist not found",
          details: []
        }
      });
      expect(typeof res.body.requestId).toBe("string");
    });

    it("returns 400 INVALID_JSON for malformed JSON payloads", async () => {
      const res = await request(app)
        .post("/api/v1/health")
        .set("Content-Type", "application/json")
        .send("{bad-json");

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false,
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON request body",
          details: []
        }
      });
    });

    describe("errorHandler behavior across error types", () => {
      let testApp;

      beforeEach(() => {
        testApp = express();
        testApp.use(requestLogger);
        testApp.get("/api-error", (_req, _res, next) => {
          next(
            new ApiError(422, "SEMANTIC_ERROR", "Invalid state transition", [{ field: "status" }])
          );
        });
        testApp.get("/zod-error", (_req, _res, next) => {
          const parsed = z.object({ name: z.string().min(3) }).safeParse({ name: "ab" });
          next(parsed.error);
        });
        testApp.get("/unexpected-error", (_req, _res, next) => {
          next(new Error("Sensitive internal DB string"));
        });
        testApp.use(notFound);
        testApp.use(errorHandler);
      });

      it("formats ApiError with exact status, code, message, and details", async () => {
        const res = await request(testApp).get("/api-error");
        expect(res.status).toBe(422);
        expect(res.body).toMatchObject({
          success: false,
          error: {
            code: "SEMANTIC_ERROR",
            message: "Invalid state transition",
            details: [{ field: "status" }]
          }
        });
      });

      it("formats ZodError as 400 VALIDATION_ERROR", async () => {
        const res = await request(testApp).get("/zod-error");
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
        expect(res.body.error.details).toHaveLength(1);
        expect(res.body.error.details[0].path).toBe("name");
      });

      it("hides internal error messages and stack traces on 500 errors", async () => {
        const res = await request(testApp).get("/unexpected-error");
        expect(res.status).toBe(500);
        expect(res.body).toMatchObject({
          success: false,
          error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "An unexpected internal error occurred",
            details: []
          }
        });
        expect(JSON.stringify(res.body)).not.toContain("Sensitive internal DB string");
      });
    });
  });

  describe("Environment Validation (Zod)", () => {
    it("allows test environment without MONGODB_URI and applies safe defaults", () => {
      const parsed = validateEnv({ NODE_ENV: "test" });
      expect(parsed.NODE_ENV).toBe("test");
      expect(parsed.PORT).toBe(5000);
      expect(parsed.CLIENT_URL).toBe("http://localhost:5173");
      expect(parsed.DEMO_WEBSITE_URL).toBe("http://localhost:5174");
      expect(parsed.COOKIE_SECURE).toBe(false);
    });

    it("rejects missing MONGODB_URI in production", () => {
      expect(() => validateEnv({ NODE_ENV: "production" })).toThrow("MONGODB_URI");
    });

    it("rejects invalid MONGODB_URI format", () => {
      expect(() =>
        validateEnv({ NODE_ENV: "development", MONGODB_URI: "http://not-mongo" })
      ).toThrow("MONGODB_URI must be a valid MongoDB connection string");
    });

    it("rejects out-of-range PORT", () => {
      expect(() => validateEnv({ NODE_ENV: "test", PORT: "99999" })).toThrow("PORT");
    });
  });
});
