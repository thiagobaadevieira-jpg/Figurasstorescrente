create table colae.pack_png (
 id uuid primary key default gen_random_uuid(),
 product_id text not null references colae.products(id) on delete cascade,
 name text not null, content bytea not null check(octet_length(content) between 1 and 4194304),
 thumb bytea not null, created_at timestamptz not null default now(),
 unique(product_id,name)
);
alter table colae.pack_png enable row level security;
revoke all on colae.pack_png from public,anon,authenticated;
grant select,insert,delete on colae.pack_png to colae_app;
create policy pack_backend on colae.pack_png for all to colae_app using(true) with check(true);
