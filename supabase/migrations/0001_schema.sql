-- =====================================================================
-- KELOLA DUIT GWH — Migration 0001: skema inti
-- Prinsip: saldo TIDAK disimpan, selalu dihitung dari saldo awal + mutasi valid.
-- Semua penulisan transaksi lewat fungsi SECURITY DEFINER (atomic, cek kepemilikan).
-- =====================================================================

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  currency    text not null default 'IDR',
  timezone    text not null default 'Asia/Jakarta',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. accounts (rekening)
-- ---------------------------------------------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 80),
  type            text not null check (type in ('bank','ewallet','cash','other')),
  initial_balance bigint not null default 0,
  icon            text not null default 'wallet',
  color           text not null default '#16A36A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_archived     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index accounts_user_idx on public.accounts(user_id);
create unique index accounts_user_name_uq on public.accounts(user_id, lower(btrim(name)));
create trigger accounts_updated before update on public.accounts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. categories
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  type        text not null check (type in ('income','expense')),
  icon        text not null default 'tag',
  color       text not null default '#64748B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_default  boolean not null default false,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index categories_user_idx on public.categories(user_id, type);
create unique index categories_user_name_uq on public.categories(user_id, type, lower(btrim(name)));
create trigger categories_updated before update on public.categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. transactions (header) & 5. transaction_entries (mutasi per rekening)
--    income   : 1 entri  (+amount)
--    expense  : 1 entri  (-amount)
--    transfer : 2 entri  (-amount di asal, +amount di tujuan) -> net 0
-- ---------------------------------------------------------------------
create table public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  type            text not null check (type in ('income','expense','transfer')),
  amount          bigint not null check (amount > 0),
  category_id     uuid references public.categories(id) on delete no action,
  description     text check (description is null or char_length(description) <= 500),
  occurred_at     timestamptz not null default now(),
  status          text not null default 'posted' check (status in ('posted','void')),
  voided_at       timestamptz,
  void_reason     text check (void_reason is null or char_length(void_reason) <= 300),
  version         integer not null default 1,
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) <= 100),
  recurring_id    uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint transfer_has_no_category check (type <> 'transfer' or category_id is null),
  constraint void_consistency check ((status = 'void') = (voided_at is not null))
);
create unique index transactions_idem_uq on public.transactions(user_id, idempotency_key)
  where idempotency_key is not null;
create index transactions_user_date_idx on public.transactions(user_id, occurred_at desc);
create index transactions_user_status_type_idx on public.transactions(user_id, status, type, occurred_at);
create index transactions_category_idx on public.transactions(category_id);
create index transactions_desc_idx on public.transactions using gin (to_tsvector('simple', coalesce(description, '')));
create trigger transactions_updated before update on public.transactions
  for each row execute function public.set_updated_at();

create table public.transaction_entries (
  id             uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  account_id     uuid not null references public.accounts(id) on delete no action, -- rekening ber-transaksi tidak bisa dihapus
  amount         bigint not null check (amount <> 0),                              -- bertanda: + masuk, - keluar
  created_at     timestamptz not null default now()
);
create index entries_tx_idx on public.transaction_entries(transaction_id);
create index entries_account_idx on public.transaction_entries(account_id);
create index entries_user_idx on public.transaction_entries(user_id);

-- ---------------------------------------------------------------------
-- 6. budgets
-- ---------------------------------------------------------------------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  month       date not null check (month = date_trunc('month', month)::date),
  amount      bigint not null check (amount >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, category_id, month)
);
create trigger budgets_updated before update on public.budgets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 7. savings_goals & 8. savings_contributions (logika di Phase 5)
-- ---------------------------------------------------------------------
create table public.savings_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 80),
  target_amount bigint not null check (target_amount > 0),
  target_date   date,
  is_archived   boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger savings_goals_updated before update on public.savings_goals
  for each row execute function public.set_updated_at();

create table public.savings_contributions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  goal_id        uuid not null references public.savings_goals(id) on delete cascade,
  amount         bigint not null check (amount <> 0),
  contributed_at date not null default current_date,
  note           text,
  created_at     timestamptz not null default now()
);
create index savings_contrib_goal_idx on public.savings_contributions(goal_id);

-- ---------------------------------------------------------------------
-- 9. debts & 10. debt_payments (logika di Phase 5)
-- ---------------------------------------------------------------------
create table public.debts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind             text not null check (kind in ('debt','receivable')),
  person_name      text not null check (char_length(btrim(person_name)) between 1 and 80),
  principal        bigint not null check (principal > 0),
  transaction_date date not null default current_date,
  due_date         date,
  note             text,
  status           text not null default 'open' check (status in ('open','partial','paid')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index debts_user_idx on public.debts(user_id, status);
create trigger debts_updated before update on public.debts
  for each row execute function public.set_updated_at();

create table public.debt_payments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  debt_id        uuid not null references public.debts(id) on delete cascade,
  account_id     uuid not null references public.accounts(id) on delete no action,
  amount         bigint not null check (amount > 0),
  paid_at        timestamptz not null default now(),
  note           text,
  transaction_id uuid references public.transactions(id) on delete no action,
  created_at     timestamptz not null default now()
);
create index debt_payments_debt_idx on public.debt_payments(debt_id);

-- ---------------------------------------------------------------------
-- 11. attachments, 12. recurring_transactions, 13. ai_analyses, 14. sync_metadata
-- ---------------------------------------------------------------------
create table public.attachments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  storage_path   text not null,
  file_name      text not null,
  mime_type      text not null,
  size_bytes     bigint not null check (size_bytes >= 0),
  created_at     timestamptz not null default now()
);
create index attachments_tx_idx on public.attachments(transaction_id);

create table public.recurring_transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  type          text not null check (type in ('income','expense','transfer')),
  amount        bigint not null check (amount > 0),
  category_id   uuid references public.categories(id) on delete set null,
  account_id    uuid not null references public.accounts(id) on delete no action,
  to_account_id uuid references public.accounts(id) on delete no action,
  description   text,
  frequency     text not null check (frequency in ('daily','weekly','monthly','yearly')),
  next_run      date not null,
  end_date      date,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger recurring_updated before update on public.recurring_transactions
  for each row execute function public.set_updated_at();
alter table public.transactions
  add constraint transactions_recurring_fk foreign key (recurring_id)
  references public.recurring_transactions(id) on delete set null;

create table public.ai_analyses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  period_start   date,
  period_end     date,
  input_summary  jsonb,
  response       text,
  created_at     timestamptz not null default now()
);

create table public.sync_metadata (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  device_id      text not null,
  last_synced_at timestamptz,
  cursor         text,
  unique (user_id, device_id)
);

-- Jejak audit transaksi (tambahan di luar 14 tabel inti)
create table public.audit_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  entity     text not null,
  entity_id  uuid not null,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log(entity, entity_id, created_at);
create index audit_log_user_idx on public.audit_log(user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Trigger audit & proteksi ledger
-- ---------------------------------------------------------------------
create or replace function public.audit_transaction()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into audit_log(user_id, entity, entity_id, action, new_data)
    values (new.user_id, 'transaction', new.id, 'create', to_jsonb(new));
  else
    insert into audit_log(user_id, entity, entity_id, action, old_data, new_data)
    values (new.user_id, 'transaction', new.id,
            case when new.status = 'void' and old.status <> 'void' then 'void' else 'update' end,
            to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end $$;
create trigger transactions_audit after insert or update on public.transactions
  for each row execute function public.audit_transaction();

create or replace function public.forbid_transaction_delete()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() > 1 then
    return old; -- penghapusan berantai (mis. akun pengguna dihapus) diizinkan
  end if;
  raise exception 'Transaksi tidak boleh dihapus permanen; gunakan void.' using errcode = 'KD422';
end $$;
create trigger transactions_no_delete before delete on public.transactions
  for each row execute function public.forbid_transaction_delete();

-- ---------------------------------------------------------------------
-- Profil + kategori default untuk pengguna baru
-- ---------------------------------------------------------------------
create or replace function public.seed_default_categories(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into categories (user_id, name, type, icon, color, is_default)
  select p_user, v.name, v.type, v.icon, v.color, true
  from (values
    ('Gaji',          'income',  'briefcase',      '#16A36A'),
    ('Bonus',         'income',  'gift',           '#22B07D'),
    ('Usaha',         'income',  'store',          '#0E8F5C'),
    ('Investasi',     'income',  'trending-up',    '#2F9E8F'),
    ('Hadiah',        'income',  'party-popper',   '#5BBF9A'),
    ('Pemasukan Lain','income',  'circle-plus',    '#7FCDB0'),
    ('Makanan',       'expense', 'utensils',       '#E05252'),
    ('Transportasi',  'expense', 'bus',            '#E59B36'),
    ('Belanja',       'expense', 'shopping-bag',   '#C94F7C'),
    ('Hiburan',       'expense', 'clapperboard',   '#8B5CF6'),
    ('Tagihan',       'expense', 'receipt',        '#3B82F6'),
    ('Kesehatan',     'expense', 'heart-pulse',    '#EF6B6B'),
    ('Pendidikan',    'expense', 'graduation-cap', '#0EA5E9'),
    ('Rumah',         'expense', 'house',          '#A16207'),
    ('Donasi',        'expense', 'hand-heart',     '#DB7093'),
    ('Pengeluaran Lain','expense','circle-minus',  '#64748B')
  ) as v(name, type, icon, color)
  on conflict do nothing;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  perform public.seed_default_categories(new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill untuk pengguna yang sudah ada sebelum migration ini
insert into public.profiles (id, full_name)
select u.id, split_part(u.email, '@', 1) from auth.users u
on conflict (id) do nothing;
select public.seed_default_categories(p.id) from public.profiles p;
