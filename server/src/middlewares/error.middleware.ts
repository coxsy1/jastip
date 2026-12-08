import type { ErrorHandler } from "hono";
import { ZodError } from "zod";
import { ERROR_CODES } from "../constants/index.js";
import type { AppEnv } from "../types/context.js";
import { AppError } from "../utils/error.js";
import { JsonResponse } from "../utils/response.js";
import { logger } from "../utils/logger.js";
import { captureException } from "../utils/sentry.js";

function extractRetryAfterSeconds(details: unknown): number | null {
  if (!details || typeof details !== "object") return null;
  const record = details as Record<string, unknown>;
  if (typeof record.retryAfterSec === "number" && record.retryAfterSec > 0) {
    return Math.ceil(record.retryAfterSec);
  }
  if (typeof record.retryAfterMs === "number" && record.retryAfterMs > 0) {
    return Math.ceil(record.retryAfterMs / 1000);
  }
  return null;
}

/**
 * Centralized global error handler for Hono app.onError.
 */
export const globalErrorHandler: ErrorHandler<AppEnv> = (err, c) => {
  const requestId = c.get("requestId");
  const userId = c.get("userId");
  const reqLogger = c.get("logger") ?? logger;

  if (err instanceof AppError) {
    if (!err.isOperational) {
      reqLogger.error(
        { err, code: err.code, statusCode: err.statusCode },
        "Non-operational AppError"
      );
      captureException(err, { requestId, method: c.req.method, path: c.req.path, userId });
    } else {
      reqLogger.warn(
        { code: err.code, statusCode: err.statusCode, message: err.message },
        "Operational error"
      );
    }

    if (err.code === ERROR_CODES.RATE_LIMITED) {
      const retryAfter = extractRetryAfterSeconds(err.details);
      if (retryAfter !== null) {
        c.header("Retry-After", String(retryAfter));
      }
    }

    return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
  }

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

  if (prismaErr?.code === "P2002") {
    const target = Array.isArray(prismaErr.meta?.target) ? prismaErr.meta.target.join(", ") : "field";
    return JsonResponse.conflict(c, `Data dengan ${target} tersebut sudah terdaftar`);
  }

  if (prismaErr?.code === "P2025") {
    return JsonResponse.notFound(c, "Data tidak ditemukan atau sudah dihapus");
  }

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
};
