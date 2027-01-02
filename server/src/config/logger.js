import pino from "pino";
import { env } from "./env.js";

const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      'req.headers["x-csrf-token"]',
      'req.headers["x-demo-csrf-token"]',
      'req.headers["x-marketpulse-proxy-secret"]',
      'res.headers["set-cookie"]',
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.refreshToken",
      "*.secret",
      "*.proxySecret",
      "*.demoCsrfToken",
      "*.sessionToken",
      "*.rawSessionToken",
      "*.rawToken",
      "*.sessionTokenHash",
      "*.ticket",
      "*.ticketHash",
      "*.handoffUrl",
      "*.contextToken",
      "*.mp_demo_session",
      "*.mp_demo_csrf"
    ],
    censor: "[REDACTED]"
  },
  base: {
    service: "marketpulse-server",
    env: env.NODE_ENV
  }
});

export default logger;
