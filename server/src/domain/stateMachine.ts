import {
  BATCH_STATUSES,
  BATCH_STATUS_TRANSITIONS,
  ERROR_CODES,
  ITEM_STATUSES,
  ITEM_STATUS_TRANSITIONS,
  ORDER_STATUSES,
  ORDER_STATUS_TRANSITIONS,
  USER_ROLES,
  type BatchStatus,
  type ItemStatus,
  type OrderStatus,
  type UserRole,
} from "../constants/index.js";
import { AppError } from "../utils/error.js";

const BATCH_STAGE_ORDER: Record<string, number> = {
  OPEN: 0,
  CLOSED: 1,
  ORDERED: 2,
  ARRIVED: 3,
  DONE: 4,
};

/**
 * Validasi transisi status Batch (maju via peta transisi; mundur hanya Owner + alasan).
 */
export function validateBatchTransition(params: {
  currentStatus: BatchStatus;
  targetStatus: BatchStatus;
  actorRole?: UserRole;
  reason?: string;
}): void {
  const { currentStatus, targetStatus, actorRole, reason } = params;
  if (currentStatus === targetStatus) return;

  const allowedForward = BATCH_STATUS_TRANSITIONS[currentStatus] || [];
  if (allowedForward.includes(targetStatus)) return;

  const currentOrder = BATCH_STAGE_ORDER[currentStatus];
  const targetOrder = BATCH_STAGE_ORDER[targetStatus];
  const isBackward =
    (currentOrder !== undefined && targetOrder !== undefined && targetOrder < currentOrder) ||
    (currentStatus === BATCH_STATUSES.CANCELLED && targetStatus === BATCH_STATUSES.OPEN);

  if (!isBackward) {
    throw AppError.conflict(
      `Transisi status batch dari ${currentStatus} ke ${targetStatus} tidak valid`,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }

  if (actorRole !== USER_ROLES.OWNER) {
    throw AppError.forbidden(
      "Hanya Owner yang boleh memundurkan status batch",
      ERROR_CODES.FORBIDDEN
    );
  }

  if (!reason || reason.trim().length === 0) {
    throw AppError.badRequest(
      "Alasan wajib diisi untuk memundurkan status batch",
      ERROR_CODES.VALIDATION_ERROR
    );
  }
}

/**
 * Validasi transisi status Order.
 */
export function validateOrderTransition(
  currentStatus: OrderStatus,
  targetStatus: OrderStatus
): void {
  if (currentStatus === targetStatus) return;
  const allowed = ORDER_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    throw AppError.conflict(
      `Transisi status order dari ${currentStatus} ke ${targetStatus} tidak valid`,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }
}

/**
 * Validasi transisi status OrderItem.
 */
export function validateItemTransition(
  currentStatus: ItemStatus,
  targetStatus: ItemStatus
): void {
  if (currentStatus === targetStatus) return;
  const allowed = ITEM_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    throw AppError.conflict(
      `Transisi status item dari ${currentStatus} ke ${targetStatus} tidak valid`,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }
}

/**
 * Menurunkan status Order otomatis berdasarkan status item-itemnya (PRD §7, Kriteria 7):
 * - Semua item aktif ARRIVED -> ARRIVED
 * - Semua item aktif sudah dibeli (ORDERED/ARRIVED, tanpa PENDING) -> PURCHASED
 * - Jika masih ada PENDING saat order masih OPEN/PURCHASED -> OPEN
 */
export function deriveOrderStatusFromItems(
  currentOrderStatus: OrderStatus,
  itemStatuses: ItemStatus[]
): OrderStatus {
  if (
    currentOrderStatus === ORDER_STATUSES.CANCELLED ||
    currentOrderStatus === ORDER_STATUSES.SHIPPED ||
    currentOrderStatus === ORDER_STATUSES.DONE
  ) {
    return currentOrderStatus;
  }

  const active = itemStatuses.filter((s) => s !== ITEM_STATUSES.CANCELLED);
  if (active.length === 0) {
    return currentOrderStatus;
  }

  if (active.every((s) => s === ITEM_STATUSES.ARRIVED)) {
    return ORDER_STATUSES.ARRIVED;
  }

  if (active.every((s) => s === ITEM_STATUSES.ORDERED || s === ITEM_STATUSES.ARRIVED)) {
    return ORDER_STATUSES.PURCHASED;
  }

  return ORDER_STATUSES.OPEN;
}
