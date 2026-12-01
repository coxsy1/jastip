import { db } from "../db/client.js";
import type { BatchStatus, FeeType, AllocateByType } from "../constants/index.js";
import type { Prisma } from "@prisma/client";

export type DecimalValue = Prisma.Decimal | number;

export interface BatchEntity {
  id: string;
  storeId: string;
  code: string;
  name: string;
  currencyCode: string;
  visaRate: DecimalValue;
  visaRateDate: Date | null;
  rateIdr: DecimalValue;
  feeType: FeeType;
  feeValue: DecimalValue;
  roundingIdr: number;
  minPaidPercent: number;
  allocateBy: AllocateByType;
  cutoffAt: Date | null;
  storeEndsAt: Date | null;
  status: BatchStatus;
  storeOrderNo: string | null;
  actualCostForeign: DecimalValue | null;
  actualRateIdr: DecimalValue | null;
  invoiceSeq: number;
  createdAt: Date;
  updatedAt: Date;
  store?: { id: string; code: string; name: string; currencyCode: string };
  costs?: BatchCostEntity[];
}

export interface BatchCostEntity {
  id: string;
  batchId: string;
  type: string;
  amountIdr: number;
  note: string | null;
  createdAt: Date;
}

export interface BatchQueryFilter {
  storeId?: string;
  status?: BatchStatus;
  page?: number;
  limit?: number;
}

const batchInclude = {
  store: { select: { id: true, code: true, name: true, currencyCode: true } },
  costs: true,
};

export class BatchRepository {
  async findById(id: string): Promise<BatchEntity | null> {
    return db.batch.findUnique({
      where: { id },
      include: batchInclude,
    }) as Promise<BatchEntity | null>;
  }

  async findByCode(code: string): Promise<BatchEntity | null> {
    return db.batch.findUnique({ where: { code } }) as Promise<BatchEntity | null>;
  }

  async findMany(filter: BatchQueryFilter): Promise<{ batches: BatchEntity[]; total: number }> {
    const page = filter.page && filter.page > 0 ? filter.page : 1;
    const limit = filter.limit && filter.limit > 0 ? Math.min(filter.limit, 100) : 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (filter.storeId) where.storeId = filter.storeId;
    if (filter.status) where.status = filter.status;

    const [batches, total] = await Promise.all([
      db.batch.findMany({
        where,
        skip,
        take: limit,
        include: batchInclude,
        orderBy: { createdAt: "desc" },
      }),
      db.batch.count({ where }),
    ]);

    return { batches: batches as BatchEntity[], total };
  }

  async create(data: {
    storeId: string;
    code: string;
    name: string;
    currencyCode: string;
    visaRate: number;
    visaRateDate?: Date | null;
    rateIdr: number;
    feeType: string;
    feeValue: number;
    roundingIdr?: number;
    minPaidPercent?: number;
    allocateBy?: string;
    cutoffAt?: Date | null;
    storeEndsAt?: Date | null;
  }): Promise<BatchEntity> {
    return db.batch.create({
      data: {
        storeId: data.storeId,
        code: data.code,
        name: data.name,
        currencyCode: data.currencyCode,
        visaRate: data.visaRate,
        visaRateDate: data.visaRateDate ?? null,
        rateIdr: data.rateIdr,
        feeType: data.feeType as any,
        feeValue: data.feeValue,
        roundingIdr: data.roundingIdr ?? 100,
        minPaidPercent: data.minPaidPercent ?? 50,
        allocateBy: (data.allocateBy ?? "WEIGHT") as any,
        cutoffAt: data.cutoffAt ?? null,
        storeEndsAt: data.storeEndsAt ?? null,
        status: "OPEN" as any,
        invoiceSeq: 0,
      },
      include: batchInclude,
    }) as Promise<BatchEntity>;
  }

  async update(
    id: string,
    data: Record<string, unknown>
  ): Promise<BatchEntity> {
    return db.batch.update({
      where: { id },
      data: data as any,
      include: batchInclude,
    }) as Promise<BatchEntity>;
  }

  async updateStatus(id: string, status: string): Promise<BatchEntity> {
    return db.batch.update({
      where: { id },
      data: { status: status as any },
      include: batchInclude,
    }) as Promise<BatchEntity>;
  }

  async updateRate(id: string, rateIdr: number): Promise<BatchEntity> {
    return db.batch.update({
      where: { id },
      data: { rateIdr },
      include: batchInclude,
    }) as Promise<BatchEntity>;
  }

  /**
   * Increment invoiceSeq secara atomik dalam transaksi (TODO Tahap 5).
   */
  async incrementInvoiceSeq(batchId: string, tx?: Prisma.TransactionClient): Promise<number> {
    const client = tx ?? db;
    const rows = await client.$queryRawUnsafe<Array<{ invoice_seq: number }>>(
      `UPDATE "batches" SET "invoice_seq" = "invoice_seq" + 1 WHERE "id" = $1 RETURNING "invoice_seq"`,
      batchId
    );
    if (!rows || rows.length === 0) {
      throw new Error(`Batch ${batchId} tidak ditemukan saat increment invoiceSeq`);
    }
    return rows[0].invoice_seq;
  }
}

export const batchRepository = new BatchRepository();
