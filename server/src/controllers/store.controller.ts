import type { Context } from "hono";
import { JsonResponse } from "../utils/response.js";
import { storeService } from "../services/store.service.js";
import { AppError } from "../utils/error.js";
import { parsePaginationParams, buildPaginationMeta } from "../utils/pagination.js";
import type { CreateStoreInput, UpdateStoreInput } from "../validators/store.validator.js";

export class StoreController {
  /** GET /stores */
  async list(c: Context): Promise<Response> {
    try {
      const query = c.req.query();
      const pagination = parsePaginationParams(query);
      const filter = {
        isActive: query.isActive !== undefined ? query.isActive === "true" : undefined,
        page: pagination.page,
        limit: pagination.limit,
      };

      const result = await storeService.listStores(filter);
      const meta = buildPaginationMeta(result.total, pagination);
      return JsonResponse.success(c, result.stores, "Daftar store berhasil diambil", meta as any);
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** GET /stores/:id */
  async getById(c: Context): Promise<Response> {
    try {
      const id = c.req.param("id") as string;
      const store = await storeService.getStoreById(id);
      return JsonResponse.success(c, store, "Detail store berhasil diambil");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** POST /stores */
  async create(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const body = c.req.valid("json" as never) as CreateStoreInput;
      const store = await storeService.createStore(body, actorId);
      return JsonResponse.created(c, store, "Store berhasil dibuat");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** PATCH /stores/:id */
  async update(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateStoreInput;
      const updated = await storeService.updateStore(id, body, actorId);
      return JsonResponse.success(c, updated, "Store berhasil diperbarui");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }
}

export const storeController = new StoreController();
