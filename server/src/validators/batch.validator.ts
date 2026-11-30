import { z } from "zod";
import { FEE_TYPES, ALLOCATE_BY, BATCH_STATUSES } from "../constants/index.js";

export const createBatchSchema = z
  .object({
    storeId: z.string().uuid("storeId harus UUID"),
    code: z
      .string()
      .min(1, "Kode batch wajib diisi")
      .max(30)
      .transform((v) => v.toUpperCase().trim()),
    name: z.string().min(1, "Nama batch wajib diisi").max(100),
    currencyCode: z
      .string()
      .min(3)
      .max(3)
      .transform((v) => v.toUpperCase().trim()),
    visaRate: z.coerce
      .number()
      .positive("Kurs Visa harus > 0"),
    visaRateDate: z.coerce.date().optional(),
    rateIdr: z.coerce
      .number()
      .positive("Kurs IDR harus > 0")
      .optional(),
    feeType: z.enum([FEE_TYPES.FIXED, FEE_TYPES.PERCENT]),
    feeValue: z.coerce.number().min(0, "Fee tidak boleh negatif"),
    roundingIdr: z.coerce.number().int().min(1).default(100),
    minPaidPercent: z.coerce.number().int().min(0).max(100).default(50),
    allocateBy: z
      .enum([ALLOCATE_BY.WEIGHT, ALLOCATE_BY.VALUE, ALLOCATE_BY.EQUAL])
      .default(ALLOCATE_BY.WEIGHT),
    cutoffAt: z.coerce.date().optional(),
    storeEndsAt: z.coerce.date().optional(),
  })
  .refine(
    (d) => {
      if (d.cutoffAt && d.storeEndsAt) {
        return d.cutoffAt < d.storeEndsAt;
      }
      return true;
    },
    { message: "cutoffAt harus sebelum storeEndsAt", path: ["cutoffAt"] }
  );

export type CreateBatchInput = z.infer<typeof createBatchSchema>;

export const updateBatchSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    currencyCode: z
      .string()
      .min(3)
      .max(3)
      .transform((v) => v.toUpperCase().trim())
      .optional(),
    feeType: z.enum([FEE_TYPES.FIXED, FEE_TYPES.PERCENT]).optional(),
    feeValue: z.coerce.number().min(0).optional(),
    roundingIdr: z.coerce.number().int().min(1).optional(),
    minPaidPercent: z.coerce.number().int().min(0).max(100).optional(),
    allocateBy: z
      .enum([ALLOCATE_BY.WEIGHT, ALLOCATE_BY.VALUE, ALLOCATE_BY.EQUAL])
      .optional(),
    cutoffAt: z.coerce.date().optional(),
    storeEndsAt: z.coerce.date().optional(),
  })
  .refine(
    (d) => {
      if (d.cutoffAt && d.storeEndsAt) {
        return d.cutoffAt < d.storeEndsAt;
      }
      return true;
    },
    { message: "cutoffAt harus sebelum storeEndsAt", path: ["cutoffAt"] }
  );

export type UpdateBatchInput = z.infer<typeof updateBatchSchema>;

export const updateBatchStatusSchema = z.object({
  status: z.enum([
    BATCH_STATUSES.OPEN,
    BATCH_STATUSES.CLOSED,
    BATCH_STATUSES.ORDERED,
    BATCH_STATUSES.ARRIVED,
    BATCH_STATUSES.DONE,
    BATCH_STATUSES.CANCELLED,
  ]),
  reason: z.string().optional(),
});

export type UpdateBatchStatusInput = z.infer<typeof updateBatchStatusSchema>;

export const updateBatchRateSchema = z.object({
  rateIdr: z.coerce.number().positive("Kurs IDR harus > 0"),
});

export type UpdateBatchRateInput = z.infer<typeof updateBatchRateSchema>;
