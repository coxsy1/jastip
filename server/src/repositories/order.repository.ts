import { db } from "../db/client.js";
import type { Prisma } from "@prisma/client";
import type { ItemStatus, OrderFeeType, OrderStatus, PaymentStatus } from "../constants/index.js";
import { batchRepository, type DecimalValue } from "./batch.repository.js";
import { calculateOrderTotals } from "../domain/orderTotals.js";
import { deriveOrderStatusFromItems } from "../domain/stateMachine.js";
import { formatInvoiceCode } from "../domain/invoice.js";

export interface OrderItemEntity {
  id: string;
  orderId: string;
  name: string;
  url: string | null;
  qty: number;
  priceForeign: DecimalValue;
  rateSnapshot: DecimalValue;
  unitPriceIdr: number;
  feeIdr: number;
  weightG: number | null;
  status: ItemStatus;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderFeeEntity {
  id: string;
  orderId: string;
  type: OrderFeeType;
  amountIdr: number;
  isBilled: boolean;
  isManual: boolean;
  note: string | null;
  createdAt: Date;
}

export interface OrderEntity {
  id: string;
  invoiceCode: string;
  batchId: string;
  customerId: string;
  createdById: string | null;
  shipName: string;
  shipPhone: string;
  shipAddress: string | null;
  status: OrderStatus;
  discount: number;
  itemsTotal: number;
  feesTotal: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: PaymentStatus;
  courier: string | null;
  trackingNumber: string | null;
  localShippingCost: number;
  invoiceIssuedAt: Date | null;
  cancelReason: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  items?: OrderItemEntity[];
  fees?: OrderFeeEntity[];
  customer?: { id: string; name: string; phoneWa: string; mustPayFull: boolean };
  batch?: { id: string; code: string; name: string; status: string; currencyCode: string };
}

export interface OrderQueryFilter {
  batchId?: string;
  customerId?: string;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export interface CreateOrderItemData {
  name: string;
  url?: string | null;
  qty: number;
  priceForeign: number;
  rateSnapshot: number;
  unitPriceIdr: number;
  feeIdr: number;
  weightG?: number | null;
  note?: string | null;
}

export interface CreateOrderRepoData {
  batchId: string;
  batchCode: string;
  customerId: string;
  createdById: string;
  shipName: string;
  shipPhone: string;
  shipAddress: string | null;
  discount: number;
  items: CreateOrderItemData[];
}

const orderInclude = {
  items: { orderBy: { createdAt: "asc" as const } },
  fees: { orderBy: { createdAt: "asc" as const } },
  customer: { select: { id: true, name: true, phoneWa: true, mustPayFull: true } },
  batch: { select: { id: true, code: true, name: true, status: true, currencyCode: true } },
};

export class OrderRepository {
  async findById(id: string, includeDeleted = false): Promise<OrderEntity | null> {
    const order = await db.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!order) return null;
    if (!includeDeleted && order.deletedAt !== null) return null;
    return order as unknown as OrderEntity;
  }

  async findItemById(itemId: string): Promise<(OrderItemEntity & { order: OrderEntity }) | null> {
    const item = await db.orderItem.findUnique({
      where: { id: itemId },
      include: { order: { include: orderInclude } },
    });
    if (!item || item.order.deletedAt !== null) return null;
    return item as unknown as OrderItemEntity & { order: OrderEntity };
  }

  async findMany(filter: OrderQueryFilter): Promise<{ orders: OrderEntity[]; total: number }> {
    const page = filter.page && filter.page > 0 ? filter.page : 1;
    const limit = filter.limit && filter.limit > 0 ? Math.min(filter.limit, 100) : 20;
    const skip = (page - 1) * limit;

    const where: any = { deletedAt: null };
    if (filter.batchId) where.batchId = filter.batchId;
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.status) where.status = filter.status;
    if (filter.paymentStatus) where.paymentStatus = filter.paymentStatus;
    if (filter.q) {
      const q = filter.q.trim();
      where.OR = [
        { invoiceCode: { contains: q, mode: "insensitive" } },
        { shipName: { contains: q, mode: "insensitive" } },
        { shipPhone: { contains: q } },
      ];
    }

    const [orders, total] = await Promise.all([
      db.order.findMany({
        where,
        skip,
        take: limit,
        include: orderInclude,
        orderBy: { createdAt: "desc" },
      }),
      db.order.count({ where }),
    ]);

    return { orders: orders as unknown as OrderEntity[], total };
  }

  async findByCustomerId(customerId: string): Promise<OrderEntity[]> {
    const orders = await db.order.findMany({
      where: { customerId, deletedAt: null },
      include: orderInclude,
      orderBy: { createdAt: "desc" },
    });
    return orders as unknown as OrderEntity[];
  }

  /**
   * Membuat order + increment invoiceSeq secara atomik + insert items dalam satu transaksi DB.
   */
  async createWithItems(data: CreateOrderRepoData): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      const seq = await batchRepository.incrementInvoiceSeq(data.batchId, tx);
      const invoiceCode = formatInvoiceCode(data.batchCode, seq);

      const totals = calculateOrderTotals({
        items: data.items,
        fees: [],
        discount: data.discount,
        paidAmount: 0,
      });

      const created = await tx.order.create({
        data: {
          invoiceCode,
          batchId: data.batchId,
          customerId: data.customerId,
          createdById: data.createdById,
          shipName: data.shipName,
          shipPhone: data.shipPhone,
          shipAddress: data.shipAddress,
          status: "OPEN",
          discount: totals.discount,
          itemsTotal: totals.itemsTotal,
          feesTotal: totals.feesTotal,
          totalAmount: totals.totalAmount,
          paidAmount: 0,
          paymentStatus: totals.paymentStatus,
          items: {
            create: data.items.map((item) => ({
              name: item.name,
              url: item.url ?? null,
              qty: item.qty,
              priceForeign: item.priceForeign,
              rateSnapshot: item.rateSnapshot,
              unitPriceIdr: item.unitPriceIdr,
              feeIdr: item.feeIdr,
              weightG: item.weightG ?? null,
              status: "PENDING",
              note: item.note ?? null,
            })),
          },
        },
        include: orderInclude,
      });

      return created as unknown as OrderEntity;
    });
  }

  async updateOrderAndRecalc(
    orderId: string,
    data: { shipName?: string; shipPhone?: string; shipAddress?: string | null; discount?: number }
  ): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      const existing = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, fees: true },
      });
      if (!existing) throw new Error("Order not found");

      const totals = calculateOrderTotals({
        items: existing.items,
        fees: existing.fees,
        discount: data.discount ?? existing.discount,
        paidAmount: existing.paidAmount,
      });

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          ...(data.shipName !== undefined && { shipName: data.shipName }),
          ...(data.shipPhone !== undefined && { shipPhone: data.shipPhone }),
          ...(data.shipAddress !== undefined && { shipAddress: data.shipAddress }),
          discount: totals.discount,
          itemsTotal: totals.itemsTotal,
          feesTotal: totals.feesTotal,
          totalAmount: totals.totalAmount,
          paymentStatus: totals.paymentStatus,
        },
        include: orderInclude,
      });

      return updated as unknown as OrderEntity;
    });
  }

  async cancelOrderAndRecalc(orderId: string, reason: string): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.orderItem.updateMany({
        where: { orderId, status: { not: "CANCELLED" } },
        data: { status: "CANCELLED" },
      });

      const existing = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, fees: true },
      });
      if (!existing) throw new Error("Order not found");

      const totals = calculateOrderTotals({
        items: existing.items,
        fees: existing.fees,
        discount: existing.discount,
        paidAmount: existing.paidAmount,
      });

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: "CANCELLED",
          cancelReason: reason,
          itemsTotal: totals.itemsTotal,
          feesTotal: totals.feesTotal,
          totalAmount: totals.totalAmount,
          paymentStatus: totals.paymentStatus,
        },
        include: orderInclude,
      });

      return updated as unknown as OrderEntity;
    });
  }

  async addItemAndRecalc(orderId: string, item: CreateOrderItemData): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.orderItem.create({
        data: {
          orderId,
          name: item.name,
          url: item.url ?? null,
          qty: item.qty,
          priceForeign: item.priceForeign,
          rateSnapshot: item.rateSnapshot,
          unitPriceIdr: item.unitPriceIdr,
          feeIdr: item.feeIdr,
          weightG: item.weightG ?? null,
          status: "PENDING",
          note: item.note ?? null,
        },
      });

      return this.recalcOrderInTx(tx, orderId);
    });
  }

  async updateItemAndRecalc(
    itemId: string,
    orderId: string,
    data: Partial<CreateOrderItemData>
  ): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.orderItem.update({
        where: { id: itemId },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.url !== undefined && { url: data.url }),
          ...(data.qty !== undefined && { qty: data.qty }),
          ...(data.priceForeign !== undefined && { priceForeign: data.priceForeign }),
          ...(data.unitPriceIdr !== undefined && { unitPriceIdr: data.unitPriceIdr }),
          ...(data.feeIdr !== undefined && { feeIdr: data.feeIdr }),
          ...(data.weightG !== undefined && { weightG: data.weightG }),
          ...(data.note !== undefined && { note: data.note }),
        },
      });

      return this.recalcOrderInTx(tx, orderId);
    });
  }

  async deleteItemAndRecalc(itemId: string, orderId: string): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.orderItem.delete({ where: { id: itemId } });
      return this.recalcOrderInTx(tx, orderId);
    });
  }

  async updateItemStatusAndRecalc(
    itemId: string,
    orderId: string,
    status: ItemStatus
  ): Promise<OrderEntity> {
    return db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.orderItem.update({
        where: { id: itemId },
        data: { status },
      });

      return this.recalcOrderInTx(tx, orderId);
    });
  }

  private async recalcOrderInTx(tx: Prisma.TransactionClient, orderId: string): Promise<OrderEntity> {
    const existing = await tx.order.findUnique({
      where: { id: orderId },
      include: { items: true, fees: true },
    });
    if (!existing) throw new Error("Order not found");

    const totals = calculateOrderTotals({
      items: existing.items,
      fees: existing.fees,
      discount: existing.discount,
      paidAmount: existing.paidAmount,
    });

    const nextOrderStatus = deriveOrderStatusFromItems(
      existing.status as OrderStatus,
      existing.items.map((i) => i.status as ItemStatus)
    );

    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        status: nextOrderStatus,
        itemsTotal: totals.itemsTotal,
        feesTotal: totals.feesTotal,
        totalAmount: totals.totalAmount,
        paymentStatus: totals.paymentStatus,
      },
      include: orderInclude,
    });

    return updated as unknown as OrderEntity;
  }
}

export const orderRepository = new OrderRepository();
