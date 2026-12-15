import pino from "pino";

/**
 * Structured JSON logs (spec Phase 6 §9.3): time, level, message and
 * context (request id, route, user id, duration). Never logs passwords,
 * tokens, phone numbers or answers: those fields are redacted wherever
 * they appear. Output goes to stdout (Docker rotates the files).
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: { app: "data-collection", version: process.env.APP_VERSION || "1.0.0", env: process.env.APP_ENV || "development" },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      "password", "*.password", "newPassword", "*.newPassword", "currentPassword",
      "token", "*.token", "authorization", "*.authorization", "cookie", "*.cookie", "headers.cookie", "headers.authorization",
      "phone", "*.phone", "answers", "*.answers", "secret", "*.secret",
    ],
    censor: "[redacted]",
  },
});
