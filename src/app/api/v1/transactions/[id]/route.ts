import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse, isUuid, jsonError, parseBody } from '@/lib/api';
import { transactionUpdateSchema } from '@/lib/validation';

type Ctx = { params: { id: string } };

export async function GET(request: Request, { params }: Ctx) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  if (!isUuid(params.id)) return jsonError(404, 'Transaksi tidak ditemukan');

  const { data, error } = await auth.supabase
    .from('transactions')
    .select('*, category:categories(id,name,color), entries:transaction_entries(account_id,amount,account:accounts(id,name))')
    .eq('id', params.id)
    .single();
  if (error) return dbError(error);
  return NextResponse.json({ data });
}

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  if (!isUuid(params.id)) return jsonError(404, 'Transaksi tidak ditemukan');
  const body = await parseBody(request, transactionUpdateSchema);
  if (isResponse(body)) return body;

  const { data, error } = await auth.supabase.rpc('update_transaction', {
    p_id: params.id,
    p_expected_version: body.expected_version,
    p_type: body.type,
    p_amount: body.amount,
    p_account_id: body.account_id,
    p_to_account_id: body.type === 'transfer' ? body.to_account_id : null,
    p_category_id: body.type === 'transfer' ? null : body.category_id,
    p_description: body.description ?? null,
    p_occurred_at: body.occurred_at,
  });
  if (error) return dbError(error);
  return NextResponse.json({ data });
}
