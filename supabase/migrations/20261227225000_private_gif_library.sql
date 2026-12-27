create table colae.gif_library (
 id integer generated always as identity primary key,
 product_id text not null references colae.products(id) on delete restrict,
 name text not null check(length(name) between 1 and 160),
 filename text not null unique check(filename ~ '^gif-[a-f0-9]{40}[.]gif$'),
 checksum text not null,
 preview bytea not null check(octet_length(preview) between 1 and 524288),
 created_at timestamptz not null default now(),
 unique(product_id,checksum)
);
create index gif_library_page on colae.gif_library(product_id,id desc);
alter table colae.gif_library enable row level security;
revoke all on colae.gif_library from public, anon, authenticated;
grant select,insert,delete on colae.gif_library to colae_app;
grant usage on sequence colae.gif_library_id_seq to colae_app;
create policy server_access on colae.gif_library for all to colae_app using(true) with check(true);
alter table colae.media_tickets drop constraint media_tickets_filename_check,
 add constraint media_tickets_filename_check check(filename ~ '^[a-zA-Z0-9_-]+[.](png|jpg|jpeg|webp|avif)$' or filename ~ '^gif-[a-f0-9]{40}[.]gif$');