import { FEE_TYPES, type FeeType } from "../constants/index.js";
import {
  ceilDivBigInt,
  multiplyAndRoundUp,
  parseDecimalToScaled4,
  toNumber,
  type DecimalInput,
} from "../utils/money.js";

export interface ItemPricingInput {
  priceForeign: DecimalInput;
  rateIdr: DecimalInput;
  roundingIdr?: number;
  feeType: FeeType;
  feeValue: DecimalInput;
  qty: number;
  feeOverrideIdr?: number | null;
  status?: string;
}

export interface ItemPricingResult {
  unitPriceIdr: number;
  feeIdr: number;
  lineTotal: number;
}

/**
 * Harga per unit (IDR) = pembulatan ke atas dari (harga asli × rateIdr) ke kelipatan roundingIdr (default Rp 100).
 */
export function calculateUnitPriceIdr(
  priceForeign: DecimalInput,
  rateIdr: DecimalInput,
  roundingIdr: number = 100
): number {
  return multiplyAndRoundUp(priceForeign, rateIdr, roundingIdr);
}

/**
 * Fee per unit: nominal tetap (FIXED) atau persentase dari harga per unit (PERCENT).
 */
export function calculateUnitFeeIdr(
  unitPriceIdr: number,
  feeType: FeeType,
  feeValue: DecimalInput
): number {
  if (feeType === FEE_TYPES.FIXED) {
    return Math.max(0, Math.round(toNumber(feeValue)));
  }

  // PERCENT: ceil((unitPriceIdr * feePercent) / 100)
  const percentScaled4 = parseDecimalToScaled4(feeValue);
  if (percentScaled4 <= 0n || unitPriceIdr <= 0) {
    return 0;
  }
  const numerator = BigInt(unitPriceIdr) * percentScaled4;
  return Number(ceilDivBigInt(numerator, 1_000_000n)); // 100 * 10^4
}

/**
 * Total baris item = (unitPriceIdr + feeIdr) × qty. Item CANCELLED bernilai 0.
 */
export function calculateLineTotal(params: {
  unitPriceIdr: number;
  feeIdr: number;
  qty: number;
  status?: string;
}): number {
  if (params.status === "CANCELLED" || params.qty <= 0) {
    return 0;
  }
  return (params.unitPriceIdr + params.feeIdr) * params.qty;
}

/**
 * Hitung lengkap harga item (unitPriceIdr, feeIdr, lineTotal).
 */
export function calculateItemPricing(input: ItemPricingInput): ItemPricingResult {
  const unitPriceIdr = calculateUnitPriceIdr(
    input.priceForeign,
    input.rateIdr,
    input.roundingIdr ?? 100
  );
  const feeIdr =
    input.feeOverrideIdr !== undefined && input.feeOverrideIdr !== null
      ? Math.max(0, Math.round(input.feeOverrideIdr))
      : calculateUnitFeeIdr(unitPriceIdr, input.feeType, input.feeValue);

  const lineTotal = calculateLineTotal({
    unitPriceIdr,
    feeIdr,
    qty: input.qty,
    status: input.status,
  });

  return { unitPriceIdr, feeIdr, lineTotal };
}
