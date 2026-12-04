-- Jalankan di Supabase SQL Editor / psql sebagai role postgres.
-- Seluruh skrip di-ROLLBACK, jadi tidak meninggalkan data.
begin;

do $$
declare
  uid  uuid := gen_random_uuid();
  a_bca uuid; a_cash uuid;
  c_in uuid; c_out uuid;
  tx1 public.transactions; tx2 public.transactions; tx3 public.transactions; tx_dup public.transactions;
  bal_bca bigint; bal_cash bigint; s jsonb;
begin
  insert into auth.users (id, email) values (uid, 'test+' || uid || '@example.com');
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);

  insert into accounts (user_id, name, type, initial_balance) values (uid, 'BCA', 'bank', 1000000) returning id into a_bca;
  insert into accounts (user_id, name, type, initial_balance) values (uid, 'Tunai', 'cash', 200000) returning id into a_cash;
  select id into c_in  from categories where user_id = uid and type = 'income'  limit 1;
  select id into c_out from categories where user_id = uid and type = 'expense' limit 1;
  assert c_in is not null and c_out is not null, 'kategori default harus ter-seed';

  tx1 := create_transaction('income',  500000, a_bca, null, c_in,  'Gaji', now(), gen_random_uuid(), 'k1');
  tx2 := create_transaction('expense', 150000, a_bca, null, c_out, 'Makan', now(), gen_random_uuid(), 'k2');
  tx3 := create_transaction('transfer', 300000, a_bca, a_cash, null, 'Tarik tunai', now(), gen_random_uuid(), 'k3');

  -- idempotensi
  tx_dup := create_transaction('income', 500000, a_bca, null, c_in, 'Gaji', now(), gen_random_uuid(), 'k1');
  assert tx_dup.id = tx1.id, 'idempotency_key harus mengembalikan transaksi yang sama';

  select current_balance into bal_bca  from account_balances where account_id = a_bca;
  select current_balance into bal_cash from account_balances where account_id = a_cash;
  assert bal_bca  = 1000000 + 500000 - 150000 - 300000, 'saldo BCA salah: ' || bal_bca;
  assert bal_cash = 200000 + 300000, 'saldo Tunai salah: ' || bal_cash;

  -- transfer tidak masuk pemasukan/pengeluaran
  s := dashboard_summary(now() - interval '1 day', now() + interval '1 day');
  assert (s->>'income')::bigint  = 500000, 'pemasukan salah';
  assert (s->>'expense')::bigint = 150000, 'pengeluaran salah (transfer tidak boleh terhitung)';
  assert (s->>'total_balance')::bigint = 1000000 + 200000 + 500000 - 150000, 'total saldo salah';

  -- void
  perform void_transaction(tx2.id, tx2.version, 'salah input');
  select current_balance into bal_bca from account_balances where account_id = a_bca;
  assert bal_bca = 1000000 + 500000 - 300000, 'void harus mengembalikan saldo';

  -- konflik versi
  begin
    perform update_transaction(tx1.id, 99, 'income', 1, a_bca, null, c_in, 'x', now());
    raise exception 'seharusnya gagal';
  exception when sqlstate 'KD409' then null; end;

  -- transfer ke rekening sama ditolak
  begin
    perform create_transaction('transfer', 1000, a_bca, a_bca);
    raise exception 'seharusnya gagal';
  exception when sqlstate 'KD422' then null; end;

  -- kategori tidak cocok jenis ditolak
  begin
    perform create_transaction('income', 1000, a_bca, null, c_out);
    raise exception 'seharusnya gagal';
  exception when sqlstate 'KD422' then null; end;

  -- rekening ber-transaksi tidak bisa dihapus
  begin
    delete from accounts where id = a_bca;
    raise exception 'seharusnya gagal';
  exception when foreign_key_violation then null; end;

  -- ledger konsisten
  assert (select count(*) from ledger_discrepancies where user_id = uid) = 0, 'ledger tidak konsisten';

  raise notice 'SEMUA TES LEDGER LULUS';
end $$;

rollback;
