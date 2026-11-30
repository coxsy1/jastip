import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { batchController } from "../controllers/batch.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import {
  createBatchSchema,
  updateBatchSchema,
  updateBatchStatusSchema,
  updateBatchRateSchema,
} from "../validators/batch.validator.js";
import { JsonResponse } from "../utils/response.js";
import { USER_ROLES } from "../constants/index.js";

const batchRoutes = new Hono();

// GET /batches — semua user login bisa melihat daftar batch
batchRoutes.get("/", authenticate, (c) => batchController.list(c));

// GET /batches/:id — semua user login
batchRoutes.get("/:id", authenticate, (c) => batchController.getById(c));

// POST /batches — hanya Owner
batchRoutes.post(
  "/",
  authenticate,
  authorize(USER_ROLES.OWNER),
  zValidator("json", createBatchSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi data batch gagal", result.error.issues);
    }
  }),
  (c) => batchController.create(c)
);

// PATCH /batches/:id — hanya Owner
batchRoutes.patch(
  "/:id",
  authenticate,
  authorize(USER_ROLES.OWNER),
  zValidator("json", updateBatchSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi pembaruan batch gagal", result.error.issues);
    }
  }),
  (c) => batchController.update(c)
);

// PATCH /batches/:id/status — hanya Owner
batchRoutes.patch(
  "/:id/status",
  authenticate,
  authorize(USER_ROLES.OWNER),
  zValidator("json", updateBatchStatusSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi perubahan status gagal", result.error.issues);
    }
  }),
  (c) => batchController.updateStatus(c)
);

// PUT /batches/:id/rate — hanya Owner
batchRoutes.put(
  "/:id/rate",
  authenticate,
  authorize(USER_ROLES.OWNER),
  zValidator("json", updateBatchRateSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi kurs gagal", result.error.issues);
    }
  }),
  (c) => batchController.updateRate(c)
);

export { batchRoutes };
