'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus, Scale, Wallet } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, EmptyState, ErrorState, Skeleton, inputClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/fetcher';
import { formatCompact, formatShortDate } from '@/lib/format';
import { formatRupiah } from '@/lib/money';
import { toJakartaDateInput, type Period } from '@/lib/period';
import { useTxDialog } from '@/store/txDialog';
import type { DashboardData } from '@/types';

const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hari ini' },
  { value: 'week', label: 'Minggu ini' },
  { value: 'month', label: 'Bulan ini' },
  { value: 'year', label: 'Tahun ini' },
  { value: 'custom', label: 'Kustom' },
];

function Stat({ label, value, icon: Icon, tone }: {
  label: string; value: number; icon: typeof Wallet; tone: 'neutral' | 'income' | 'expense';
}) {
  const color = tone === 'income' ? 'text-brand' : tone === 'expense' ? 'text-expense' : 'text-navy';
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-sm text-slate-500"><Icon className="h-4 w-4" aria-hidden />{label}</div>
      <p className={`mt-2 text-xl font-semibold tabular-nums ${color}`}>{formatRupiah(value)}</p>
    </div>
  );
}

export default function DashboardPage() {
  const openNew = useTxDialog((s) => s.openNew);
  const today = toJakartaDateInput(new Date());
  const [period, setPeriod] = useState<Period>('month');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);

  const customReady = period !== 'custom' || (!!from && !!to && from <= to);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', period, period === 'custom' ? { from, to } : null],
    enabled: customReady,
    queryFn: () => {
      const qs = new URLSearchParams({ period });
      if (period === 'custom') { qs.set('from', from); qs.set('to', to); }
      return api<{ data: DashboardData }>(`/api/v1/dashboard?${qs}`).then((r) => r.data);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <div role="group" aria-label="Periode" className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {PERIODS.map((p) => (
            <button key={p.value} onClick={() => setPeriod(p.value)} aria-pressed={period === p.value}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${period === p.value ? 'bg-white shadow-sm' : 'text-slate-500 hover:text-navy'}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {period === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">Dari<input type="date" className={`${inputClass} mt-1`} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="text-sm">Sampai<input type="date" className={`${inputClass} mt-1`} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
          {!customReady && <p className="text-sm text-expense">Tanggal awal tidak boleh setelah tanggal akhir.</p>}
        </div>
      )}

      {error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total saldo" value={data.total_balance} icon={Wallet} tone="neutral" />
            <Stat label="Pemasukan" value={data.income} icon={ArrowDownLeft} tone="income" />
            <Stat label="Pengeluaran" value={data.expense} icon={ArrowUpRight} tone="expense" />
            <Stat label="Arus kas bersih" value={data.net} icon={Scale} tone={data.net < 0 ? 'expense' : 'income'} />
          </div>

          {data.transaction_count === 0 ? (
            <EmptyState title="Belum ada transaksi pada periode ini"
              description="Catat pemasukan atau pengeluaran pertama Anda untuk melihat grafik di sini."
              action={<Button onClick={openNew}><Plus className="h-4 w-4" aria-hidden />Tambah transaksi</Button>} />
          ) : (
            <div className="grid gap-4 lg:grid-cols-5">
              <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
                <h2 className="mb-3 text-sm font-semibold">Pemasukan dan pengeluaran</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.daily}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis dataKey="date" tickFormatter={formatShortDate} fontSize={12} tickLine={false} />
                      <YAxis tickFormatter={formatCompact} fontSize={12} tickLine={false} axisLine={false} width={48} />
                      <Tooltip formatter={(v) => formatRupiah(Number(v))} labelFormatter={(l) => formatShortDate(String(l))} />
                      <Legend />
                      <Bar dataKey="income" name="Pemasukan" fill="#16A36A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" name="Pengeluaran" fill="#E05252" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
                <h2 className="mb-3 text-sm font-semibold">Pengeluaran per kategori</h2>
                {data.by_category.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">Belum ada pengeluaran pada periode ini.</p>
                ) : (
                  <>
                    <div className="h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={data.by_category} dataKey="total" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                            {data.by_category.map((c) => <Cell key={c.id} fill={c.color} />)}
                          </Pie>
                          <Tooltip formatter={(v) => formatRupiah(Number(v))} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {data.by_category.slice(0, 6).map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden />{c.name}</span>
                          <span className="tabular-nums text-slate-600">{formatRupiah(c.total)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="text-sm font-semibold">Transaksi terbaru</h2>
              <Link href="/transaksi" className="text-sm font-medium text-brand hover:underline">Lihat semua</Link>
            </div>
            {data.recent.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">Belum ada transaksi.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recent.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${t.type === 'income' ? 'bg-brand-soft text-brand' : t.type === 'expense' ? 'bg-red-50 text-expense' : 'bg-slate-100 text-slate-600'}`}>
                      {t.type === 'income' ? <ArrowDownLeft className="h-4 w-4" aria-hidden /> : t.type === 'expense' ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowLeftRight className="h-4 w-4" aria-hidden />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.description || t.category_name || 'Transfer'}</p>
                      <p className="truncate text-xs text-slate-500">{[t.category_name, t.account_name].filter(Boolean).join(' · ')} · {formatShortDate(t.occurred_at)}</p>
                    </div>
                    <p className={`text-sm font-semibold tabular-nums ${t.type === 'income' ? 'text-brand' : t.type === 'expense' ? 'text-expense' : ''}`}>
                      {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{formatRupiah(t.amount)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
