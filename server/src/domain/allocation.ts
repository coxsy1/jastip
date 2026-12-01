import { ALLOCATE_BY, type AllocateByType } from "../constants/index.js";

export interface AllocationTarget {
  orderId: string;
  weightG: number;
  valueIdr: number;
}

export interface AllocationResult {
  orderId: string;
  amountIdr: number;
}

/**
 * Membagi total biaya bersama ke daftar order secara proporsional dengan metode **sisa terbesar**
 * (Largest Remainder / Hamilton) dalam kelipatan `stepIdr` (default Rp 100), menjamin Σ = totalCostIdr persis.
 *
 * Fallback bobot: jika mode WEIGHT tetapi Σ berat = 0, otomatis fallback ke VALUE;
 * jika Σ value = 0, fallback ke EQUAL.
 */
export function allocateBatchCost(
  totalCostIdr: number,
  targets: AllocationTarget[],
  allocateBy: AllocateByType = ALLOCATE_BY.WEIGHT,
  stepIdr: number = 100
): AllocationResult[] {
  if (targets.length === 0) {
    return [];
  }

  const total = Math.max(0, Math.round(totalCostIdr));
  if (total === 0) {
    return targets.map((t) => ({ orderId: t.orderId, amountIdr: 0 }));
  }

  if (targets.length === 1) {
    return [{ orderId: targets[0].orderId, amountIdr: total }];
  }

  let weights = resolveWeights(targets, allocateBy);
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  if (sumWeights <= 0) {
    weights = targets.map(() => 1);
  }

  const effectiveSum = weights.reduce((a, b) => a + b, 0);
  const step = Math.max(1, Math.trunc(stepIdr));
  const totalSteps = Math.floor(total / step);
  const oddRemainder = total % step;

  // Hitung kuota dasar & sisa terbesar dalam satuan step (Rp 100)
  const items = targets.map((t, idx) => {
    const exactSteps = (totalSteps * weights[idx]) / effectiveSum;
    const baseSteps = Math.floor(exactSteps);
    return {
      orderId: t.orderId,
      index: idx,
      baseSteps,
      remainder: exactSteps - baseSteps,
      amountIdr: baseSteps * step,
    };
  });

  const allocatedSteps = items.reduce((s, item) => s + item.baseSteps, 0);
  const missingSteps = totalSteps - allocatedSteps;

  // Urutkan berdasarkan sisa terbesar (tie-break deterministik: urutan index)
  const byRemainder = [...items].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-12) {
      return b.remainder - a.remainder;
    }
    return a.index - b.index;
  });

  for (let i = 0; i < missingSteps; i++) {
    byRemainder[i % byRemainder.length].amountIdr += step;
  }

  // Jika total biaya bukan kelipatan step, tambahkan sisa rupiah ke urutan sisa terbesar pertama
  if (oddRemainder > 0) {
    byRemainder[0].amountIdr += oddRemainder;
  }

  return items.map(({ orderId, amountIdr }) => ({ orderId, amountIdr }));
}

function resolveWeights(targets: AllocationTarget[], allocateBy: AllocateByType): number[] {
  if (allocateBy === ALLOCATE_BY.WEIGHT) {
    const w = targets.map((t) => Math.max(0, t.weightG));
    if (w.reduce((a, b) => a + b, 0) > 0) return w;
  }

  if (allocateBy === ALLOCATE_BY.WEIGHT || allocateBy === ALLOCATE_BY.VALUE) {
    const v = targets.map((t) => Math.max(0, t.valueIdr));
    if (v.reduce((a, b) => a + b, 0) > 0) return v;
  }

  return targets.map(() => 1);
}
