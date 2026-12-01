import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { orderController } from "../controllers/order.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import {
  addOrderItemSchema,
  cancelOrderSchema,
  createOrderSchema,
  updateOrderSchema,
} from "../validators/order.validator.js";
import { JsonResponse } from "../utils/response.js";
import { USER_ROLES } from "../constants/index.js";

const orderRoutes = new Hono();

orderRoutes.use("*", authenticate, authorize(USER_ROLES.OWNER, USER_ROLES.ADMIN));

orderRoutes.get("/", (c) => orderController.list(c));

orderRoutes.post(
  "/",
  zValidator("json", createOrderSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi data order gagal", result.error.issues);
    }
  }),
  (c) => orderController.create(c)
);

orderRoutes.get("/:id", (c) => orderController.getById(c));

orderRoutes.patch(
  "/:id",
  zValidator("json", updateOrderSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi pembaruan order gagal", result.error.issues);
    }
  }),
  (c) => orderController.update(c)
);

orderRoutes.post(
  "/:id/cancel",
  zValidator("json", cancelOrderSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi pembatalan order gagal", result.error.issues);
    }
  }),
  (c) => orderController.cancel(c)
);

orderRoutes.get("/:id/summary-text", (c) => orderController.summaryText(c));

orderRoutes.post(
  "/:id/items",
  zValidator("json", addOrderItemSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi tambah item gagal", result.error.issues);
    }
  }),
  (c) => orderController.addItem(c)
);

export { orderRoutes };
