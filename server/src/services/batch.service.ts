import {
  batchRepository,
  type BatchEntity,
  type BatchQueryFilter,
} from "../repositories/batch.repository.js";
import { storeRepository } from "../repositories/store.repository.js";
import { AppError } from "../utils/error.js";
import {
  ERROR_CODES,
  BATCH_STATUS_TRANSITIONS,
  BATCH_STATUSES,
  USER_ROLES,
  type UserRole,
} from "../constants/index.js";
import { writeAuditLog } from "../utils/audit.js";
import type {
  CreateBatchInput,
  UpdateBatchInput,
  UpdateBatchStatusInput,
  UpdateBatchRateInput,
} from "../validators/batch.validator.js";

const BATCH_STAGE_ORDER: Record<string, number> = {
  OPEN: 0,
  CLOSED: 1,
  ORDERED: 2,
  ARRIVED: 3,
  DONE: 4,
};

export class BatchService {
  async listBatches(filter: BatchQueryFilter): Promise<{ batches: BatchEntity[]; total: number }> {
    return batchRepository.findMany(filter);
  }

  async getBatchById(id: string): Promise<BatchEntity> {
    const batch = await batchRepository.findById(id);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);
    return batch;
  }

  async createBatch(input: CreateBatchInput, actorId?: string): Promise<BatchEntity> {
    // Validasi store exists
    const store = await storeRepository.findById(input.storeId);
    if (!store) throw AppError.notFound("Store tidak ditemukan", ERROR_CODES.NOT_FOUND);
    if (!store.isActive) {
      throw AppError.badRequest("Store tidak aktif", ERROR_CODES.VALIDATION_ERROR);
    }

    // Cek kode batch unik
    const existing = await batchRepository.findByCode(input.code);
    if (existing) {
      throw AppError.conflict("Kode batch sudah digunakan", ERROR_CODES.CONFLICT, {
        field: "code",
        issue: "duplicate",
      });
    }

    // rateIdr default = visaRate
    const rateIdr = input.rateIdr ?? input.visaRate;

    const batch = await batchRepository.create({
      storeId: input.storeId,
      code: input.code,
      name: input.name.trim(),
      currencyCode: input.currencyCode,
      visaRate: input.visaRate,
      visaRateDate: input.visaRateDate ?? null,
      rateIdr,
      feeType: input.feeType,
      feeValue: input.feeValue,
      roundingIdr: input.roundingIdr,
      minPaidPercent: input.minPaidPercent,
      allocateBy: input.allocateBy,
      cutoffAt: input.cutoffAt ?? null,
      storeEndsAt: input.storeEndsAt ?? null,
    });

    await writeAuditLog({
      actorId,
      entity: "batches",
      entityId: batch.id,
      action: "CREATE_BATCH",
      after: { code: batch.code, name: batch.name, storeId: batch.storeId },
    });

    return batch;
  }

  async updateBatch(id: string, input: UpdateBatchInput, actorId?: string): Promise<BatchEntity> {
    const batch = await batchRepository.findById(id);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const effectiveCutoffAt = input.cutoffAt ?? batch.cutoffAt;
    const effectiveStoreEndsAt = input.storeEndsAt ?? batch.storeEndsAt;
    if (effectiveCutoffAt && effectiveStoreEndsAt && effectiveCutoffAt >= effectiveStoreEndsAt) {
      throw AppError.badRequest(
        "cutoffAt harus sebelum storeEndsAt",
        ERROR_CODES.VALIDATION_ERROR,
        { field: "cutoffAt" }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (input.name !== undefined) updateData.name = input.name.trim();
    if (input.currencyCode !== undefined) updateData.currencyCode = input.currencyCode;
    if (input.feeType !== undefined) updateData.feeType = input.feeType;
    if (input.feeValue !== undefined) updateData.feeValue = input.feeValue;
    if (input.roundingIdr !== undefined) updateData.roundingIdr = input.roundingIdr;
    if (input.minPaidPercent !== undefined) updateData.minPaidPercent = input.minPaidPercent;
    if (input.allocateBy !== undefined) updateData.allocateBy = input.allocateBy;
    if (input.cutoffAt !== undefined) updateData.cutoffAt = input.cutoffAt;
    if (input.storeEndsAt !== undefined) updateData.storeEndsAt = input.storeEndsAt;

    const updated = await batchRepository.update(id, updateData);

    await writeAuditLog({
      actorId,
      entity: "batches",
      entityId: id,
      action: "UPDATE_BATCH",
      before: { name: batch.name },
      after: updateData,
    });

    return updated;
  }

  /**
   * Transisi status batch sesuai peta: OPEN→CLOSED→ORDERED→ARRIVED→DONE|CANCELLED
   * 409 INVALID_STATE_TRANSITION bila transisi tidak valid; mundur hanya Owner + alasan (PRD §7)
   */
  async updateBatchStatus(
    id: string,
    input: UpdateBatchStatusInput,
    actorId?: string,
    actorRole?: UserRole
  ): Promise<BatchEntity> {
    const batch = await batchRepository.findById(id);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const currentStatus = batch.status;
    const newStatus = input.status;

    if (currentStatus === newStatus) return batch;

    const allowedForward = BATCH_STATUS_TRANSITIONS[currentStatus] || [];
    const isForward = allowedForward.includes(newStatus);

    if (!isForward) {
      const currentOrder = BATCH_STAGE_ORDER[currentStatus];
      const newOrder = BATCH_STAGE_ORDER[newStatus];
      const isBackward =
        (currentOrder !== undefined && newOrder !== undefined && newOrder < currentOrder) ||
        (currentStatus === BATCH_STATUSES.CANCELLED && newStatus === BATCH_STATUSES.OPEN);

      if (!isBackward) {
        throw AppError.conflict(
          `Transisi status batch dari ${currentStatus} ke ${newStatus} tidak valid`,
          ERROR_CODES.INVALID_STATE_TRANSITION
        );
      }

      // Mundur hanya Owner dengan alasan
      if (actorRole !== USER_ROLES.OWNER) {
        throw AppError.forbidden(
          "Hanya Owner yang boleh memundurkan status batch",
          ERROR_CODES.FORBIDDEN
        );
      }
      if (!input.reason || input.reason.trim().length === 0) {
        throw AppError.badRequest(
          "Alasan wajib diisi untuk memundurkan status batch",
          ERROR_CODES.VALIDATION_ERROR
        );
      }
    }

    const updated = await batchRepository.updateStatus(id, newStatus);

    await writeAuditLog({
      actorId,
      entity: "batches",
      entityId: id,
      action: "CHANGE_BATCH_STATUS",
      before: { status: currentStatus },
      after: { status: newStatus, reason: input.reason },
    });

    return updated;
  }

  /**
   * Ubah kurs batch — hanya memengaruhi item baru (item lama tetap pakai snapshot).
   * PRD §3: "Kurs disalin (snapshot) ke tiap item saat dibuat. Mengubah kurs batch hanya memengaruhi item baru"
   */
  async updateBatchRate(
    id: string,
    input: UpdateBatchRateInput,
    actorId?: string
  ): Promise<BatchEntity> {
    const batch = await batchRepository.findById(id);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const oldRate = batch.rateIdr;
    const updated = await batchRepository.updateRate(id, input.rateIdr);

    await writeAuditLog({
      actorId,
      entity: "batches",
      entityId: id,
      action: "CHANGE_BATCH_RATE",
      before: { rateIdr: oldRate },
      after: { rateIdr: input.rateIdr },
    });

    return updated;
  }
}

export const batchService = new BatchService();
