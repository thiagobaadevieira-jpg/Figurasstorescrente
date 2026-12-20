create table colae.media_tickets (
 digest text primary key, filename text not null check(filename ~ '^[a-zA-Z0-9_-]+[.](png|jpg|jpeg|webp|avif)$'),
 expires_at timestamptz not null default now()+interval '45 seconds'
);
create index media_ticket_expiry on colae.media_tickets(expires_at);
alter table colae.media_tickets enable row level security;
revoke all on colae.media_tickets from public,anon,authenticated;
grant insert,select,delete on colae.media_tickets to colae_app;
create policy backend_media_tickets on colae.media_tickets for all to colae_app using(true) with check(true);
create function public.colae_consume_media_ticket(ticket_hash text) returns text language sql security definer set search_path='' as $$
 delete from colae.media_tickets where digest=ticket_hash and expires_at>now() returning filename;
$$;
revoke all on function public.colae_consume_media_ticket(text) from public,anon,authenticated;
grant execute on function public.colae_consume_media_ticket(text) to service_role;
alter table colae.pack_png alter column content drop not null;
alter table colae.pack_png add column storage_file text unique;
alter table colae.pack_png add constraint pack_has_original check(content is not null or storage_file is not null);
alter table colae.thumbnails drop constraint thumbnails_filename_fkey;
notify pgrst, 'reload schema';
create function colae.queue_pack_original() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.storage_file is not null then
  insert into colae.pending_media_deletions(filename) values(old.storage_file) on conflict do nothing;
 end if;
 return old;
end $$;
revoke all on function colae.queue_pack_original() from public,anon,authenticated;
create trigger queue_pack_original after delete on colae.pack_png for each row execute function colae.queue_pack_original();
