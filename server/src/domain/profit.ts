import { parseDecimalToScaled4, type DecimalInput } from "../utils/money.js";

export interface BatchProfitInput {
  itemsSalesIdr: number;      // Σ (unitPriceIdr * qty) item aktif
  feeRevenueIdr: number;      // Σ (feeIdr * qty) item aktif
  billedFeesIdr: number;      // Σ order_fees ditagihkan (isBilled = true)
  discountTotalIdr?: number;  // Σ diskon order
  actualCostForeign: DecimalInput;
  actualRateIdr: DecimalInput;
  batchCostsIdr: number;      // Σ batch_costs aktual
}

export interface BatchProfitResult {
  totalRevenueIdr: number;    // total tagihan ke customer
  actualGoodsCostIdr: number; // actualCostForeign * actualRateIdr (dibulatkan ke Rupiah)
  batchCostsIdr: number;
  netProfitIdr: number;
  breakdown: {
    feeRevenueIdr: number;    // pendapatan fee jasa
    fxSpreadIdr: number;      // selisih kurs & pembulatan (itemsSalesIdr - actualGoodsCostIdr)
    feesBalanceIdr: number;   // selisih biaya ditagihkan - biaya batch aktual - diskon
  };
}

/**
 * Menghitung profit batch & rinciannya sesuai PRD §4:
 * Profit = Σ tagihan barang + fee + biaya ditagihkan − diskon − (total beli aktual × kurs aktual) − Σ biaya batch.
 */
export function calculateBatchProfit(input: BatchProfitInput): BatchProfitResult {
  const discount = Math.max(0, Math.round(input.discountTotalIdr ?? 0));
  const totalRevenueIdr =
    input.itemsSalesIdr + input.feeRevenueIdr + input.billedFeesIdr - discount;

  // Hitung modal aktual dalam Rupiah dengan skala presisi 10^8 -> bulat terdekat
  const costScaled4 = parseDecimalToScaled4(input.actualCostForeign);
  const rateScaled4 = parseDecimalToScaled4(input.actualRateIdr);
  const product = costScaled4 * rateScaled4;
  const halfScale8 = 50_000_000n;
  const actualGoodsCostIdr =
    product <= 0n ? 0 : Number((product + halfScale8) / 100_000_000n);

  const fxSpreadIdr = input.itemsSalesIdr - actualGoodsCostIdr;
  const feesBalanceIdr = input.billedFeesIdr - input.batchCostsIdr - discount;
  const netProfitIdr = totalRevenueIdr - actualGoodsCostIdr - input.batchCostsIdr;

  return {
    totalRevenueIdr,
    actualGoodsCostIdr,
    batchCostsIdr: input.batchCostsIdr,
    netProfitIdr,
    breakdown: {
      feeRevenueIdr: input.feeRevenueIdr,
      fxSpreadIdr,
      feesBalanceIdr,
    },
  };
}
