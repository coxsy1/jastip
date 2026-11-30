import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { storeController } from "../controllers/store.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import { createStoreSchema, updateStoreSchema } from "../validators/store.validator.js";
import { JsonResponse } from "../utils/response.js";
import { USER_ROLES } from "../constants/index.js";

const storeRoutes = new Hono();

// GET /stores — semua user login bisa melihat daftar store
storeRoutes.get("/", authenticate, (c) => storeController.list(c));

// GET /stores/:id — semua user login
storeRoutes.get("/:id", authenticate, (c) => storeController.getById(c));

// POST /stores — hanya Owner
storeRoutes.post(
  "/",
  authenticate,
  authorize(USER_ROLES.OWNER),
  zValidator("json", createStoreSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi data store gagal", result.error.issues);
    }
  }),
  (c) => storeController.create(c)
);

// PATCH /stores/:id — hanya Owner
storeRoutes.patch(
  "/:id",
  authenticate,
  authorize(USER_ROLES.OWNER),
  zValidator("json", updateStoreSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi pembaruan store gagal", result.error.issues);
    }
  }),
  (c) => storeController.update(c)
);

export { storeRoutes };
