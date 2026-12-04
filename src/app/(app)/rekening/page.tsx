'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, Banknote, Building2, Pencil, Plus, Smartphone, Trash2, Wallet, ArchiveRestore } from 'lucide-react';
import { useAccounts } from '@/components/hooks';
import { Button, ConfirmDialog, EmptyState, ErrorState, Field, Modal, Skeleton, inputClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/fetcher';
import { ACCOUNT_TYPE_LABEL } from '@/lib/format';
import { formatDigits, formatRupiah, parseDigits } from '@/lib/money';
import { toast } from '@/store/toasts';
import type { Account, AccountType } from '@/types';

const ICONS = { bank: Building2, ewallet: Smartphone, cash: Banknote, other: Wallet } as const;
const COLORS = ['#16A36A', '#3B82F6', '#8B5CF6', '#E59B36', '#E05252', '#172033'];

function AccountForm({ editing, onClose }: { editing: Account | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [balance, setBalance] = useState(0);
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setName(editing?.name ?? ''); setType(editing?.type ?? 'bank');
    setBalance(editing?.initial_balance ?? 0); setColor(editing?.color ?? COLORS[0]);
  }, [editing]);

  const save = useMutation({
    mutationFn: () => {
      const body = JSON.stringify({ name: name.trim(), type, initial_balance: balance, color });
      return editing
        ? api(`/api/v1/accounts/${editing.account_id}`, { method: 'PATCH', body })
        : api('/api/v1/accounts', { method: 'POST', body });
    },
    onSuccess: () => {
      toast.success(editing ? 'Rekening diperbarui' : 'Rekening dibuat');
      ['accounts', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  return (
    <form className="space-y-4" noValidate onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) return setError('Nama rekening wajib diisi');
      save.mutate();
    }}>
      <Field label="Nama rekening"><input className={inputClass} value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} placeholder="Contoh: BCA Tabungan" /></Field>
      <Field label="Jenis">
        <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as AccountType)}>
          {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>)}
        </select>
      </Field>
      <Field label="Saldo awal" hint={editing ? 'Mengubah saldo awal akan menggeser saldo berjalan sebesar selisihnya.' : 'Saldo saat rekening ini mulai dicatat.'}>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">Rp</span>
          <input inputMode="numeric" className={`${inputClass} pl-9`} placeholder="0" value={formatDigits(balance)} onChange={(e) => setBalance(parseDigits(e.target.value))} />
        </div>
      </Field>
      <div>
        <span className="text-sm font-medium">Warna</span>
        <div className="mt-1 flex gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Warna ${c}`} aria-pressed={color === c}
              className={`h-8 w-8 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-navy' : ''}`} style={{ background: c }} />
          ))}
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>Batal</Button>
        <Button type="submit" loading={save.isPending}>Simpan</Button>
      </div>
    </form>
  );
}

export default function RekeningPage() {
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const { data, isLoading, error, refetch } = useAccounts(showArchived);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);

  const refresh = () => ['accounts', 'dashboard', 'transactions'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const archive = useMutation({
    mutationFn: (a: Account) => api(`/api/v1/accounts/${a.account_id}`, { method: 'PATCH', body: JSON.stringify({ is_archived: !a.is_archived }) }),
    onSuccess: (_r, a) => { toast.success(a.is_archived ? 'Rekening diaktifkan kembali' : 'Rekening diarsipkan'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (a: Account) => api(`/api/v1/accounts/${a.account_id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Rekening dihapus'); setDeleting(null); refresh(); },
    onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
  });

  const open = (a: Account | null) => { setEditing(a); setFormOpen(true); };
  const total = (data ?? []).filter((a) => !a.is_archived).reduce((s, a) => s + a.current_balance, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dompet & Rekening</h1>
          {data && data.length > 0 && <p className="mt-1 text-sm text-slate-500">Total saldo aktif <span className="font-semibold text-navy tabular-nums">{formatRupiah(total)}</span></p>}
        </div>
        <Button onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden />Tambah rekening</Button>
      </div>

      <label className="flex w-fit items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="h-4 w-4 accent-brand" />
        Tampilkan rekening yang diarsipkan
      </label>

      {error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : !data?.length ? (
        <EmptyState title="Belum ada rekening" description="Tambahkan rekening bank, e-wallet, atau uang tunai untuk mulai mencatat transaksi."
          action={<Button onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden />Tambah rekening</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((a) => {
            const Icon = ICONS[a.type];
            return (
              <div key={a.account_id} className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${a.is_archived ? 'opacity-70' : ''}`}>
                <div className="h-1.5" style={{ background: a.color }} aria-hidden />
                <div className="p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg text-white" style={{ background: a.color }}><Icon className="h-5 w-5" aria-hidden /></span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{a.name}</p>
                      <p className="text-xs text-slate-500">{ACCOUNT_TYPE_LABEL[a.type]}{a.is_archived ? ' · Diarsipkan' : ''}</p>
                    </div>
                  </div>
                  <p className={`mt-4 text-xl font-semibold tabular-nums ${a.current_balance < 0 ? 'text-expense' : ''}`}>{formatRupiah(a.current_balance)}</p>
                  <div className="mt-3 flex gap-1 border-t border-slate-100 pt-3">
                    <button onClick={() => open(a)} aria-label={`Ubah ${a.name}`} className="rounded-md p-2 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => archive.mutate(a)} aria-label={a.is_archived ? `Aktifkan ${a.name}` : `Arsipkan ${a.name}`} className="rounded-md p-2 text-slate-500 hover:bg-slate-100">
                      {a.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                    </button>
                    <button onClick={() => setDeleting(a)} aria-label={`Hapus ${a.name}`} className="ml-auto rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-expense"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Ubah rekening' : 'Tambah rekening'}>
        <AccountForm editing={editing} onClose={() => setFormOpen(false)} />
      </Modal>

      <ConfirmDialog open={!!deleting} danger loading={remove.isPending} title="Hapus rekening?"
        message="Rekening hanya bisa dihapus jika belum memiliki transaksi. Jika sudah ada transaksi, arsipkan saja."
        confirmLabel="Hapus" onClose={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting)} />
    </div>
  );
}
