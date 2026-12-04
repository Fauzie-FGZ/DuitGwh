'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Field, inputClass } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { registerSchema } from '@/lib/validation';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = registerSchema.safeParse(form);
    if (!parsed.success) return setError(parsed.error.issues[0].message);

    setLoading(true);
    const { data, error: err } = await createClient().auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { data: { full_name: parsed.data.full_name } },
    });
    setLoading(false);
    if (err) return setError(err.message === 'User already registered' ? 'Email sudah terdaftar.' : 'Pendaftaran gagal. Coba lagi.');
    if (data.session) {
      router.replace('/dashboard');
      router.refresh();
    } else {
      setInfo('Pendaftaran berhasil. Buka email Anda dan klik tautan konfirmasi, lalu masuk.');
    }
  }

  if (info) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Cek email Anda</h1>
        <p className="text-sm text-slate-600">{info}</p>
        <Link href="/login" className="text-sm font-medium text-brand hover:underline">Ke halaman masuk</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-semibold">Buat akun</h1>
        <p className="mt-1 text-sm text-slate-500">Data keuangan Anda hanya bisa diakses oleh Anda.</p>
      </div>
      <Field label="Nama">
        <input className={inputClass} autoComplete="name" value={form.full_name} onChange={set('full_name')} />
      </Field>
      <Field label="Email">
        <input type="email" className={inputClass} autoComplete="email" value={form.email} onChange={set('email')} />
      </Field>
      <Field label="Kata sandi" hint="Minimal 8 karakter.">
        <input type="password" className={inputClass} autoComplete="new-password" value={form.password} onChange={set('password')} />
      </Field>
      {error && <p role="alert" className="text-sm text-expense">{error}</p>}
      <Button type="submit" loading={loading} className="w-full">Daftar</Button>
      <p className="text-center text-sm text-slate-500">
        Sudah punya akun? <Link href="/login" className="font-medium text-brand hover:underline">Masuk</Link>
      </p>
    </form>
  );
}
