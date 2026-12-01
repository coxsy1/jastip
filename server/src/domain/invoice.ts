/**
 * Format kode invoice sesuai TODO Tahap 4: `JO-{KODEBATCH}-{URUT4}`.
 * Contoh: formatInvoiceCode("IHB-2611", 1) -> "JO-IHB-2611-0001".
 */
export function formatInvoiceCode(batchCode: string, seq: number): string {
  if (seq < 1 || !Number.isInteger(seq)) {
    throw new Error("Nomor urut invoice harus bilangan bulat >= 1");
  }
  const cleanCode = batchCode.trim().toUpperCase();
  const paddedSeq = String(seq).padStart(4, "0");
  return `JO-${cleanCode}-${paddedSeq}`;
}
