const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

/** Format angka rupiah, mis. 1500000 -> "Rp 1.500.000". */
export function formatRupiah(value: number): string {
  return idr.format(value).replace(/\u00a0/g, ' ');
}

/** Ambil hanya digit dari input teks, kembalikan integer (0 jika kosong). */
export function parseDigits(input: string): number {
  const digits = input.replace(/\D/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : Number.MAX_SAFE_INTEGER;
}

/** Tampilkan integer dengan pemisah ribuan untuk kolom input, "" jika 0. */
export function formatDigits(n: number): string {
  return n > 0 ? new Intl.NumberFormat('id-ID').format(n) : '';
}
