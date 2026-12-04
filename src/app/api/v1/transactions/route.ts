import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse, parseBody, zodError } from '@/lib/api';
import { transactionCreateSchema, transactionListQuerySchema } from '@/lib/validation';

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  const raw = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = transactionListQuerySchema.safeParse(raw);
  if (!parsed.success) return zodError(parsed.error);
  const q = parsed.data;

  // Filter rekening memakai embed inner terpisah agar kedua sisi transfer tetap tampil.
  const select = [
    'id,type,amount,description,occurred_at,status,version,void_reason,category_id',
    'category:categories(id,name,color,icon)',
    'entries:transaction_entries(account_id,amount,account:accounts(id,name,color))',
    q.account_id ? 'mine:transaction_entries!inner(account_id)' : null,
  ].filter(Boolean).join(',');

  let query = auth.supabase.from('transactions').select(select, { count: 'exact' });
  if (q.account_id) query = query.eq('mine.account_id', q.account_id);
  if (q.type) query = query.eq('type', q.type);
  if (q.status) query = query.eq('status', q.status);
  if (q.category_id) query = query.eq('category_id', q.category_id);
  if (q.from) query = query.gte('occurred_at', q.from);
  if (q.to) query = query.lt('occurred_at', q.to);
  if (q.search) query = query.ilike('description', `%${escapeLike(q.search)}%`);

  const { data, error, count } = await query
    .order('occurred_at', { ascending: false })
    .order('created_at', { ascending: false })
    .range(q.offset, q.offset + q.limit - 1);
  if (error) return dbError(error);
  return NextResponse.json({ data, count: count ?? 0 });
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  const body = await parseBody(request, transactionCreateSchema);
  if (isResponse(body)) return body;

  const { data, error } = await auth.supabase.rpc('create_transaction', {
    p_type: body.type,
    p_amount: body.amount,
    p_account_id: body.account_id,
    p_to_account_id: body.type === 'transfer' ? body.to_account_id : null,
    p_category_id: body.type === 'transfer' ? null : body.category_id,
    p_description: body.description ?? null,
    p_occurred_at: body.occurred_at,
    p_id: body.id ?? undefined,
    p_idempotency_key: body.idempotency_key ?? null,
  });
  if (error) return dbError(error);
  return NextResponse.json({ data }, { status: 201 });
}
