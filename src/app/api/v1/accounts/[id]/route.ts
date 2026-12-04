import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse, isUuid, jsonError, parseBody } from '@/lib/api';
import { accountUpdateSchema } from '@/lib/validation';

type Ctx = { params: { id: string } };

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  if (!isUuid(params.id)) return jsonError(404, 'Rekening tidak ditemukan');
  const body = await parseBody(request, accountUpdateSchema);
  if (isResponse(body)) return body;

  const { data, error } = await auth.supabase
    .from('accounts').update(body).eq('id', params.id).select().single();
  if (error) return dbError(error);
  return NextResponse.json({ data });
}

/** Hapus permanen hanya untuk rekening tanpa transaksi. Selainnya: arsipkan. */
export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  if (!isUuid(params.id)) return jsonError(404, 'Rekening tidak ditemukan');

  const { data, error } = await auth.supabase.from('accounts').delete().eq('id', params.id).select('id');
  if (error) {
    if (error.code === '23503') {
      return jsonError(409, 'Rekening ini sudah memiliki transaksi sehingga tidak bisa dihapus. Arsipkan saja.');
    }
    return dbError(error);
  }
  if (!data?.length) return jsonError(404, 'Rekening tidak ditemukan');
  return NextResponse.json({ data: { id: params.id } });
}
