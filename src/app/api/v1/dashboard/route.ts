import { NextResponse } from 'next/server';
import { authenticate, dbError, isResponse, jsonError, zodError } from '@/lib/api';
import { computeRange } from '@/lib/period';
import { dashboardQuerySchema } from '@/lib/validation';

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (isResponse(auth)) return auth;

  const parsed = dashboardQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return zodError(parsed.error);

  let range: { from: Date; to: Date };
  try {
    range = computeRange(parsed.data.period, new Date(), parsed.data);
  } catch {
    return jsonError(422, 'Rentang tanggal tidak valid');
  }

  const { data, error } = await auth.supabase.rpc('dashboard_summary', {
    p_from: range.from.toISOString(),
    p_to: range.to.toISOString(),
  });
  if (error) return dbError(error);
  return NextResponse.json({ data: { ...data, period: parsed.data.period, from: range.from, to: range.to } });
}
