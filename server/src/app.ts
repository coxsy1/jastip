import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { config } from "./config/index.js";
import { apiRouter } from "./routes/index.js";
import { AUTH_CONSTANTS } from "./constants/index.js";
import {
  apiKeyMiddleware,
  clientMetaMiddleware,
  globalErrorHandler,
  REQUEST_ID_HEADER,
  requestIdMiddleware,
} from "./middlewares/index.js";
import { JsonResponse } from "./utils/response.js";
import { initSentry } from "./utils/sentry.js";
import type { AppEnv } from "./types/context.js";

initSentry();

const app = new Hono<AppEnv>();

// Global Middlewares
app.use("*", requestIdMiddleware);
app.use("*", clientMetaMiddleware);
app.use("*", secureHeaders());
app.use(
  "*",
  cors({
    origin: config.cors.origin,
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "Idempotency-Key",
      REQUEST_ID_HEADER,
      AUTH_CONSTANTS.API_KEY_HEADER,
    ],
    exposeHeaders: [REQUEST_ID_HEADER, "Retry-After"],
  })
);

// Traffic Protection: Enforce valid x-api-key across API routes
app.use(`${config.app.apiPrefix}/*`, apiKeyMiddleware);

// Mount API Routes
app.route(config.app.apiPrefix, apiRouter);

// Global 404 Handler
app.notFound((c) => {
  return JsonResponse.notFound(c, `Route not found: ${c.req.method} ${c.req.url}`);
});

// Centralized Global Error Handler
app.onError(globalErrorHandler);

export { app };
