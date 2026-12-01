import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { orderController } from "../controllers/order.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";
import {
  updateOrderItemSchema,
  updateOrderItemStatusSchema,
} from "../validators/order.validator.js";
import { JsonResponse } from "../utils/response.js";
import { USER_ROLES } from "../constants/index.js";

const orderItemRoutes = new Hono();

orderItemRoutes.use("*", authenticate, authorize(USER_ROLES.OWNER, USER_ROLES.ADMIN));

orderItemRoutes.patch(
  "/:id",
  zValidator("json", updateOrderItemSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi pembaruan item gagal", result.error.issues);
    }
  }),
  (c) => orderController.updateItem(c)
);

orderItemRoutes.delete("/:id", (c) => orderController.deleteItem(c));

orderItemRoutes.patch(
  "/:id/status",
  zValidator("json", updateOrderItemStatusSchema, (result, c) => {
    if (!result.success) {
      return JsonResponse.badRequest(c, "Validasi status item gagal", result.error.issues);
    }
  }),
  (c) => orderController.updateItemStatus(c)
);

export { orderItemRoutes };
