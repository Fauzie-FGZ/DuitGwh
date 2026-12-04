export type Period = 'today' | 'week' | 'month' | 'year' | 'custom';

const JAKARTA_OFFSET_MS = 7 * 3600 * 1000; // Asia/Jakarta = UTC+7, tanpa DST
const DAY_MS = 24 * 3600 * 1000;

function startOfJakartaDay(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d) - JAKARTA_OFFSET_MS);
}

/**
 * Rentang waktu [from, to) dalam zona Asia/Jakarta.
 * custom: from/to berformat YYYY-MM-DD, keduanya inklusif.
 */
export function computeRange(
  period: Period,
  now: Date = new Date(),
  custom?: { from?: string; to?: string },
): { from: Date; to: Date } {
  const j = new Date(now.getTime() + JAKARTA_OFFSET_MS);
  const y = j.getUTCFullYear();
  const m = j.getUTCMonth();
  const d = j.getUTCDate();

  switch (period) {
    case 'today': {
      const from = startOfJakartaDay(y, m, d);
      return { from, to: new Date(from.getTime() + DAY_MS) };
    }
    case 'week': {
      const sinceMonday = (j.getUTCDay() + 6) % 7;
      const from = startOfJakartaDay(y, m, d - sinceMonday);
      return { from, to: new Date(from.getTime() + 7 * DAY_MS) };
    }
    case 'month':
      return { from: startOfJakartaDay(y, m, 1), to: startOfJakartaDay(y, m + 1, 1) };
    case 'year':
      return { from: startOfJakartaDay(y, 0, 1), to: startOfJakartaDay(y + 1, 0, 1) };
    case 'custom': {
      const parse = (s?: string) => {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
        return match ? startOfJakartaDay(+match[1], +match[2] - 1, +match[3]) : null;
      };
      const from = parse(custom?.from);
      const toDay = parse(custom?.to);
      if (!from || !toDay || toDay < from) throw new Error('Rentang tanggal tidak valid');
      return { from, to: new Date(toDay.getTime() + DAY_MS) };
    }
  }
}

/** Nilai YYYY-MM-DD untuk <input type="date"> berdasarkan waktu Jakarta. */
export function toJakartaDateInput(d: Date): string {
  return new Date(d.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Nilai YYYY-MM-DDTHH:mm untuk <input type="datetime-local"> berdasarkan waktu Jakarta. */
export function toJakartaDateTimeInput(d: Date): string {
  return new Date(d.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 16);
}

/** Kebalikan dari toJakartaDateTimeInput: teks lokal Jakarta -> ISO UTC. */
export function fromJakartaDateTimeInput(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error('Tanggal tidak valid');
  const [, y, mo, d, h, mi] = match.map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - JAKARTA_OFFSET_MS).toISOString();
}
