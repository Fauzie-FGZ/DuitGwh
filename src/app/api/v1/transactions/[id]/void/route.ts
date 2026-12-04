import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse, isUuid, jsonError, parseBody } from '@/lib/api';
import { transactionVoidSchema } from '@/lib/validation';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  if (!isUuid(params.id)) return jsonError(404, 'Transaksi tidak ditemukan');
  const body = await parseBody(request, transactionVoidSchema);
  if (isResponse(body)) return body;

  const { data, error } = await auth.supabase.rpc('void_transaction', {
    p_id: params.id,
    p_expected_version: body.expected_version ?? null,
    p_reason: body.reason ?? null,
  });
  if (error) return dbError(error);
  return NextResponse.json({ data });
}
