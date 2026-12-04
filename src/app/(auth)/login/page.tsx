'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Field, inputClass } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { loginSchema } from '@/lib/validation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) return setError(parsed.error.issues[0].message);

    setLoading(true);
    const { error: err } = await createClient().auth.signInWithPassword(parsed.data);
    setLoading(false);
    if (err) return setError('Email atau kata sandi salah.');
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-semibold">Masuk</h1>
        <p className="mt-1 text-sm text-slate-500">Lanjutkan mengelola keuangan Anda.</p>
      </div>
      <Field label="Email">
        <input type="email" autoComplete="email" className={inputClass} value={email}
          onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
      </Field>
      <Field label="Kata sandi">
        <input type="password" autoComplete="current-password" className={inputClass} value={password}
          onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-expense">{error}</p>}
      <Button type="submit" loading={loading} className="w-full">Masuk</Button>
      <p className="text-center text-sm text-slate-500">
        Belum punya akun? <Link href="/register" className="font-medium text-brand hover:underline">Daftar</Link>
      </p>
    </form>
  );
}
