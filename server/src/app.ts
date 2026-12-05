import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { ZodError } from "zod";
import { config } from "./config/index.js";
import { apiRouter } from "./routes/index.js";
import { AUTH_CONSTANTS, ERROR_CODES } from "./constants/index.js";
import { apiKeyMiddleware, REQUEST_ID_HEADER, requestIdMiddleware } from "./middlewares/index.js";
import { JsonResponse } from "./utils/response.js";
import { AppError } from "./utils/error.js";
import { logger } from "./utils/logger.js";
import { captureException, initSentry } from "./utils/sentry.js";
import type { AppEnv } from "./types/hono.js";

initSentry();

const app = new Hono<AppEnv>();

// Global Middlewares
app.use("*", requestIdMiddleware);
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

// Global Error Handler
app.onError((err: unknown, c) => {
  const requestId = c.get("requestId");
  const userId = c.get("userId");
  const reqLogger = c.get("logger") ?? logger;

  if (err instanceof AppError) {
    if (!err.isOperational) {
      reqLogger.error({ err, code: err.code, statusCode: err.statusCode }, "Non-operational AppError");
      captureException(err, { requestId, method: c.req.method, path: c.req.path, userId });
    } else {
      reqLogger.warn({ code: err.code, statusCode: err.statusCode, message: err.message }, "Operational error");
    }
    return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
  }

  // Handle Zod validation error thrown directly
  if (err instanceof ZodError || (err instanceof Error && err.name === "ZodError")) {
    const zodIssues = err instanceof ZodError ? err.issues : undefined;
    return JsonResponse.badRequest(
      c,
      "Validasi input gagal",
      zodIssues,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const prismaErr = err as { code?: string; meta?: { target?: unknown } } | null;

  // Handle Prisma unique constraint violation (P2002)
  if (prismaErr?.code === "P2002") {
    const target = Array.isArray(prismaErr.meta?.target) ? prismaErr.meta.target.join(", ") : "field";
    return JsonResponse.conflict(c, `Data dengan ${target} tersebut sudah terdaftar`);
  }

  // Handle Prisma record not found (P2025)
  if (prismaErr?.code === "P2025") {
    return JsonResponse.notFound(c, "Data tidak ditemukan atau sudah dihapus");
  }

  // Handle Prisma malformed UUID / invalid input format (P2023)
  if (prismaErr?.code === "P2023") {
    return JsonResponse.badRequest(
      c,
      "Format parameter ID tidak valid (harus berupa UUID)",
      undefined,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  reqLogger.error({ err, method: c.req.method, path: c.req.path }, "Unhandled internal server error");
  captureException(err, { requestId, method: c.req.method, path: c.req.path, userId });

  return JsonResponse.internalServerError(
    c,
    "Terjadi kesalahan internal pada server",
    ERROR_CODES.INTERNAL_ERROR
  );
});

export { app };
