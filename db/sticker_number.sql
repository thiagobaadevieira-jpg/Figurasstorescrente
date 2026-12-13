create sequence colae.sticker_number_seq as bigint minvalue 100 start with 100 increment by 1 cache 1 no cycle;
revoke all on sequence colae.sticker_number_seq from public,anon,authenticated,colae_app;
grant usage on sequence colae.sticker_number_seq to colae_app;
comment on sequence colae.sticker_number_seq is 'Identificador permanente das figurinhas. Nunca reiniciar após exclusões.';