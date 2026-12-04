'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Plus, Search, Ban } from 'lucide-react';
import { useAccounts, useCategories } from '@/components/hooks';
import { Button, ConfirmDialog, EmptyState, ErrorState, Skeleton, inputClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/fetcher';
import { TX_TYPE_LABEL, formatDateTime } from '@/lib/format';
import { formatRupiah } from '@/lib/money';
import { fromJakartaDateTimeInput } from '@/lib/period';
import { toast } from '@/store/toasts';
import { useTxDialog } from '@/store/txDialog';
import type { TransactionRow } from '@/types';

const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;

function accountText(t: TransactionRow) {
  const sorted = [...t.entries].sort((a, b) => a.amount - b.amount);
  return sorted.map((e) => e.account?.name ?? '—').join(' → ');
}

export default function TransaksiPage() {
  const qc = useQueryClient();
  const { openNew, openEdit } = useTxDialog();
  const accounts = useAccounts(true);
  const categories = useCategories();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [voiding, setVoiding] = useState<TransactionRow | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filters = { search, type, categoryId, accountId, from, to, status, page };
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['transactions', filters],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
      if (search) qs.set('search', search);
      if (type) qs.set('type', type);
      if (status) qs.set('status', status);
      if (categoryId) qs.set('category_id', categoryId);
      if (accountId) qs.set('account_id', accountId);
      if (from) qs.set('from', fromJakartaDateTimeInput(`${from}T00:00`));
      if (to) qs.set('to', new Date(new Date(fromJakartaDateTimeInput(`${to}T00:00`)).getTime() + DAY_MS).toISOString());
      return api<{ data: TransactionRow[]; count: number }>(`/api/v1/transactions?${qs}`);
    },
    placeholderData: (prev) => prev,
  });

  const doVoid = useMutation({
    mutationFn: (tx: TransactionRow) =>
      api(`/api/v1/transactions/${tx.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ expected_version: tx.version, reason: reason.trim() || undefined }),
      }),
    onSuccess: () => {
      toast.success('Transaksi dibatalkan. Saldo sudah diperbarui.');
      ['transactions', 'accounts', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      setVoiding(null); setReason('');
    },
    onError: (e) => { toast.error(errorMessage(e)); setVoiding(null); qc.invalidateQueries({ queryKey: ['transactions'] }); },
  });

  const rows = data?.data ?? [];
  const total = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilter = !!(search || type || categoryId || accountId || from || to || status);
  const reset = (fn: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => { fn(e.target.value); setPage(0); };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Transaksi</h1>
        <Button onClick={openNew}><Plus className="h-4 w-4" aria-hidden />Tambah</Button>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className={`${inputClass} pl-9`} placeholder="Cari deskripsi" aria-label="Cari deskripsi"
            value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        </div>
        <select className={inputClass} aria-label="Jenis" value={type} onChange={reset(setType)}>
          <option value="">Semua jenis</option>
          {(['income', 'expense', 'transfer'] as const).map((t) => <option key={t} value={t}>{TX_TYPE_LABEL[t]}</option>)}
        </select>
        <select className={inputClass} aria-label="Status" value={status} onChange={reset(setStatus)}>
          <option value="">Semua status</option>
          <option value="posted">Aktif</option>
          <option value="void">Dibatalkan</option>
        </select>
        <select className={inputClass} aria-label="Kategori" value={categoryId} onChange={reset(setCategoryId)}>
          <option value="">Semua kategori</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className={inputClass} aria-label="Rekening" value={accountId} onChange={reset(setAccountId)}>
          <option value="">Semua rekening</option>
          {accounts.data?.map((a) => <option key={a.account_id} value={a.account_id}>{a.name}{a.is_archived ? ' (arsip)' : ''}</option>)}
        </select>
        <input type="date" className={inputClass} aria-label="Dari tanggal" value={from} max={to || undefined} onChange={reset(setFrom)} />
        <input type="date" className={inputClass} aria-label="Sampai tanggal" value={to} min={from || undefined} onChange={reset(setTo)} />
      </div>

      {error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : rows.length === 0 ? (
        hasFilter ? (
          <EmptyState title="Tidak ada transaksi yang cocok" description="Ubah atau hapus filter untuk melihat transaksi lain." />
        ) : (
          <EmptyState title="Belum ada transaksi" description="Catat pemasukan, pengeluaran, atau transfer pertama Anda."
            action={<Button onClick={openNew}><Plus className="h-4 w-4" aria-hidden />Tambah transaksi</Button>} />
        )
      ) : (
        <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${isFetching ? 'opacity-70' : ''}`}>
          <ul className="divide-y divide-slate-100">
            {rows.map((t) => {
              const isVoid = t.status === 'void';
              return (
                <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${t.type === 'income' ? 'bg-brand-soft text-brand' : t.type === 'expense' ? 'bg-red-50 text-expense' : 'bg-slate-100 text-slate-600'}`}>
                    {t.type === 'income' ? <ArrowDownLeft className="h-4 w-4" aria-hidden /> : t.type === 'expense' ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowLeftRight className="h-4 w-4" aria-hidden />}
                  </span>
                  <div className={`min-w-0 flex-1 ${isVoid ? 'opacity-60' : ''}`}>
                    <p className={`truncate text-sm font-medium ${isVoid ? 'line-through' : ''}`}>
                      {t.description || t.category?.name || 'Transfer'}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[t.category?.name, accountText(t)].filter(Boolean).join(' · ')} · {formatDateTime(t.occurred_at)}
                    </p>
                    {isVoid && <p className="text-xs text-warn">Dibatalkan{t.void_reason ? `: ${t.void_reason}` : ''}</p>}
                  </div>
                  <p className={`text-sm font-semibold tabular-nums ${isVoid ? 'text-slate-400 line-through' : t.type === 'income' ? 'text-brand' : t.type === 'expense' ? 'text-expense' : ''}`}>
                    {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{formatRupiah(t.amount)}
                  </p>
                  {!isVoid && (
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => openEdit(t)} aria-label="Ubah transaksi" className="rounded-md p-2 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => setVoiding(t)} aria-label="Batalkan transaksi" className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-expense"><Ban className="h-4 w-4" /></button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            <span>{total} transaksi · halaman {page + 1} dari {pages}</span>
            <div className="flex gap-1">
              <Button variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Halaman sebelumnya"><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Halaman berikutnya"><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!voiding} danger loading={doVoid.isPending} title="Batalkan transaksi?"
        message="Transaksi tidak dihapus, tetapi dikecualikan dari saldo, anggaran, dan laporan. Tindakan ini tidak dapat diurungkan."
        confirmLabel="Batalkan transaksi" onClose={() => { setVoiding(null); setReason(''); }}
        onConfirm={() => voiding && doVoid.mutate(voiding)}>
        <input className={inputClass} placeholder="Alasan (opsional)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </ConfirmDialog>
    </div>
  );
}
