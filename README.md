# Kelola Duit Gwh

Aplikasi Personal Finance Management (single user) untuk mencatat seluruh keuangan pribadi. Bahasa Indonesia, mata uang Rupiah, timezone Asia/Jakarta.

**Status: Phase 1 + 2 + dashboard dasar (Phase 3), versi website.** Android, offline/sync, anggaran, tabungan, utang, laporan, dan AI menyusul sesuai roadmap di bawah.

## Yang sudah berfungsi

- Daftar, masuk, keluar (Supabase Auth, sesi cookie aman)
- Rekening: tambah, ubah, arsip, hapus (hanya jika belum ada transaksi), saldo berjalan
- Transaksi: pemasukan, pengeluaran, transfer, ubah, void, pencarian, filter (jenis, status, kategori, rekening, periode), paginasi
- Dashboard: total saldo, pemasukan, pengeluaran, arus kas bersih, grafik harian, grafik per kategori, transaksi terbaru, filter periode (hari ini, minggu ini, bulan ini, tahun ini, kustom)
- Kategori default otomatis dibuat saat pengguna mendaftar

## Prinsip integritas data

| Aturan | Cara penerapan |
|---|---|
| Saldo tidak boleh salah | Saldo **tidak disimpan**; view `account_balances` menghitung `saldo_awal + SUM(mutasi valid)` |
| Transfer bukan pemasukan/pengeluaran | Transfer = 1 transaksi dengan 2 entri (`-x` dan `+x`); dashboard hanya menjumlah tipe `income`/`expense` |
| Operasi atomic | Fungsi Postgres `create_transaction`, `update_transaction`, `void_transaction` (satu transaksi DB) |
| Tidak ada transaksi ganda | `id` + `idempotency_key` dari klien; permintaan ulang mengembalikan transaksi yang sama |
| Frontend tidak dipercaya | Tabel `transactions` dan `transaction_entries` hanya bisa dibaca klien (RLS); semua penulisan lewat fungsi yang memeriksa kepemilikan |
| Rekening ber-transaksi tidak bisa dihapus | FK `transaction_entries.account_id` tanpa cascade; UI menawarkan arsip |
| Void, bukan hapus | Trigger melarang `DELETE` pada transaksi; transaksi void dikecualikan dari semua perhitungan |
| Edit aman dari konflik | Kolom `version` (optimistic locking); konflik dibalas HTTP 409 |
| Dapat direkonsiliasi | View `ledger_discrepancies` harus selalu kosong; jejak perubahan di tabel `audit_log` |

## Menjalankan

Prasyarat: Node.js 20+, akun [Supabase](https://supabase.com).

1. **Buat project Supabase**, lalu jalankan dua file di `supabase/migrations/` berurutan lewat *SQL Editor* (atau `supabase db push` bila memakai Supabase CLI):
   1. `0001_schema.sql`
   2. `0002_rls_and_functions.sql`
2. **Auth**: untuk percobaan lokal, matikan *Confirm email* di Authentication > Providers > Email agar bisa langsung masuk setelah daftar.
3. **Environment**:
   ```bash
   cp .env.example .env.local
   # isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY dari Project Settings > API
   ```
4. **Jalankan**:
   ```bash
   npm install
   npm run dev
   ```
   Buka http://localhost:3000, daftar akun, buat rekening, lalu catat transaksi.

### Pengujian

```bash
npm run typecheck   # TypeScript
npm test            # unit test (periode Jakarta, validasi Zod)
```

Tes ledger di database: jalankan `supabase/tests/ledger_test.sql` di SQL Editor. Skrip membuat pengguna sementara, menguji saldo, transfer, idempotensi, void, konflik versi, dan proteksi hapus rekening, lalu `ROLLBACK` (tidak meninggalkan data). Hasil yang diharapkan: `SEMUA TES LEDGER LULUS`.

> Catatan: kode ini belum pernah dijalankan terhadap project Supabase sungguhan saat dibuat. Jalankan migration dan tes SQL di atas lebih dulu, lalu laporkan bila ada error.

## API (`/api/v1`)

Semua endpoint privat memakai JWT Supabase (cookie sesi untuk web, atau header `Authorization: Bearer <token>` untuk klien lain seperti aplikasi Android nanti). Input divalidasi dengan Zod. Error berbentuk `{ "error": { "message": "..." } }`.

| Method | Path | Fungsi |
|---|---|---|
| GET | `/auth/me` | Profil pengguna saat ini |
| POST | `/auth/logout` | Keluar |
| GET, POST | `/accounts` | Daftar (dengan saldo) / buat rekening |
| PATCH, DELETE | `/accounts/:id` | Ubah/arsipkan / hapus rekening |
| GET | `/categories` | Daftar kategori |
| GET, POST | `/transactions` | Daftar (filter + paginasi) / buat transaksi |
| GET, PATCH | `/transactions/:id` | Detail / ubah (wajib `expected_version`) |
| POST | `/transactions/:id/void` | Batalkan transaksi |
| GET | `/dashboard?period=month` | Ringkasan dashboard (`today`, `week`, `month`, `year`, `custom&from&to`) |

Endpoint `/budgets`, `/savings`, `/debts`, `/reports`, `/ai`, `/sync` akan ditambahkan pada phase masing-masing.

## Struktur

```
supabase/migrations/   skema, RLS, fungsi atomic, view saldo
supabase/tests/        tes ledger (SQL)
src/app/api/v1/        REST API
src/app/(app)/         dashboard, transaksi, rekening
src/app/(auth)/        masuk & daftar
src/lib/               validasi Zod, periode Jakarta, format uang, helper API
src/components/        UI reusable, form transaksi, AppShell
tests/                 unit test (vitest)
```

## Roadmap

- [x] Phase 1: setup, autentikasi, database
- [x] Phase 2: rekening, kategori, transaksi, transfer, saldo
- [~] Phase 3: dashboard (inti selesai; ringkasan anggaran, tabungan, utang menunggu phase 5)
- [ ] Phase 4: SQLite, offline mode, outbox, realtime (butuh aplikasi Android/Expo)
- [ ] Phase 5: anggaran, target tabungan, utang & piutang
- [ ] Phase 6: laporan PDF & Excel
- [ ] Phase 7: AI Financial Assistant (OpenAI via server, data minimum)
- [ ] Phase 8: audit keamanan, optimasi, deployment

Belum ada: unggah foto struk dan transaksi berulang (tabel `attachments` dan `recurring_transactions` sudah disiapkan di skema), halaman Pengaturan, pengelolaan kategori kustom.

## Keamanan

- RLS aktif di semua tabel; kebijakan berbasis `user_id = auth.uid()`
- Kunci rahasia (service role, OpenAI) tidak pernah memakai awalan `NEXT_PUBLIC_`
- Header keamanan (HSTS, X-Frame-Options, dll.) diatur di `next.config.mjs`
- Aktifkan backup otomatis di Supabase (Database > Backups) dan gunakan HTTPS saat deploy (mis. Vercel)

## Batasan yang perlu diketahui

- Nominal `BIGINT` dibaca sebagai angka JavaScript; aman sampai ±9 kuadriliun rupiah (batas input dibatasi 10 triliun)
- Kategori default dibuat per pengguna; belum ada UI untuk menambah/mengubah kategori
