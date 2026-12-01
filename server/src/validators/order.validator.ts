import { z } from "zod";
import { ITEM_STATUSES } from "../constants/index.js";

export const orderItemInputSchema = z.object({
  name: z.string().min(1, "Nama barang wajib diisi").max(200),
  url: z.string().url("URL barang tidak valid").optional().or(z.literal("")),
  qty: z.coerce.number().int().min(1, "Qty minimal 1"),
  priceForeign: z.coerce.number().positive("Harga asing harus > 0"),
  feeIdr: z.coerce.number().int().min(0, "Fee tidak boleh negatif").optional(),
  weightG: z.coerce.number().int().min(0, "Berat tidak boleh negatif").optional(),
  note: z.string().max(500).optional(),
});

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;

export const createOrderSchema = z.object({
  batchId: z.string().uuid("batchId harus UUID"),
  customerId: z.string().uuid("customerId harus UUID"),
  shipName: z.string().min(1).max(120).optional(),
  shipPhone: z.string().min(6).max(30).optional(),
  shipAddress: z.string().max(500).optional(),
  discount: z.coerce.number().int().min(0, "Diskon tidak boleh negatif").default(0),
  overrideCutoffReason: z.string().max(300).optional(),
  items: z.array(orderItemInputSchema).default([]),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const updateOrderSchema = z.object({
  shipName: z.string().min(1).max(120).optional(),
  shipPhone: z.string().min(6).max(30).optional(),
  shipAddress: z.string().max(500).nullable().optional(),
  discount: z.coerce.number().int().min(0).optional(),
});

export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;

export const cancelOrderSchema = z.object({
  reason: z.string().min(1, "Alasan pembatalan wajib diisi").max(300),
});

export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;

export const addOrderItemSchema = orderItemInputSchema.extend({
  overrideReason: z.string().max(300).optional(),
});

export type AddOrderItemInput = z.infer<typeof addOrderItemSchema>;

export const updateOrderItemSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  url: z.string().url("URL barang tidak valid").nullable().optional().or(z.literal("")),
  qty: z.coerce.number().int().min(1).optional(),
  priceForeign: z.coerce.number().positive().optional(),
  feeIdr: z.coerce.number().int().min(0).optional(),
  weightG: z.coerce.number().int().min(0).nullable().optional(),
  note: z.string().max(500).nullable().optional(),
  overrideReason: z.string().max(300).optional(),
});

export type UpdateOrderItemInput = z.infer<typeof updateOrderItemSchema>;

export const deleteOrderItemSchema = z
  .object({
    overrideReason: z.string().max(300).optional(),
  })
  .optional();

export type DeleteOrderItemInput = z.infer<typeof deleteOrderItemSchema>;

export const updateOrderItemStatusSchema = z.object({
  status: z.enum([
    ITEM_STATUSES.PENDING,
    ITEM_STATUSES.ORDERED,
    ITEM_STATUSES.ARRIVED,
    ITEM_STATUSES.CANCELLED,
  ]),
});

export type UpdateOrderItemStatusInput = z.infer<typeof updateOrderItemStatusSchema>;
