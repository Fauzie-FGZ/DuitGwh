import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse } from '@/lib/api';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  const { data, error } = await auth.supabase
    .from('categories')
    .select('id,name,type,icon,color,is_default')
    .eq('is_archived', false)
    .order('type', { ascending: true })
    .order('name', { ascending: true });
  if (error) return dbError(error);
  return NextResponse.json({ data });
}
