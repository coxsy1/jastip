/**
 * Utilitas perhitungan uang & pembulatan presisi tanpa floating-point drift.
 * Konvensi PRD v2: Rupiah integer, mata uang asing Decimal(18,4).
 */

export type DecimalInput = number | string | { toString(): string };

const SCALE_4 = 10_000n;
const SCALE_8 = 100_000_000n;

/**
 * Mengonversi angka / Decimal string menjadi BigInt berskala 10^4 (4 digit desimal).
 */
export function parseDecimalToScaled4(value: DecimalInput): bigint {
  const raw = typeof value === "number" ? value.toString() : value.toString().trim();
  if (!raw || Number.isNaN(Number(raw))) {
    throw new Error(`Nilai desimal tidak valid: ${raw}`);
  }

  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart = "0", fracPart = ""] = unsigned.split(".");

  const paddedFrac = (fracPart + "0000").slice(0, 4);
  const scaled = BigInt(intPart || "0") * SCALE_4 + BigInt(paddedFrac);
  return negative ? -scaled : scaled;
}

/**
 * Mengonversi Decimal / number menjadi number JavaScript.
 */
export function toNumber(value: DecimalInput): number {
  return typeof value === "number" ? value : Number(value.toString());
}

/**
 * Pembagian BigInt dengan pembulatan ke atas (ceiling) untuk bilangan non-negatif.
 */
export function ceilDivBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error("Denominator harus > 0");
  }
  if (numerator <= 0n) {
    return 0n;
  }
  return (numerator + denominator - 1n) / denominator;
}

/**
 * Membulatkan angka Rupiah ke atas ke kelipatan `step` (default Rp 100).
 * Contoh: roundUpTo(408750, 100) => 408800.
 */
export function roundUpTo(amount: number, step: number = 100): number {
  if (step <= 0) {
    throw new Error("Step pembulatan harus > 0");
  }
  if (amount <= 0) {
    return 0;
  }
  const scaled = parseDecimalToScaled4(amount);
  const divisor = SCALE_4 * BigInt(Math.trunc(step));
  return Number(ceilDivBigInt(scaled, divisor)) * Math.trunc(step);
}

/**
 * Mengalikan dua bilangan desimal (skala 10^4) dan membulatkan hasilnya ke atas ke kelipatan `step`.
 */
export function multiplyAndRoundUp(
  a: DecimalInput,
  b: DecimalInput,
  step: number = 100
): number {
  if (step <= 0) {
    throw new Error("Step pembulatan harus > 0");
  }
  const sa = parseDecimalToScaled4(a);
  const sb = parseDecimalToScaled4(b);
  const product = sa * sb;
  if (product <= 0n) {
    return 0;
  }
  const divisor = SCALE_8 * BigInt(Math.trunc(step));
  return Number(ceilDivBigInt(product, divisor)) * Math.trunc(step);
}
