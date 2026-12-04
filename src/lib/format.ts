const dateTime = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});
const dateOnly = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta',
});
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatShortDate = (isoOrYmd: string) =>
  dateOnly.format(new Date(/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd) ? `${isoOrYmd}T00:00:00+07:00` : isoOrYmd));
export const formatCompact = (n: number) => compact.format(n);

export const ACCOUNT_TYPE_LABEL = {
  bank: 'Bank', ewallet: 'E-wallet', cash: 'Uang tunai', other: 'Lainnya',
} as const;

export const TX_TYPE_LABEL = { income: 'Pemasukan', expense: 'Pengeluaran', transfer: 'Transfer' } as const;
