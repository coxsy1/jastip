import type { Context } from "hono";
import { JsonResponse } from "../utils/response.js";
import { orderService } from "../services/order.service.js";
import { AppError } from "../utils/error.js";
import { parsePaginationParams, buildPaginationMeta } from "../utils/pagination.js";
import { sanitizeForRole } from "../utils/sanitizer.js";
import type {
  AddOrderItemInput,
  CancelOrderInput,
  CreateOrderInput,
  UpdateOrderInput,
  UpdateOrderItemInput,
  UpdateOrderItemStatusInput,
} from "../validators/order.validator.js";

export class OrderController {
  /** GET /orders */
  async list(c: Context): Promise<Response> {
    try {
      const role = c.get("role");
      const query = c.req.query();
      const pagination = parsePaginationParams(query);
      const result = await orderService.listOrders({
        batchId: query.batchId,
        customerId: query.customerId,
        status: query.status as any,
        paymentStatus: query.paymentStatus as any,
        q: query.q,
        page: pagination.page,
        limit: pagination.limit,
      });
      const meta = buildPaginationMeta(result.total, pagination);
      return JsonResponse.success(
        c,
        sanitizeForRole(role, result.orders),
        "Daftar order berhasil diambil",
        meta as any
      );
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** GET /orders/:id */
  async getById(c: Context): Promise<Response> {
    try {
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const order = await orderService.getOrderById(id);
      return JsonResponse.success(c, sanitizeForRole(role, order), "Detail order berhasil diambil");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** POST /orders */
  async create(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const body = c.req.valid("json" as never) as CreateOrderInput;
      const order = await orderService.createOrder(body, actorId, role);
      return JsonResponse.created(c, sanitizeForRole(role, order), "Order berhasil dibuat");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** PATCH /orders/:id */
  async update(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateOrderInput;
      const order = await orderService.updateOrder(id, body, actorId);
      return JsonResponse.success(c, sanitizeForRole(role, order), "Order berhasil diperbarui");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** POST /orders/:id/cancel */
  async cancel(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as CancelOrderInput;
      const order = await orderService.cancelOrder(id, body.reason, actorId);
      return JsonResponse.success(c, sanitizeForRole(role, order), "Order berhasil dibatalkan");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** GET /orders/:id/summary-text */
  async summaryText(c: Context): Promise<Response> {
    try {
      const id = c.req.param("id") as string;
      const data = await orderService.getSummaryText(id);
      return JsonResponse.success(c, data, "Ringkasan teks order berhasil dibuat");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** POST /orders/:id/items */
  async addItem(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as AddOrderItemInput;
      const order = await orderService.addItem(id, body, actorId, role);
      return JsonResponse.created(c, sanitizeForRole(role, order), "Item berhasil ditambahkan ke order");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** PATCH /order-items/:id */
  async updateItem(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const itemId = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateOrderItemInput;
      const order = await orderService.updateItem(itemId, body, actorId, role);
      return JsonResponse.success(c, sanitizeForRole(role, order), "Item order berhasil diperbarui");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** DELETE /order-items/:id */
  async deleteItem(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const itemId = c.req.param("id") as string;
      const body = (await c.req.json().catch(() => null)) as { overrideReason?: string } | null;
      const order = await orderService.deleteItem(itemId, body?.overrideReason, actorId, role);
      return JsonResponse.success(c, sanitizeForRole(role, order), "Item order berhasil dihapus");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }

  /** PATCH /order-items/:id/status */
  async updateItemStatus(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const itemId = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateOrderItemStatusInput;
      const order = await orderService.updateItemStatus(itemId, body.status, actorId);
      return JsonResponse.success(c, sanitizeForRole(role, order), "Status item order berhasil diubah");
    } catch (err: any) {
      if (err instanceof AppError) {
        return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      }
      throw err;
    }
  }
}

export const orderController = new OrderController();
