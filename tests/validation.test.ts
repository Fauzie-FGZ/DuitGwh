import { describe, expect, it } from 'vitest';
import { transactionCreateSchema } from '@/lib/validation';
import { parseDigits } from '@/lib/money';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = { amount: 50000, account_id: id(1), occurred_at: '2026-12-04T05:00:00.000Z' };

describe('transactionCreateSchema', () => {
  it('menerima pengeluaran dengan kategori', () => {
    expect(transactionCreateSchema.safeParse({ ...base, type: 'expense', category_id: id(2) }).success).toBe(true);
  });
  it('menolak pengeluaran tanpa kategori', () => {
    expect(transactionCreateSchema.safeParse({ ...base, type: 'expense' }).success).toBe(false);
  });
  it('menolak nominal nol, negatif, atau desimal', () => {
    for (const amount of [0, -5, 10.5]) {
      expect(transactionCreateSchema.safeParse({ ...base, amount, type: 'income', category_id: id(2) }).success).toBe(false);
    }
  });
  it('menolak transfer ke rekening yang sama', () => {
    expect(transactionCreateSchema.safeParse({ ...base, type: 'transfer', to_account_id: id(1) }).success).toBe(false);
    expect(transactionCreateSchema.safeParse({ ...base, type: 'transfer', to_account_id: id(3) }).success).toBe(true);
  });
});

describe('parseDigits', () => {
  it('mengambil digit saja', () => {
    expect(parseDigits('Rp 1.500.000')).toBe(1500000);
    expect(parseDigits('')).toBe(0);
  });
});
