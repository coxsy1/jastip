import { calculateLineTotal } from "./pricing.js";

export type PaymentStatusType = "UNPAID" | "PARTIAL" | "PAID" | "OVERPAID";

export interface OrderItemForTotal {
  unitPriceIdr: number;
  feeIdr: number;
  qty: number;
  status?: string;
}

export interface OrderFeeForTotal {
  amountIdr: number;
  isBilled?: boolean;
}

export interface OrderTotalsInput {
  items: OrderItemForTotal[];
  fees?: OrderFeeForTotal[];
  discount?: number;
  paidAmount?: number;
}

export interface OrderTotalsResult {
  itemsTotal: number;
  feesTotal: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: PaymentStatusType;
}

/**
 * Menurunkan status pembayaran dari totalAmount & paidAmount (PRD §4).
 */
export function derivePaymentStatus(totalAmount: number, paidAmount: number): PaymentStatusType {
  if (paidAmount <= 0) {
    return "UNPAID";
  }
  if (paidAmount < totalAmount) {
    return "PARTIAL";
  }
  if (paidAmount === totalAmount) {
    return "PAID";
  }
  return "OVERPAID";
}

/**
 * Menghitung total tagihan order: Σ item aktif + Σ biaya ditagihkan − diskon, serta sisa & status bayar.
 */
export function calculateOrderTotals(input: OrderTotalsInput): OrderTotalsResult {
  const itemsTotal = input.items.reduce(
    (sum, item) =>
      sum +
      calculateLineTotal({
        unitPriceIdr: item.unitPriceIdr,
        feeIdr: item.feeIdr,
        qty: item.qty,
        status: item.status,
      }),
    0
  );

  const feesTotal = (input.fees ?? []).reduce(
    (sum, fee) => (fee.isBilled === false ? sum : sum + fee.amountIdr),
    0
  );

  const discount = Math.max(0, Math.round(input.discount ?? 0));
  const totalAmount = Math.max(0, itemsTotal + feesTotal - discount);
  const paidAmount = Math.max(0, Math.round(input.paidAmount ?? 0));
  const remainingAmount = totalAmount - paidAmount;
  const paymentStatus = derivePaymentStatus(totalAmount, paidAmount);

  return {
    itemsTotal,
    feesTotal,
    discount,
    totalAmount,
    paidAmount,
    remainingAmount,
    paymentStatus,
  };
}
