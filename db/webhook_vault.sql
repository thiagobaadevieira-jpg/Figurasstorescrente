create table colae.integration_settings (
  provider text primary key check (provider in ('kiwify','cakto')),
  secret_id uuid not null unique references vault.secrets(id),
  product text not null, active boolean not null
);
alter table colae.integration_settings enable row level security;
revoke all on colae.integration_settings from public, anon, authenticated, colae_app;
create function colae.read_integration(p text)
returns table(token text, product text, active boolean)
language sql security definer set search_path = '' as $$
  select s.decrypted_secret, i.product, i.active from colae.integration_settings i
  join vault.decrypted_secrets s on s.id=i.secret_id where i.provider=p
$$;
create function colae.write_integration(p text, t text, prod text, enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare k uuid;
begin
  if p not in ('kiwify','cakto') or length(prod)>200 or (p='kiwify' and prod='')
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
revoke all on function colae.read_integration(text),colae.write_integration(text,text,text,boolean) from public,anon,authenticated;
grant execute on function colae.read_integration(text),colae.write_integration(text,text,text,boolean) to colae_app;
