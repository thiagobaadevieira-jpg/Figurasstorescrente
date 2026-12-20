alter table colae.integration_settings drop constraint integration_settings_provider_check,
 add constraint integration_settings_provider_check check (provider in ('kiwify','cakto') or provider ~ '^prod-[0-9a-f]{8}$');
create unique index unique_kiwify_product on colae.integration_settings(product) where provider<>'cakto' and product<>'';
create or replace function colae.write_integration(p text, t text, prod text, enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare k uuid;
begin
  if (p not in ('kiwify','cakto') and not exists(select 1 from colae.products where id=p)) or length(prod)>200 or (p<>'cakto' and prod='')
    or length(t)>1024 then raise exception 'Invalid integration'; end if;
  select secret_id into k from colae.integration_settings where provider=p for update;
  if k is null then
    if coalesce(t,'')='' then raise exception 'Missing token'; end if;
    k := vault.create_secret(t);
    insert into colae.integration_settings values (p,k,prod,enabled);
  else
    if coalesce(t,'')<>'' then perform vault.update_secret(k,t); end if;
    update colae.integration_settings set product=prod, active=enabled where provider=p;
  end if;
end $$;

alter table colae.kiwify_receipts add column scope text not null default 'kiwify';
create function colae.log_product_receipt(p text, code integer, reason text) returns void
language sql security definer set search_path='' as $$
 insert into colae.kiwify_receipts(slot,status,outcome,scope)
 select nextval('colae.kiwify_receipt_seq') % 100,code,reason,p where exists(select 1 from colae.products where id=p)
 on conflict(slot) do update set received_at=excluded.received_at,status=excluded.status,outcome=excluded.outcome,scope=excluded.scope
$$;
revoke all on function colae.log_product_receipt(text,integer,text) from public,anon,authenticated;
grant execute on function colae.log_product_receipt(text,integer,text) to colae_app;
create or replace function colae.record_kiwify_receipt(code integer, reason text)
returns void language sql security definer set search_path='' as $$
 insert into colae.kiwify_receipts(slot,status,outcome)
 values(nextval('colae.kiwify_receipt_seq') % 100,code,reason)
 on conflict(slot) do update set received_at=excluded.received_at,status=excluded.status,outcome=excluded.outcome,scope='kiwify'
$$;
