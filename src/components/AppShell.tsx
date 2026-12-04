'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  BarChart3, HandCoins, LayoutDashboard, LogOut, Menu, PiggyBank, Plus, Receipt, Settings, Wallet, X,
} from 'lucide-react';
import TransactionFormModal from '@/components/TransactionFormModal';
import { Button } from '@/components/ui';
import { useTxDialog } from '@/store/txDialog';

const NAV = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, ready: true },
  { label: 'Transaksi', href: '/transaksi', icon: Receipt, ready: true },
  { label: 'Dompet & Rekening', href: '/rekening', icon: Wallet, ready: true },
  { label: 'Anggaran & Tabungan', href: '/anggaran', icon: PiggyBank, ready: false },
  { label: 'Utang & Piutang', href: '/utang', icon: HandCoins, ready: false },
  { label: 'Laporan & AI', href: '/laporan', icon: BarChart3, ready: false },
  { label: 'Pengaturan', href: '/pengaturan', icon: Settings, ready: false },
] as const;

export default function AppShell({ name, email, children }: { name: string; email: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const openNew = useTxDialog((s) => s.openNew);
  const [drawer, setDrawer] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  }

  const nav = (
    <nav className="flex-1 space-y-1 px-3" aria-label="Menu utama">
      {NAV.map(({ label, href, icon: Icon, ready }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        const base = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium';
        if (!ready) {
          return (
            <span key={href} aria-disabled="true" className={`${base} cursor-not-allowed text-slate-400`}>
              <Icon className="h-5 w-5" aria-hidden />
              <span className="flex-1">{label}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">Segera</span>
            </span>
          );
        }
        return (
          <Link key={href} href={href} onClick={() => setDrawer(false)} aria-current={active ? 'page' : undefined}
            className={`${base} ${active ? 'bg-brand-soft text-brand-dark' : 'text-slate-600 hover:bg-slate-100'}`}>
            <Icon className="h-5 w-5" aria-hidden />{label}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2.5 px-6 py-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white"><Wallet className="h-5 w-5" aria-hidden /></span>
      <span className="font-semibold">Kelola Duit Gwh</span>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        {brand}{nav}
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <div className="absolute inset-0 bg-navy/50" aria-hidden />
          <aside className="relative flex h-full w-72 flex-col bg-white shadow-xl">
            <button onClick={() => setDrawer(false)} aria-label="Tutup menu" className="absolute right-3 top-4 rounded-md p-1 text-slate-500">
              <X className="h-5 w-5" />
            </button>
            {brand}{nav}
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
        <button onClick={() => setDrawer(true)} aria-label="Buka menu" className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
          <Menu className="h-5 w-5" />
        </button>
        <div className="hidden lg:block" />
        <div className="flex items-center gap-3">
          <Button onClick={openNew} className="hidden sm:inline-flex"><Plus className="h-4 w-4" aria-hidden />Tambah transaksi</Button>
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium leading-tight">{name}</p>
            <p className="text-xs text-slate-500">{email}</p>
          </div>
          <Button variant="secondary" onClick={logout} loading={loggingOut} aria-label="Keluar">
            <LogOut className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Keluar</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>

      <button onClick={openNew} aria-label="Tambah transaksi"
        className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg hover:bg-brand-dark sm:hidden">
        <Plus className="h-6 w-6" aria-hidden />
      </button>

      <TransactionFormModal />
    </div>
  );
}
