import { NextResponse } from 'next/server';
import { authenticate, isResponse } from '@/lib/api';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;
  const { data: profile } = await auth.supabase
    .from('profiles').select('full_name,currency,timezone').eq('id', auth.user.id).single();
  return NextResponse.json({ data: { id: auth.user.id, email: auth.user.email, profile } });
}
