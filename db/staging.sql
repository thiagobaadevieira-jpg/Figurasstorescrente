create function colae.is_live_admin(uid uuid,sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from colae.admin_roles a join auth.sessions s on s.user_id=a.user_id where a.user_id=uid and s.id=sid and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function colae.is_live_admin(uuid,uuid) from public,anon,authenticated;
grant execute on function colae.is_live_admin(uuid,uuid) to colae_app;
create table colae.preview_media_cache (filename text primary key, content bytea not null check(octet_length(content)<=4194304));
alter table colae.preview_media_cache enable row level security;
revoke all on colae.preview_media_cache from public,anon,authenticated;
grant select,insert,delete on colae.preview_media_cache to colae_app;
create policy app_cache on colae.preview_media_cache for all to colae_app using(true) with check(true);