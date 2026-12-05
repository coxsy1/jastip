import crypto from "node:crypto";
import type { Context, Next } from "hono";
import { logger } from "../utils/logger.js";

const SAFE_REQUEST_ID_REGEX = /^[A-Za-z0-9._-]{1,128}$/;

export const REQUEST_ID_HEADER = "X-Request-ID";

/**
 * Middleware that ensures every request carries a Correlation ID (X-Request-ID),
 * attaches a request-scoped Pino logger, and emits structured access logs.
 */
export async function requestIdMiddleware(c: Context, next: Next): Promise<void> {
  const incomingId = c.req.header(REQUEST_ID_HEADER);
  const requestId =
    incomingId && SAFE_REQUEST_ID_REGEX.test(incomingId) ? incomingId : crypto.randomUUID();

  const reqLogger = logger.child({ requestId });
  c.set("requestId", requestId);
  c.set("logger", reqLogger);

  const start = performance.now();
  try {
    await next();
  } finally {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    c.header(REQUEST_ID_HEADER, requestId);

    reqLogger.info(
      {
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        durationMs,
      },
      "HTTP request completed"
    );
  }
}
