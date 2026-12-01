import {
  orderRepository,
  type CreateOrderItemData,
  type OrderEntity,
  type OrderQueryFilter,
} from "../repositories/order.repository.js";
import { batchRepository, type BatchEntity } from "../repositories/batch.repository.js";
import { customerRepository } from "../repositories/customer.repository.js";
import { AppError } from "../utils/error.js";
import {
  BATCH_STATUSES,
  ERROR_CODES,
  ORDER_STATUSES,
  USER_ROLES,
  type ItemStatus,
  type UserRole,
} from "../constants/index.js";
import { calculateItemPricing, calculateLineTotal } from "../domain/pricing.js";
import { validateItemTransition } from "../domain/stateMachine.js";
import { toNumber } from "../utils/money.js";
import { writeAuditLog } from "../utils/audit.js";
import type {
  AddOrderItemInput,
  CreateOrderInput,
  OrderItemInput,
  UpdateOrderInput,
  UpdateOrderItemInput,
} from "../validators/order.validator.js";

function formatIdr(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

export class OrderService {
  async listOrders(filter: OrderQueryFilter): Promise<{ orders: OrderEntity[]; total: number }> {
    return orderRepository.findMany(filter);
  }

  async getOrderById(id: string): Promise<OrderEntity> {
    const order = await orderRepository.findById(id);
    if (!order) {
      throw AppError.notFound("Order tidak ditemukan", ERROR_CODES.NOT_FOUND);
    }
    return order;
  }

  async createOrder(
    input: CreateOrderInput,
    actorId: string,
    actorRole?: UserRole
  ): Promise<OrderEntity> {
    const [batch, customer] = await Promise.all([
      batchRepository.findById(input.batchId),
      customerRepository.findById(input.customerId),
    ]);

    if (!batch) {
      throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);
    }
    if (!customer) {
      throw AppError.notFound("Customer tidak ditemukan", ERROR_CODES.NOT_FOUND);
    }

    this.ensureBatchAcceptsNewOrder(batch, actorRole, input.overrideCutoffReason);

    const rateSnapshot = toNumber(batch.rateIdr);
    const itemsData = input.items.map((item) => this.buildNewItemData(item, batch, rateSnapshot));

    const addressParts = [
      customer.address,
      customer.city,
      customer.province,
      customer.postalCode,
    ].filter((p): p is string => Boolean(p && p.trim()));

    const order = await orderRepository.createWithItems({
      batchId: batch.id,
      batchCode: batch.code,
      customerId: customer.id,
      createdById: actorId,
      shipName: input.shipName?.trim() || customer.recipientName || customer.name,
      shipPhone: input.shipPhone?.trim() || customer.phoneWa,
      shipAddress:
        input.shipAddress !== undefined
          ? input.shipAddress.trim() || null
          : addressParts.length > 0
            ? addressParts.join(", ")
            : null,
      discount: input.discount ?? 0,
      items: itemsData,
    });

    await writeAuditLog({
      actorId,
      entity: "orders",
      entityId: order.id,
      action: input.overrideCutoffReason ? "CREATE_ORDER_OVERRIDE_CUTOFF" : "CREATE_ORDER",
      after: {
        invoiceCode: order.invoiceCode,
        batchId: batch.id,
        customerId: customer.id,
        totalAmount: order.totalAmount,
        overrideCutoffReason: input.overrideCutoffReason,
      },
    });

    return order;
  }

  async updateOrder(id: string, input: UpdateOrderInput, actorId: string): Promise<OrderEntity> {
    const order = await this.getOrderById(id);

    if (order.invoiceIssuedAt) {
      throw AppError.conflict(
        "Rekap/invoice sudah diterbitkan dan terkunci",
        ERROR_CODES.RECAP_LOCKED
      );
    }

    if (order.status === ORDER_STATUSES.CANCELLED || order.status === ORDER_STATUSES.DONE) {
      throw AppError.conflict(
        "Order yang sudah selesai/dibatalkan tidak dapat diubah",
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }

    const updated = await orderRepository.updateOrderAndRecalc(id, {
      shipName: input.shipName?.trim(),
      shipPhone: input.shipPhone?.trim(),
      shipAddress: input.shipAddress === undefined ? undefined : input.shipAddress?.trim() || null,
      discount: input.discount,
    });

    await writeAuditLog({
      actorId,
      entity: "orders",
      entityId: id,
      action: "UPDATE_ORDER",
      before: { discount: order.discount, totalAmount: order.totalAmount },
      after: { discount: updated.discount, totalAmount: updated.totalAmount },
    });

    return updated;
  }

  async cancelOrder(id: string, reason: string, actorId: string): Promise<OrderEntity> {
    const order = await this.getOrderById(id);

    if (order.status === ORDER_STATUSES.CANCELLED) {
      throw AppError.conflict("Order sudah dibatalkan", ERROR_CODES.INVALID_STATE_TRANSITION);
    }
    if (order.status === ORDER_STATUSES.SHIPPED || order.status === ORDER_STATUSES.DONE) {
      throw AppError.conflict(
        "Order yang sudah dikirim/selesai tidak dapat dibatalkan",
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }

    const updated = await orderRepository.cancelOrderAndRecalc(id, reason.trim());

    await writeAuditLog({
      actorId,
      entity: "orders",
      entityId: id,
      action: "CANCEL_ORDER",
      before: { status: order.status, totalAmount: order.totalAmount },
      after: { status: updated.status, cancelReason: reason.trim(), paymentStatus: updated.paymentStatus },
    });

    return updated;
  }

  async addItem(
    orderId: string,
    input: AddOrderItemInput,
    actorId: string,
    actorRole?: UserRole
  ): Promise<OrderEntity> {
    const order = await this.getOrderById(orderId);
    this.ensureOrderMutable(order);

    const batch = await batchRepository.findById(order.batchId);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const isOverride = this.ensureBatchItemEditable(batch, actorRole, input.overrideReason);
    const rateSnapshot = toNumber(batch.rateIdr);
    const itemData = this.buildNewItemData(input, batch, rateSnapshot);

    const updated = await orderRepository.addItemAndRecalc(orderId, itemData);

    await writeAuditLog({
      actorId,
      entity: "orders",
      entityId: orderId,
      action: isOverride ? "ADD_ORDER_ITEM_OVERRIDE" : "ADD_ORDER_ITEM",
      after: {
        itemName: itemData.name,
        rateSnapshot,
        totalAmount: updated.totalAmount,
        overrideReason: input.overrideReason,
      },
    });

    return updated;
  }

  async updateItem(
    itemId: string,
    input: UpdateOrderItemInput,
    actorId: string,
    actorRole?: UserRole
  ): Promise<OrderEntity> {
    const existing = await orderRepository.findItemById(itemId);
    if (!existing) {
      throw AppError.notFound("Item order tidak ditemukan", ERROR_CODES.NOT_FOUND);
    }
    this.ensureOrderMutable(existing.order);

    const batch = await batchRepository.findById(existing.order.batchId);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const isOverride = this.ensureBatchItemEditable(batch, actorRole, input.overrideReason);

    // Pertahankan rateSnapshot lama milik item (Kriteria 2: ubah kurs batch tidak ubah item lama)
    const nextPriceForeign = input.priceForeign ?? toNumber(existing.priceForeign);
    const itemRateSnapshot = toNumber(existing.rateSnapshot);
    const pricing = calculateItemPricing({
      priceForeign: nextPriceForeign,
      rateIdr: itemRateSnapshot,
      roundingIdr: batch.roundingIdr,
      feeType: batch.feeType,
      feeValue: batch.feeValue,
      qty: input.qty ?? existing.qty,
      feeOverrideIdr: input.feeIdr ?? existing.feeIdr,
    });

    const updated = await orderRepository.updateItemAndRecalc(itemId, existing.orderId, {
      name: input.name?.trim(),
      url: input.url === undefined ? undefined : input.url || null,
      qty: input.qty,
      priceForeign: input.priceForeign,
      unitPriceIdr: pricing.unitPriceIdr,
      feeIdr: input.feeIdr ?? existing.feeIdr,
      weightG: input.weightG,
      note: input.note === undefined ? undefined : input.note?.trim() || null,
    });

    await writeAuditLog({
      actorId,
      entity: "order_items",
      entityId: itemId,
      action: isOverride ? "UPDATE_ORDER_ITEM_OVERRIDE" : "UPDATE_ORDER_ITEM",
      before: { qty: existing.qty, priceForeign: existing.priceForeign, unitPriceIdr: existing.unitPriceIdr },
      after: {
        qty: input.qty ?? existing.qty,
        priceForeign: nextPriceForeign,
        unitPriceIdr: pricing.unitPriceIdr,
        overrideReason: input.overrideReason,
      },
    });

    return updated;
  }

  async deleteItem(
    itemId: string,
    overrideReason: string | undefined,
    actorId: string,
    actorRole?: UserRole
  ): Promise<OrderEntity> {
    const existing = await orderRepository.findItemById(itemId);
    if (!existing) {
      throw AppError.notFound("Item order tidak ditemukan", ERROR_CODES.NOT_FOUND);
    }
    this.ensureOrderMutable(existing.order);

    const batch = await batchRepository.findById(existing.order.batchId);
    if (!batch) throw AppError.notFound("Batch tidak ditemukan", ERROR_CODES.NOT_FOUND);

    const isOverride = this.ensureBatchItemEditable(batch, actorRole, overrideReason);
    const updated = await orderRepository.deleteItemAndRecalc(itemId, existing.orderId);

    await writeAuditLog({
      actorId,
      entity: "order_items",
      entityId: itemId,
      action: isOverride ? "DELETE_ORDER_ITEM_OVERRIDE" : "DELETE_ORDER_ITEM",
      before: { name: existing.name, qty: existing.qty, orderId: existing.orderId },
      after: { totalAmount: updated.totalAmount, overrideReason },
    });

    return updated;
  }

  async updateItemStatus(
    itemId: string,
    nextStatus: ItemStatus,
    actorId: string
  ): Promise<OrderEntity> {
    const existing = await orderRepository.findItemById(itemId);
    if (!existing) {
      throw AppError.notFound("Item order tidak ditemukan", ERROR_CODES.NOT_FOUND);
    }

    validateItemTransition(existing.status, nextStatus);
    const updated = await orderRepository.updateItemStatusAndRecalc(
      itemId,
      existing.orderId,
      nextStatus
    );

    await writeAuditLog({
      actorId,
      entity: "order_items",
      entityId: itemId,
      action: "CHANGE_ITEM_STATUS",
      before: { status: existing.status, orderStatus: existing.order.status },
      after: { status: nextStatus, orderStatus: updated.status, totalAmount: updated.totalAmount },
    });

    return updated;
  }

  /**
   * Menghasilkan teks ringkasan WhatsApp untuk customer (TODO Tahap 5).
   */
  async getSummaryText(id: string): Promise<{ invoiceCode: string; summaryText: string }> {
    const order = await this.getOrderById(id);
    const items = order.items ?? [];

    const itemLines = items.map((item, idx) => {
      const lineTotal = calculateLineTotal({
        unitPriceIdr: item.unitPriceIdr,
        feeIdr: item.feeIdr,
        qty: item.qty,
        status: item.status,
      });
      const statusTag = item.status === "CANCELLED" ? " [BATAL]" : "";
      return `${idx + 1}. ${item.name} x${item.qty}${statusTag} — ${formatIdr(lineTotal)}`;
    });

    const remaining = order.totalAmount - order.paidAmount;
    const lines = [
      `*RINGKASAN ORDER ${order.invoiceCode}*`,
      `Customer: ${order.shipName} (${order.shipPhone})`,
      order.batch ? `Batch: ${order.batch.name} (${order.batch.code})` : "",
      `Status: ${order.status} | Pembayaran: ${order.paymentStatus}`,
      "",
      "*Daftar Barang:*",
      ...(itemLines.length > 0 ? itemLines : ["- (Belum ada item)"]),
      "",
      `Subtotal Barang: ${formatIdr(order.itemsTotal)}`,
      order.feesTotal > 0 ? `Biaya Lain: ${formatIdr(order.feesTotal)}` : "",
      order.discount > 0 ? `Diskon: -${formatIdr(order.discount)}` : "",
      `*Total Tagihan: ${formatIdr(order.totalAmount)}*`,
      `Sudah Dibayar: ${formatIdr(order.paidAmount)}`,
      remaining >= 0
        ? `Sisa Tagihan: ${formatIdr(remaining)}`
        : `Kelebihan Bayar: ${formatIdr(Math.abs(remaining))}`,
    ].filter(Boolean);

    return {
      invoiceCode: order.invoiceCode,
      summaryText: lines.join("\n"),
    };
  }

  private buildNewItemData(
    input: OrderItemInput,
    batch: BatchEntity,
    rateSnapshot: number
  ): CreateOrderItemData {
    const pricing = calculateItemPricing({
      priceForeign: input.priceForeign,
      rateIdr: rateSnapshot,
      roundingIdr: batch.roundingIdr,
      feeType: batch.feeType,
      feeValue: batch.feeValue,
      qty: input.qty,
      feeOverrideIdr: input.feeIdr,
    });

    return {
      name: input.name.trim(),
      url: input.url ? input.url.trim() : null,
      qty: input.qty,
      priceForeign: input.priceForeign,
      rateSnapshot,
      unitPriceIdr: pricing.unitPriceIdr,
      feeIdr: pricing.feeIdr,
      weightG: input.weightG ?? null,
      note: input.note?.trim() ?? null,
    };
  }

  private ensureBatchAcceptsNewOrder(
    batch: BatchEntity,
    actorRole?: UserRole,
    overrideCutoffReason?: string
  ): void {
    const isCutoffPassed = batch.cutoffAt !== null && new Date() > new Date(batch.cutoffAt);
    const isBatchOpen = batch.status === BATCH_STATUSES.OPEN;

    if (!isBatchOpen || isCutoffPassed) {
      if (actorRole === USER_ROLES.OWNER && overrideCutoffReason && overrideCutoffReason.trim()) {
        if (
          batch.status === BATCH_STATUSES.DONE ||
          batch.status === BATCH_STATUSES.CANCELLED
        ) {
          throw AppError.conflict(
            "Batch sudah selesai/dibatalkan dan tidak dapat menerima order baru",
            ERROR_CODES.BATCH_CLOSED
          );
        }
        return;
      }

      const msg = !isBatchOpen
        ? `Batch dalam status ${batch.status} dan tidak menerima order baru`
        : "Waktu cut-off batch sudah lewat";
      throw AppError.conflict(msg, ERROR_CODES.BATCH_CLOSED, {
        ownerOverrideSupported: true,
      });
    }
  }

  private ensureOrderMutable(order: OrderEntity): void {
    if (order.invoiceIssuedAt) {
      throw AppError.conflict("Rekap/invoice sudah diterbitkan dan terkunci", ERROR_CODES.RECAP_LOCKED);
    }
    if (
      order.status === ORDER_STATUSES.CANCELLED ||
      order.status === ORDER_STATUSES.SHIPPED ||
      order.status === ORDER_STATUSES.DONE
    ) {
      throw AppError.conflict(
        `Order dengan status ${order.status} tidak dapat diubah`,
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }
  }

  private ensureBatchItemEditable(
    batch: BatchEntity,
    actorRole?: UserRole,
    overrideReason?: string
  ): boolean {
    const beforeOrdered =
      batch.status === BATCH_STATUSES.OPEN || batch.status === BATCH_STATUSES.CLOSED;
    if (beforeOrdered) {
      return false;
    }

    if (actorRole !== USER_ROLES.OWNER) {
      throw AppError.forbidden(
        "Item tidak dapat diubah/dihapus setelah batch ORDERED kecuali oleh Owner",
        ERROR_CODES.FORBIDDEN
      );
    }

    if (!overrideReason || overrideReason.trim().length === 0) {
      throw AppError.badRequest(
        "Alasan wajib diisi untuk mengubah/menghapus item setelah batch ORDERED",
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    return true;
  }
}

export const orderService = new OrderService();
