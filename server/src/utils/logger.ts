import pino from "pino";
import { config } from "../config/index.js";

const REDACT_PATHS = [
  "password",
  "oldPassword",
  "newPassword",
  "token",
  "accessToken",
  "refreshToken",
  "authorization",
  "x-api-key",
  "phoneWa",
  "shipPhone",
  "*.password",
  "*.oldPassword",
  "*.newPassword",
  "*.token",
  "*.accessToken",
  "*.refreshToken",
  "*.authorization",
  "*.phoneWa",
  "*.shipPhone",
  "req.headers.authorization",
  "req.headers['x-api-key']",
  "req.headers.cookie",
  "headers.authorization",
  "headers['x-api-key']",
  "headers.cookie",
];

/**
 * Structured JSON logger (Pino) with automatic sensitive field redaction.
 */
export const logger = pino({
  level: config.observability.logLevel,
  base: {
    service: config.app.name,
    env: config.app.env,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: REDACT_PATHS,
    censor: "[REDACTED]",
  },
});

export type AppLogger = typeof logger;
