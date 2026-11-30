import type { Context } from "hono";
import { JsonResponse } from "../utils/response.js";
import { batchService } from "../services/batch.service.js";
import { AppError } from "../utils/error.js";
import { parsePaginationParams, buildPaginationMeta } from "../utils/pagination.js";
import { sanitizeForRole } from "../utils/sanitizer.js";
import type {
  CreateBatchInput,
  UpdateBatchInput,
  UpdateBatchStatusInput,
  UpdateBatchRateInput,
} from "../validators/batch.validator.js";

export class BatchController {
  /** GET /batches */
  async list(c: Context): Promise<Response> {
    try {
      const role = c.get("role");
      const query = c.req.query();
      const pagination = parsePaginationParams(query);
      const filter = {
        storeId: query.storeId,
        status: query.status as any,
        page: pagination.page,
        limit: pagination.limit,
      };

      const result = await batchService.listBatches(filter);
      const meta = buildPaginationMeta(result.total, pagination);
      const sanitized = sanitizeForRole(role, result.batches);
      return JsonResponse.success(c, sanitized, "Daftar batch berhasil diambil", meta as any);
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** GET /batches/:id */
  async getById(c: Context): Promise<Response> {
    try {
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const batch = await batchService.getBatchById(id);
      const sanitized = sanitizeForRole(role, batch);
      return JsonResponse.success(c, sanitized, "Detail batch berhasil diambil");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** POST /batches */
  async create(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const body = c.req.valid("json" as never) as CreateBatchInput;
      const batch = await batchService.createBatch(body, actorId);
      const sanitized = sanitizeForRole(role, batch);
      return JsonResponse.created(c, sanitized, "Batch berhasil dibuat");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** PATCH /batches/:id */
  async update(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateBatchInput;
      const updated = await batchService.updateBatch(id, body, actorId);
      const sanitized = sanitizeForRole(role, updated);
      return JsonResponse.success(c, sanitized, "Batch berhasil diperbarui");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** PATCH /batches/:id/status */
  async updateStatus(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const actorRole = c.get("role");
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateBatchStatusInput;
      const updated = await batchService.updateBatchStatus(id, body, actorId, actorRole);
      const sanitized = sanitizeForRole(actorRole, updated);
      return JsonResponse.success(c, sanitized, "Status batch berhasil diubah");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }

  /** PUT /batches/:id/rate */
  async updateRate(c: Context): Promise<Response> {
    try {
      const actorId = c.get("userId") as string;
      const role = c.get("role");
      const id = c.req.param("id") as string;
      const body = c.req.valid("json" as never) as UpdateBatchRateInput;
      const updated = await batchService.updateBatchRate(id, body, actorId);
      const sanitized = sanitizeForRole(role, updated);
      return JsonResponse.success(c, sanitized, "Kurs batch berhasil diubah");
    } catch (err: any) {
      if (err instanceof AppError) return JsonResponse.error(c, err.code, err.message, err.statusCode, err.details);
      throw err;
    }
  }
}

export const batchController = new BatchController();
