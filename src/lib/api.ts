import { NextResponse } from 'next/server';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { createClient as createJsClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { ZodError, ZodTypeAny, z } from 'zod';

export type Authed = { supabase: SupabaseClient; user: User };

/** Autentikasi lewat cookie sesi (web) atau header `Authorization: Bearer <JWT>` (klien lain). */
export async function authenticate(request: Request): Promise<Authed | NextResponse> {
  const header = request.headers.get('authorization');
  if (header?.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim();
    const supabase = createJsClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
    );
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return jsonError(401, 'Sesi tidak valid. Silakan masuk lagi.');
    return { supabase, user: data.user };
  }
  const supabase = createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return jsonError(401, 'Sesi tidak valid. Silakan masuk lagi.');
  return { supabase: supabase as unknown as SupabaseClient, user: data.user };
}

export function isResponse(v: unknown): v is NextResponse {
  return v instanceof NextResponse;
}

export function jsonError(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: { message, details } }, { status });
}

export function zodError(err: ZodError) {
  const fields = err.flatten().fieldErrors;
  const first = Object.values(fields).flat()[0] ?? err.issues[0]?.message ?? 'Input tidak valid';
  return jsonError(422, String(first), fields);
}

export async function parseBody<S extends ZodTypeAny>(
  request: Request,
  schema: S,
): Promise<z.infer<S> | NextResponse> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, 'Body harus berupa JSON yang valid');
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : zodError(parsed.error);
}

type DbError = { code?: string; message?: string } | null;

/** Terjemahkan error Postgres/PostgREST menjadi respons HTTP yang aman. */
export function dbError(error: NonNullable<DbError>) {
  switch (error.code) {
    case 'KD422': return jsonError(422, error.message ?? 'Validasi gagal');
    case 'KD409': return jsonError(409, error.message ?? 'Konflik versi');
    case '28000': return jsonError(401, 'Sesi tidak valid. Silakan masuk lagi.');
    case '23505': return jsonError(409, 'Data dengan nama atau kunci yang sama sudah ada');
    case '23503': return jsonError(409, 'Data masih digunakan oleh data lain');
    case '42501': return jsonError(403, 'Anda tidak memiliki akses ke data ini');
    case 'PGRST116': return jsonError(404, 'Data tidak ditemukan');
    default:
      console.error('[db]', error.code, error.message);
      return jsonError(500, 'Terjadi kesalahan pada server');
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID_RE.test(v);
