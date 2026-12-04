-- =====================================================================
-- KELOLA DUIT GWH — Migration 0002: RLS, fungsi transaksi atomic, view saldo
-- Kode error khusus:  KD422 = validasi bisnis gagal,  KD409 = konflik versi
-- =====================================================================

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles               enable row level security;
alter table public.accounts               enable row level security;
alter table public.categories             enable row level security;
alter table public.transactions           enable row level security;
alter table public.transaction_entries    enable row level security;
alter table public.budgets                enable row level security;
alter table public.savings_goals          enable row level security;
alter table public.savings_contributions  enable row level security;
alter table public.debts                  enable row level security;
alter table public.debt_payments          enable row level security;
alter table public.attachments            enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.ai_analyses            enable row level security;
alter table public.sync_metadata          enable row level security;
alter table public.audit_log              enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- CRUD penuh milik sendiri: accounts, categories, budgets, savings_goals, debts, attachments, recurring, sync
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','budgets','savings_goals','debts',
                           'attachments','recurring_transactions','sync_metadata']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', t||'_delete', t);
  end loop;
  -- Hanya baca: penulisan lewat fungsi server (ledger) atau service role
  foreach t in array array['transactions','transaction_entries','savings_contributions',
                           'debt_payments','ai_analyses','audit_log']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t||'_select', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Helper internal (tidak bisa dipanggil klien)
-- ---------------------------------------------------------------------
create or replace function public._validate_tx_inputs(
  p_uid uuid, p_type text, p_amount bigint,
  p_account_id uuid, p_to_account_id uuid, p_category_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_type not in ('income','expense','transfer') then
    raise exception 'Jenis transaksi tidak valid' using errcode = 'KD422';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal harus lebih dari 0' using errcode = 'KD422';
  end if;
  if not exists (select 1 from accounts where id = p_account_id and user_id = p_uid and not is_archived) then
    raise exception 'Rekening tidak ditemukan atau sudah diarsipkan' using errcode = 'KD422';
  end if;

  if p_type = 'transfer' then
    if p_to_account_id is null then
      raise exception 'Rekening tujuan wajib diisi' using errcode = 'KD422';
    end if;
    if p_to_account_id = p_account_id then
      raise exception 'Rekening asal dan tujuan tidak boleh sama' using errcode = 'KD422';
    end if;
    if not exists (select 1 from accounts where id = p_to_account_id and user_id = p_uid and not is_archived) then
      raise exception 'Rekening tujuan tidak ditemukan atau sudah diarsipkan' using errcode = 'KD422';
    end if;
  else
    if p_category_id is null then
      raise exception 'Kategori wajib diisi' using errcode = 'KD422';
    end if;
    if not exists (select 1 from categories
                   where id = p_category_id and user_id = p_uid and type = p_type and not is_archived) then
      raise exception 'Kategori tidak sesuai dengan jenis transaksi' using errcode = 'KD422';
    end if;
  end if;
end $$;

create or replace function public._write_entries(
  p_tx uuid, p_uid uuid, p_type text, p_amount bigint, p_account_id uuid, p_to_account_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_type = 'income' then
    insert into transaction_entries(transaction_id, user_id, account_id, amount)
    values (p_tx, p_uid, p_account_id, p_amount);
  elsif p_type = 'expense' then
    insert into transaction_entries(transaction_id, user_id, account_id, amount)
    values (p_tx, p_uid, p_account_id, -p_amount);
  else
    insert into transaction_entries(transaction_id, user_id, account_id, amount)
    values (p_tx, p_uid, p_account_id, -p_amount),
           (p_tx, p_uid, p_to_account_id, p_amount);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- RPC: create_transaction (idempoten berdasarkan id dan idempotency_key)
-- ---------------------------------------------------------------------
create or replace function public.create_transaction(
  p_type            text,
  p_amount          bigint,
  p_account_id      uuid,
  p_to_account_id   uuid        default null,
  p_category_id     uuid        default null,
  p_description     text        default null,
  p_occurred_at     timestamptz default now(),
  p_id              uuid        default gen_random_uuid(),
  p_idempotency_key text        default null)
returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tx  public.transactions;
begin
  if v_uid is null then
    raise exception 'Tidak terautentikasi' using errcode = '28000';
  end if;

  -- Idempotensi: permintaan ulang mengembalikan transaksi yang sama
  select * into v_tx from transactions where id = p_id and user_id = v_uid;
  if found then return v_tx; end if;
  if p_idempotency_key is not null then
    select * into v_tx from transactions where user_id = v_uid and idempotency_key = p_idempotency_key;
    if found then return v_tx; end if;
  end if;

  perform public._validate_tx_inputs(v_uid, p_type, p_amount, p_account_id, p_to_account_id, p_category_id);

  begin
    insert into transactions (id, user_id, type, amount, category_id, description, occurred_at, idempotency_key)
    values (p_id, v_uid, p_type, p_amount,
            case when p_type = 'transfer' then null else p_category_id end,
            nullif(btrim(p_description), ''), coalesce(p_occurred_at, now()), p_idempotency_key)
    returning * into v_tx;
  exception when unique_violation then
    -- balapan dua permintaan dengan kunci sama
    select * into v_tx from transactions
     where user_id = v_uid and (id = p_id or idempotency_key = p_idempotency_key);
    if found then return v_tx; end if;
    raise;
  end;

  perform public._write_entries(v_tx.id, v_uid, p_type, p_amount, p_account_id, p_to_account_id);
  return v_tx;
end $$;

-- ---------------------------------------------------------------------
-- RPC: update_transaction (optimistic locking dengan version)
-- ---------------------------------------------------------------------
create or replace function public.update_transaction(
  p_id               uuid,
  p_expected_version integer,
  p_type             text,
  p_amount           bigint,
  p_account_id       uuid,
  p_to_account_id    uuid        default null,
  p_category_id      uuid        default null,
  p_description      text        default null,
  p_occurred_at      timestamptz default now())
returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tx  public.transactions;
begin
  if v_uid is null then
    raise exception 'Tidak terautentikasi' using errcode = '28000';
  end if;

  select * into v_tx from transactions where id = p_id and user_id = v_uid for update;
  if not found then
    raise exception 'Transaksi tidak ditemukan' using errcode = 'KD422';
  end if;
  if v_tx.status = 'void' then
    raise exception 'Transaksi yang sudah dibatalkan tidak bisa diubah' using errcode = 'KD422';
  end if;
  if v_tx.version <> p_expected_version then
    raise exception 'Transaksi sudah diubah di perangkat lain. Muat ulang lalu coba lagi.' using errcode = 'KD409';
  end if;

  perform public._validate_tx_inputs(v_uid, p_type, p_amount, p_account_id, p_to_account_id, p_category_id);

  update transactions
     set type = p_type,
         amount = p_amount,
         category_id = case when p_type = 'transfer' then null else p_category_id end,
         description = nullif(btrim(p_description), ''),
         occurred_at = coalesce(p_occurred_at, occurred_at),
         version = version + 1
   where id = p_id
   returning * into v_tx;

  delete from transaction_entries where transaction_id = p_id;
  perform public._write_entries(p_id, v_uid, p_type, p_amount, p_account_id, p_to_account_id);
  return v_tx;
end $$;

-- ---------------------------------------------------------------------
-- RPC: void_transaction (mutasi dikecualikan dari saldo & laporan)
-- ---------------------------------------------------------------------
create or replace function public.void_transaction(
  p_id               uuid,
  p_expected_version integer default null,
  p_reason           text    default null)
returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tx  public.transactions;
begin
  if v_uid is null then
    raise exception 'Tidak terautentikasi' using errcode = '28000';
  end if;

  select * into v_tx from transactions where id = p_id and user_id = v_uid for update;
  if not found then
    raise exception 'Transaksi tidak ditemukan' using errcode = 'KD422';
  end if;
  if v_tx.status = 'void' then
    return v_tx; -- sudah dibatalkan, idempoten
  end if;
  if p_expected_version is not null and v_tx.version <> p_expected_version then
    raise exception 'Transaksi sudah diubah di perangkat lain. Muat ulang lalu coba lagi.' using errcode = 'KD409';
  end if;

  update transactions
     set status = 'void', voided_at = now(), void_reason = nullif(btrim(p_reason), ''), version = version + 1
   where id = p_id
   returning * into v_tx;
  return v_tx;
end $$;

-- ---------------------------------------------------------------------
-- View saldo & rekonsiliasi
-- ---------------------------------------------------------------------
create or replace view public.account_balances with (security_invoker = true) as
select a.id as account_id, a.user_id, a.name, a.type, a.icon, a.color,
       a.is_archived, a.initial_balance, a.created_at,
       (a.initial_balance + coalesce(sum(e.amount) filter (where t.status = 'posted'), 0))::bigint as current_balance
from public.accounts a
left join public.transaction_entries e on e.account_id = a.id
left join public.transactions t on t.id = e.transaction_id
group by a.id;

-- Baris di view ini = ada ketidakcocokan ledger. Harus selalu KOSONG.
create or replace view public.ledger_discrepancies with (security_invoker = true) as
select t.id as transaction_id, t.user_id, t.type, t.amount,
       coalesce(sum(e.amount), 0)::bigint as entries_sum, count(e.id) as entry_count
from public.transactions t
left join public.transaction_entries e on e.transaction_id = t.id
group by t.id
having case t.type
         when 'income'  then coalesce(sum(e.amount), 0) <> t.amount  or count(e.id) <> 1
         when 'expense' then coalesce(sum(e.amount), 0) <> -t.amount or count(e.id) <> 1
         else                coalesce(sum(e.amount), 0) <> 0         or count(e.id) <> 2
       end;

-- ---------------------------------------------------------------------
-- RPC: dashboard_summary (semua angka dari database; transfer tidak dihitung)
-- ---------------------------------------------------------------------
create or replace function public.dashboard_summary(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql stable security invoker set search_path = public as $$
  with tx as (
    select * from transactions
     where user_id = auth.uid() and status = 'posted'
       and occurred_at >= p_from and occurred_at < p_to
  )
  select jsonb_build_object(
    'total_balance', (select coalesce(sum(current_balance), 0) from account_balances where user_id = auth.uid() and not is_archived),
    'income',  (select coalesce(sum(amount), 0) from tx where type = 'income'),
    'expense', (select coalesce(sum(amount), 0) from tx where type = 'expense'),
    'net',     (select coalesce(sum(amount) filter (where type = 'income'), 0)
                     - coalesce(sum(amount) filter (where type = 'expense'), 0) from tx),
    'transaction_count', (select count(*) from tx),
    'daily', coalesce((
      select jsonb_agg(d order by d.date) from (
        select to_char((occurred_at at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD') as date,
               coalesce(sum(amount) filter (where type = 'income'), 0)  as income,
               coalesce(sum(amount) filter (where type = 'expense'), 0) as expense
          from tx where type in ('income','expense')
         group by 1
      ) d), '[]'::jsonb),
    'by_category', coalesce((
      select jsonb_agg(c order by c.total desc) from (
        select cat.id, cat.name, cat.color, sum(tx.amount) as total
          from tx join categories cat on cat.id = tx.category_id
         where tx.type = 'expense'
         group by cat.id, cat.name, cat.color
      ) c), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(r order by r.occurred_at desc) from (
        select t.id, t.type, t.amount, t.description, t.occurred_at,
               cat.name as category_name,
               (select string_agg(a.name, ' → ' order by e.amount)
                  from transaction_entries e join accounts a on a.id = e.account_id
                 where e.transaction_id = t.id) as account_name
          from transactions t left join categories cat on cat.id = t.category_id
         where t.user_id = auth.uid() and t.status = 'posted'
         order by t.occurred_at desc, t.created_at desc
         limit 8
      ) r), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------
-- Hak akses fungsi: hanya pengguna login yang boleh memanggil RPC publik
-- ---------------------------------------------------------------------
revoke all on function public._validate_tx_inputs(uuid,text,bigint,uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public._write_entries(uuid,uuid,text,bigint,uuid,uuid) from public, anon, authenticated;
revoke all on function public.seed_default_categories(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.audit_transaction() from public, anon, authenticated;

revoke all on function public.create_transaction(text,bigint,uuid,uuid,uuid,text,timestamptz,uuid,text) from public, anon;
revoke all on function public.update_transaction(uuid,integer,text,bigint,uuid,uuid,uuid,text,timestamptz) from public, anon;
revoke all on function public.void_transaction(uuid,integer,text) from public, anon;
revoke all on function public.dashboard_summary(timestamptz,timestamptz) from public, anon;
grant execute on function public.create_transaction(text,bigint,uuid,uuid,uuid,text,timestamptz,uuid,text) to authenticated;
grant execute on function public.update_transaction(uuid,integer,text,bigint,uuid,uuid,uuid,text,timestamptz) to authenticated;
grant execute on function public.void_transaction(uuid,integer,text) to authenticated;
grant execute on function public.dashboard_summary(timestamptz,timestamptz) to authenticated;

revoke all on public.account_balances, public.ledger_discrepancies from anon;
grant select on public.account_balances, public.ledger_discrepancies to authenticated;
