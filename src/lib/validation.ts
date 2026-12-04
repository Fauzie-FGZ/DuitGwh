import { z } from 'zod';

const uuid = z.string().uuid();
// Batas 10 triliun rupiah: aman di bawah Number.MAX_SAFE_INTEGER dan cukup untuk keuangan pribadi.
const amount = z.number().int('Nominal harus bilangan bulat').positive('Nominal harus lebih dari 0').max(10_000_000_000_000);
const description = z.string().trim().max(500).optional().nullable();
const isoDateTime = z.string().datetime({ offset: true });
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus berformat #RRGGBB');

// ---------- Autentikasi ----------
export const loginSchema = z.object({
  email: z.string().trim().email('Email tidak valid'),
  password: z.string().min(1, 'Kata sandi wajib diisi'),
});
export const registerSchema = z.object({
  full_name: z.string().trim().min(1, 'Nama wajib diisi').max(80),
  email: z.string().trim().email('Email tidak valid'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(72),
});

// ---------- Rekening ----------
export const accountTypeSchema = z.enum(['bank', 'ewallet', 'cash', 'other']);
export const accountCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nama rekening wajib diisi').max(80),
  type: accountTypeSchema,
  initial_balance: z.number().int().min(-10_000_000_000_000).max(10_000_000_000_000).default(0),
  color: hexColor.default('#16A36A'),
  icon: z.string().trim().max(40).default('wallet'),
});
export const accountUpdateSchema = accountCreateSchema.partial().extend({
  is_archived: z.boolean().optional(),
}).refine((v) => Object.keys(v).length > 0, 'Tidak ada perubahan');

// ---------- Transaksi ----------
const baseTx = {
  id: uuid.optional(),
  idempotency_key: z.string().trim().min(1).max(100).optional(),
  amount,
  account_id: uuid,
  occurred_at: isoDateTime,
  description,
};
const incomeOrExpense = (type: 'income' | 'expense') =>
  z.object({ ...baseTx, type: z.literal(type), category_id: uuid });

export const transactionCreateSchema = z.discriminatedUnion('type', [
  incomeOrExpense('income'),
  incomeOrExpense('expense'),
  z.object({ ...baseTx, type: z.literal('transfer'), to_account_id: uuid }),
]).superRefine((v, ctx) => {
  if (v.type === 'transfer' && v.to_account_id === v.account_id) {
    ctx.addIssue({ code: 'custom', path: ['to_account_id'], message: 'Rekening asal dan tujuan tidak boleh sama' });
  }
});
export type TransactionCreateInput = z.infer<typeof transactionCreateSchema>;

const updateBase = { amount, account_id: uuid, occurred_at: isoDateTime, description, expected_version: z.number().int().positive() };
export const transactionUpdateSchema = z.discriminatedUnion('type', [
  z.object({ ...updateBase, type: z.literal('income'), category_id: uuid }),
  z.object({ ...updateBase, type: z.literal('expense'), category_id: uuid }),
  z.object({ ...updateBase, type: z.literal('transfer'), to_account_id: uuid }),
]).superRefine((v, ctx) => {
  if (v.type === 'transfer' && v.to_account_id === v.account_id) {
    ctx.addIssue({ code: 'custom', path: ['to_account_id'], message: 'Rekening asal dan tujuan tidak boleh sama' });
  }
});

export const transactionVoidSchema = z.object({
  expected_version: z.number().int().positive().optional(),
  reason: z.string().trim().max(300).optional(),
});

export const transactionListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  type: z.enum(['income', 'expense', 'transfer']).optional(),
  status: z.enum(['posted', 'void']).optional(),
  category_id: uuid.optional(),
  account_id: uuid.optional(),
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

// ---------- Dashboard ----------
export const dashboardQuerySchema = z.object({
  period: z.enum(['today', 'week', 'month', 'year', 'custom']).default('month'),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
