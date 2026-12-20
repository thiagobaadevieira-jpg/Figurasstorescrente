alter table colae.pending_media_deletions enable row level security;
create policy media_queue_backend on colae.pending_media_deletions for all to colae_app using(true) with check(true);
create table colae.client_sessions(
 digest text primary key, client_id text not null references colae.clients(id) on delete cascade,
 expires_at timestamptz not null
);
create index client_sessions_client on colae.client_sessions(client_id);
create index client_sessions_expiry on colae.client_sessions(expires_at);
create table colae.login_windows(
 fingerprint text primary key, hits int not null, started timestamptz not null
);
create table colae.thumbnails(
 filename text primary key references colae.preview_media_cache(filename) on delete cascade,
 content bytea not null
);
alter table colae.client_sessions enable row level security;
alter table colae.login_windows enable row level security;
alter table colae.thumbnails enable row level security;
revoke all on colae.client_sessions,colae.login_windows,colae.thumbnails from public,anon,authenticated;
grant select,insert,delete on colae.client_sessions,colae.thumbnails to colae_app;
grant select,insert,update,delete on colae.login_windows to colae_app;
create policy backend_sessions on colae.client_sessions for all to colae_app using(true) with check(true);
create policy backend_login_windows on colae.login_windows for all to colae_app using(true) with check(true);
create policy backend_thumbnails on colae.thumbnails for all to colae_app using(true) with check(true);
create function colae.revoke_client_sessions() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.data->>'authorized') is distinct from 'true' or new.email is distinct from old.email then
   delete from colae.client_sessions where client_id=new.id;
 end if;
 return new;
end $$;
revoke all on function colae.revoke_client_sessions() from public,anon,authenticated;
create trigger revoke_client_sessions after update on colae.clients for each row execute function colae.revoke_client_sessions();
create index webhook_product_order on colae.webhook_events ((data->>'productId'),(data->>'orderId'));
create index webhook_product_email on colae.webhook_events ((data->>'productId'),(data->>'email'));
create index pack_files_order on colae.pack_png(product_id,created_at,id);
create index sticker_media_filename on colae.stickers ((data->>'filename'));
