import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { authController } from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
  loginSchema,
  changePasswordSchema,
  refreshTokenSchema,
  logoutSchema,
} from "../validators/auth.schema.js";
import { ERROR_CODES } from "../constants/index.js";
import { JsonResponse } from "../utils/response.js";
import type { AppEnv } from "../types/context.js";

const authRoutes = new Hono<AppEnv>();

// ==========================================
// 1. PUBLIC ROUTES (Tidak Butuh Autentikasi)
// ==========================================

// POST /auth/login — Rate limit & anti-enumeration ditangani di AuthService
authRoutes.post(
  "/login",
  zValidator("json", loginSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi input login gagal", result.error.issues);
    }
  }),
  authController.login
);

// POST /auth/register — Ditutup (PRD v2 & TODO Tahap 1: akun hanya dibuat oleh Owner via POST /api/v1/users)
authRoutes.post("/register", (c) => {
  return JsonResponse.forbidden(
    c,
    "Registrasi publik ditutup. Akun baru hanya dapat dibuat oleh Owner via POST /api/v1/users",
    ERROR_CODES.FORBIDDEN
  );
});

// POST /auth/refresh — Rotasi refresh token dengan validasi body
authRoutes.post(
  "/refresh",
  zValidator("json", refreshTokenSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi refresh token gagal", result.error.issues);
    }
  }),
  authController.refreshToken
);

// ==========================================
// 2. PROTECTED ROUTES (Butuh Autentikasi JWT)
// ==========================================

// GET /auth/me — Profil user saat ini
authRoutes.get("/me", authenticate, authController.me);

// PATCH /auth/me/password — Ganti password mandiri (PRD AUTH-3)
authRoutes.patch(
  "/me/password",
  authenticate,
  zValidator("json", changePasswordSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi ganti password gagal", result.error.issues);
    }
  }),
  authController.changePassword
);

// POST /auth/logout — Revoke refresh token
authRoutes.post(
  "/logout",
  authenticate,
  zValidator("json", logoutSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi logout gagal", result.error.issues);
    }
  }),
  authController.logout
);

export { authRoutes };
