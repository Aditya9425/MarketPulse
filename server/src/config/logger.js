import pino from "pino";
import { env } from "./env.js";

const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.refreshToken",
      "*.secret"
    ],
    censor: "[REDACTED]"
  },
  base: {
    service: "marketpulse-server",
    env: env.NODE_ENV
  }
});

export default logger;
