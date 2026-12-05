import * as Sentry from "@sentry/node";
import { config } from "../config/index.js";

let isInitialized = false;

/**
 * Initializes Sentry error tracking if SENTRY_DSN is configured.
 */
export function initSentry(): void {
  if (isInitialized || !config.observability.sentryDsn) {
    return;
  }

  Sentry.init({
    dsn: config.observability.sentryDsn,
    environment: config.app.env,
    tracesSampleRate: config.app.env === "production" ? 0.1 : 1.0,
  });

  isInitialized = true;
}

export interface SentryErrorContext {
  requestId?: string;
  method?: string;
  path?: string;
  userId?: string;
}

/**
 * Captures an unhandled/non-operational error in Sentry with request correlation context.
 */
export function captureException(err: unknown, context?: SentryErrorContext): void {
  if (!isInitialized) {
    return;
  }

  Sentry.withScope((scope) => {
    if (context?.requestId) scope.setTag("requestId", context.requestId);
    if (context?.method) scope.setTag("method", context.method);
    if (context?.path) scope.setTag("path", context.path);
    if (context?.userId) scope.setUser({ id: context.userId });
    Sentry.captureException(err);
  });
}

/**
 * Flushes pending Sentry events before shutdown.
 */
export async function flushSentry(timeoutMs: number = 2000): Promise<void> {
  if (!isInitialized) {
    return;
  }
  await Sentry.close(timeoutMs);
}
