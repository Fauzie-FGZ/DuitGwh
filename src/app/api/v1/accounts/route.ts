import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse, parseBody } from '@/lib/api';
import { accountCreateSchema } from '@/lib/validation';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  const includeArchived = new URL(request.url).searchParams.get('include_archived') === '1';
  let query = auth.supabase.from('account_balances').select('*').order('created_at', { ascending: true });
  if (!includeArchived) query = query.eq('is_archived', false);

  const { data, error } = await query;
  if (error) return dbError(error);
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  const body = await parseBody(request, accountCreateSchema);
  if (isResponse(body)) return body;

  // user_id diisi otomatis oleh database (auth.uid()) dan dipaksa oleh RLS.
  const { data, error } = await auth.supabase.from('accounts').insert(body).select().single();
  if (error) return dbError(error);
  return NextResponse.json({ data }, { status: 201 });
}
