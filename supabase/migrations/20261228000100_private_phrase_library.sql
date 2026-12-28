create table colae.phrases (
 id integer generated always as identity primary key,
 product_id text not null references colae.products(id) on delete restrict,
 body text not null check(length(btrim(body)) between 1 and 4000)
);
create index phrases_page on colae.phrases(product_id,id desc);
create table colae.phrase_copies (
 client_id text not null references colae.clients(id) on delete cascade,
 phrase_id integer not null references colae.phrases(id) on delete cascade,
 copied_at timestamptz not null default now(),
 primary key(client_id,phrase_id)
);
create index phrase_copies_item on colae.phrase_copies(phrase_id);
alter table colae.phrases enable row level security;
alter table colae.phrase_copies enable row level security;
create policy server_access on colae.phrases for all to colae_app using (true) with check(true);
create policy server_access on colae.phrase_copies for all to colae_app using (true) with check(true);
revoke all on colae.phrases,colae.phrase_copies from public,anon,authenticated;
grant select,insert,update,delete on colae.phrases to colae_app;
grant select,insert on colae.phrase_copies to colae_app;
grant usage on sequence colae.phrases_id_seq to colae_app;