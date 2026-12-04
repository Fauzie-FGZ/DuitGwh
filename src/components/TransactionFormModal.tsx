'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccounts, useCategories } from '@/components/hooks';
import { Button, EmptyState, Field, Modal, inputClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/fetcher';
import { TX_TYPE_LABEL } from '@/lib/format';
import { formatDigits, parseDigits } from '@/lib/money';
import { fromJakartaDateTimeInput, toJakartaDateTimeInput } from '@/lib/period';
import { toast } from '@/store/toasts';
import { useTxDialog } from '@/store/txDialog';
import type { TxType } from '@/types';

const TYPES: TxType[] = ['expense', 'income', 'transfer'];

export default function TransactionFormModal() {
  const { open, editing, close } = useTxDialog();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const categories = useCategories();

  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState(0);
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [when, setWhen] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState('');

  // Reset form setiap dialog dibuka. id & idempotency key dibuat sekali per pembukaan,
  // sehingga klik ganda / retry tidak membuat transaksi ganda.
  useEffect(() => {
    if (!open) return;
    setError(null);
    setRequestId(crypto.randomUUID());
    if (editing) {
      setType(editing.type);
      setAmount(editing.amount);
      setDescription(editing.description ?? '');
      setWhen(toJakartaDateTimeInput(new Date(editing.occurred_at)));
      setCategoryId(editing.category_id ?? '');
      if (editing.type === 'transfer') {
        setAccountId(editing.entries.find((e) => e.amount < 0)?.account_id ?? '');
        setToAccountId(editing.entries.find((e) => e.amount > 0)?.account_id ?? '');
      } else {
        setAccountId(editing.entries[0]?.account_id ?? '');
        setToAccountId('');
      }
    } else {
      setType('expense'); setAmount(0); setAccountId(''); setToAccountId('');
      setCategoryId(''); setDescription(''); setWhen(toJakartaDateTimeInput(new Date()));
    }
  }, [open, editing]);

  const visibleCategories = useMemo(
    () => (categories.data ?? []).filter((c) => c.type === type),
    [categories.data, type],
  );

  const save = useMutation({
    mutationFn: () => {
      const common = { amount, account_id: accountId, occurred_at: fromJakartaDateTimeInput(when), description: description.trim() || null };
      const specific = type === 'transfer' ? { type, to_account_id: toAccountId } : { type, category_id: categoryId };
      if (editing) {
        return api(`/api/v1/transactions/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...common, ...specific, expected_version: editing.version }),
        });
      }
      return api('/api/v1/transactions', {
        method: 'POST',
        body: JSON.stringify({ ...common, ...specific, id: requestId, idempotency_key: requestId }),
      });
    },
    onSuccess: () => {
      toast.success(editing ? 'Transaksi diperbarui' : 'Transaksi disimpan');
      ['transactions', 'accounts', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      close();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (amount <= 0) return setError('Nominal harus lebih dari 0');
    if (!accountId) return setError(type === 'transfer' ? 'Pilih rekening asal' : 'Pilih rekening');
    if (type === 'transfer') {
      if (!toAccountId) return setError('Pilih rekening tujuan');
      if (toAccountId === accountId) return setError('Rekening asal dan tujuan tidak boleh sama');
    } else if (!categoryId) {
      return setError('Pilih kategori');
    }
    if (!when) return setError('Tanggal wajib diisi');
    save.mutate();
  }

  const noAccounts = accounts.isSuccess && accounts.data.length === 0;
  const accountLabel = type === 'income' ? 'Rekening tujuan' : type === 'expense' ? 'Rekening sumber' : 'Rekening asal';

  return (
    <Modal open={open} onClose={close} title={editing ? 'Ubah transaksi' : 'Tambah transaksi'}>
      {noAccounts ? (
        <EmptyState title="Belum ada rekening" description="Buat minimal satu rekening sebelum mencatat transaksi."
          action={<Link href="/rekening" onClick={close} className="text-sm font-medium text-brand hover:underline">Buat rekening</Link>} />
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div role="tablist" aria-label="Jenis transaksi" className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {TYPES.map((t) => (
              <button key={t} type="button" role="tab" aria-selected={type === t}
                onClick={() => { setType(t); setCategoryId(''); }}
                className={`rounded-md py-1.5 text-sm font-medium ${type === t ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
                {TX_TYPE_LABEL[t]}
              </button>
            ))}
          </div>

          <Field label="Nominal">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">Rp</span>
              <input inputMode="numeric" autoFocus className={`${inputClass} pl-9 text-base font-semibold`} placeholder="0"
                value={formatDigits(amount)} onChange={(e) => setAmount(parseDigits(e.target.value))} />
            </div>
          </Field>

          <Field label={accountLabel}>
            <select className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Pilih rekening</option>
              {accounts.data?.map((a) => <option key={a.account_id} value={a.account_id}>{a.name}</option>)}
            </select>
          </Field>

          {type === 'transfer' ? (
            <Field label="Rekening tujuan" hint="Transfer tidak dihitung sebagai pemasukan atau pengeluaran.">
              <select className={inputClass} value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                <option value="">Pilih rekening</option>
                {accounts.data?.filter((a) => a.account_id !== accountId).map((a) => (
                  <option key={a.account_id} value={a.account_id}>{a.name}</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Kategori">
              <select className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Pilih kategori</option>
                {visibleCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
          )}

          <Field label="Tanggal & waktu">
            <input type="datetime-local" className={inputClass} value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>

          <Field label={type === 'transfer' ? 'Keterangan' : 'Deskripsi'}>
            <input className={inputClass} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Opsional" />
          </Field>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={close} disabled={save.isPending}>Batal</Button>
            <Button type="submit" loading={save.isPending}>{editing ? 'Simpan perubahan' : 'Simpan'}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
