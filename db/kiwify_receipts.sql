create table colae.kiwify_receipts (
  slot smallint primary key check(slot between 0 and 99),
  received_at timestamptz not null default clock_timestamp(),
  status smallint not null,
  outcome text not null check(length(outcome)<=120)
);
alter table colae.kiwify_receipts enable row level security;
revoke all on colae.kiwify_receipts from public, anon, authenticated, colae_app;
create sequence colae.kiwify_receipt_seq;
create function colae.record_kiwify_receipt(code integer, reason text)
returns void language sql security definer set search_path='' as $$
 insert into colae.kiwify_receipts(slot,status,outcome)
 values(nextval('colae.kiwify_receipt_seq') % 100,code,reason)
 on conflict(slot) do update set received_at=excluded.received_at,status=excluded.status,outcome=excluded.outcome
$$;
revoke all on function colae.record_kiwify_receipt(integer,text) from public,anon,authenticated;
grant execute on function colae.record_kiwify_receipt(integer,text) to colae_app;
grant select on colae.kiwify_receipts to colae_app;
create policy read_receipts on colae.kiwify_receipts for select to colae_app using(true);
