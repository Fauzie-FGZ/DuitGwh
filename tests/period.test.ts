import { describe, expect, it } from 'vitest';
import { computeRange, fromJakartaDateTimeInput, toJakartaDateTimeInput } from '@/lib/period';

const now = new Date('2026-12-04T05:00:00Z'); // Jumat, 12:00 WIB

describe('computeRange (Asia/Jakarta)', () => {
  it('hari ini', () => {
    const r = computeRange('today', now);
    expect(r.from.toISOString()).toBe('2026-12-03T17:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-12-04T17:00:00.000Z');
  });
  it('minggu ini dimulai hari Senin', () => {
    const r = computeRange('week', now);
    expect(r.from.toISOString()).toBe('2026-11-29T17:00:00.000Z'); // Senin 30 Nov 00:00 WIB
    expect(r.to.getTime() - r.from.getTime()).toBe(7 * 86_400_000);
  });
  it('bulan ini dan tahun ini', () => {
    expect(computeRange('month', now).from.toISOString()).toBe('2026-11-30T17:00:00.000Z');
    expect(computeRange('month', now).to.toISOString()).toBe('2026-12-31T17:00:00.000Z');
    expect(computeRange('year', now).from.toISOString()).toBe('2025-12-31T17:00:00.000Z');
  });
  it('custom inklusif dan menolak rentang terbalik', () => {
    const r = computeRange('custom', now, { from: '2026-12-01', to: '2026-12-04' });
    expect(r.to.toISOString()).toBe('2026-12-04T17:00:00.000Z');
    expect(() => computeRange('custom', now, { from: '2026-12-05', to: '2026-12-01' })).toThrow();
  });
  it('konversi datetime-local bolak-balik', () => {
    expect(fromJakartaDateTimeInput('2026-12-04T12:00')).toBe('2026-12-04T05:00:00.000Z');
    expect(toJakartaDateTimeInput(now)).toBe('2026-12-04T12:00');
  });
});
