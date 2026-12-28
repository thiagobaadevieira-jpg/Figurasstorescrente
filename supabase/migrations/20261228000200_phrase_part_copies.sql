create table colae.phrase_part_copies (
  client_id text not null references colae.clients(id) on delete cascade,
  phrase_id integer not null references colae.phrases(id) on delete cascade,
  part smallint not null check (part between 0 and 20),
  copied_at timestamptz not null default now(),
  primary key(client_id,phrase_id,part)
);
create index phrase_part_by_phrase on colae.phrase_part_copies(phrase_id);
alter table colae.phrase_part_copies enable row level security;
revoke all on colae.phrase_part_copies from public,anon,authenticated;
grant select,insert on colae.phrase_part_copies to colae_app;
create policy server_access on colae.phrase_part_copies for all to colae_app using (true) with check(true);
