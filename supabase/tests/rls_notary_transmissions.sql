-- The sale file sent to the notary by a secure link (DECISIONS.md
-- 2026-12-10): read by the owner of the property (by column: never the hash
-- of the token nor who checked) and by the team; nothing for the other
-- seller, a buyer or a visitor; written by functions only. The link: a
-- token compared by its hash, nothing for a wrong, cut or expired one, only
-- the documents of the transmission. The plan with « notary_coordination »
-- (Sérénité) sends once the team checked; the other plans send directly;
-- only the team checks (audit_log). Fixtures in postal code 99982: the file
-- passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(73);
\ir _plan.psql

-- The plans and the right of the check (an empty database has no seed).
insert into plans (code, name, tagline, price_cents, description, features, position) values
  ('autonomie', 'Autonomie', 'Tous les outils pour vendre vous-même.', 0, 'Gratuit', '{}', 1),
  ('accompagne', 'Accompagné', 'Vous vendez. Nous vous accompagnons.', 99000, 'Accompagné', '{Conseiller}', 2),
  ('serenite', 'Sérénité', 'Nous pilotons avec vous.', 150000, 'Sérénité', '{Conseiller,Visites}', 3)
on conflict (code) do nothing;
insert into plan_entitlements (plan, feature) values ('serenite', 'notary_coordination')
on conflict do nothing;

-- seller_a: a property without paid plan (a), a property in Sérénité (s);
-- seller_b: a property without notary (b). Documents filed on each.
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '1 rue du Notaire', '99982', 'Actevile', 100, 5)
returning id as prop_a \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '2 rue du Notaire', '99982', 'Actevile', 60, 3)
returning id as prop_s \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'appartement', '3 rue du Notaire', '99982', 'Actevile', 40, 2)
returning id as prop_b \gset
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at)
values (:'prop_s', tests.uid('seller_a'), 'serenite', 150000, now());

create temporary table notary_docs (name text primary key, id uuid) on commit drop;
grant all on notary_docs to anon, authenticated;
with d as (
  insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes,
                         created_at, deleted_at)
  select x.prop, x.owner, x.type::document_type, x.title,
         x.prop::text || '/sale/' || gen_random_uuid()::text || '.pdf', 'application/pdf', 1000,
         now() - make_interval(mins => x.n), x.deleted
    from (values (1, 'a1', :'prop_a'::uuid, tests.uid('seller_a'), 'dpe', 'DPE', null::timestamptz),
                 (2, 'a2', :'prop_a'::uuid, tests.uid('seller_a'), 'erp', 'ERP', null),
                 (3, 'a3', :'prop_a'::uuid, tests.uid('seller_a'), 'titre_propriete', 'Titre', null),
                 (4, 'a_gone', :'prop_a'::uuid, tests.uid('seller_a'), 'plomb', 'Plomb', now()),
                 (5, 's1', :'prop_s'::uuid, tests.uid('seller_a'), 'dpe', 'DPE', null),
                 (6, 's2', :'prop_s'::uuid, tests.uid('seller_a'), 'carrez', 'Carrez', null),
                 (7, 'b1', :'prop_b'::uuid, tests.uid('seller_b'), 'dpe', 'DPE', null))
         as x(n, name, prop, owner, type, title, deleted)
  returning id, title, property_id, deleted_at, type
)
insert into notary_docs (name, id)
select case when d.property_id = :'prop_a' and d.deleted_at is not null then 'a_gone'
            when d.property_id = :'prop_a' and d.type = 'dpe' then 'a1'
            when d.property_id = :'prop_a' and d.type = 'erp' then 'a2'
            when d.property_id = :'prop_a' then 'a3'
            when d.property_id = :'prop_s' and d.type = 'dpe' then 's1'
            when d.property_id = :'prop_s' then 's2'
            else 'b1' end, d.id
  from d;
select id as a1 from notary_docs where name = 'a1' \gset
select id as a2 from notary_docs where name = 'a2' \gset
select id as a3 from notary_docs where name = 'a3' \gset
select id as a_gone from notary_docs where name = 'a_gone' \gset
select id as s1 from notary_docs where name = 's1' \gset
select id as s2 from notary_docs where name = 's2' \gset
select id as b1 from notary_docs where name = 'b1' \gset

-- The notaries of seller_a (none for seller_b).
insert into property_notaries (property_id, name, office, email, phone)
values (:'prop_a', 'Maître Claire Durand', 'Étude Durand', 'c.durand@notaires.test', '0123456789'),
       (:'prop_s', 'Maître Paul Martin', 'Office Martin', 'p.martin@notaires.test', '0123456780');
delete from notifications where type like 'notary.%'
   and profile_id in (tests.uid('admin'), tests.uid('seller_a'));

-- ===========================================================================
-- A plan without the check: the seller prepares and sends directly
-- ===========================================================================
\set who seller_a
\ir _as.psql
select throws_ok(format($$select notary_transmission_prepare(%L, array[%L]::uuid[])$$, :'prop_a', :'b1'),
                 '22023', null, 'seller_a: never a document of another property');
select throws_ok(format($$select notary_transmission_prepare(%L, array[%L]::uuid[])$$, :'prop_a', :'a_gone'),
                 '22023', null, 'seller_a: never a document removed');
select throws_ok(format($$select notary_transmission_prepare(%L, '{}'::uuid[])$$, :'prop_a'),
                 '22023', null, 'seller_a: never an empty selection');
select notary_transmission_prepare(:'prop_a', array[:'a2', :'a1']::uuid[]) as tr_a \gset
select is((select status || ':' || cardinality(document_ids) from notary_transmissions where id = :'tr_a'),
          'draft:2', 'seller_a: a preparation of two documents');
select is(notary_transmission_prepare(:'prop_a', array[:'a1', :'a2']::uuid[]), :'tr_a'::uuid,
          'seller_a: one preparation per property');
select throws_ok(format($$select notary_transmission_request_review(%L)$$, :'tr_a'),
                 '22023', null, 'seller_a: no check by the team without its right');
select throws_ok($$insert into notary_transmissions (property_id, created_by, document_ids)
                   values (gen_random_uuid(), auth.uid(), array[gen_random_uuid()])$$,
                 '42501', null, 'seller_a: never writes the table');
select throws_ok(format($$update notary_transmissions set status = 'checked' where id = %L$$, :'tr_a'),
                 '42501', null, 'seller_a: never changes a status by hand');

\set who seller_b
\ir _as.psql
select throws_ok(format($$select notary_transmission_prepare(%L, array[%L]::uuid[])$$, :'prop_a', :'a1'),
                 '42501', null, 'seller_b: never prepares for the property of seller_a');
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_a'),
                 '42501', null, 'seller_b: never sends the file of seller_a');
\set who buyer_c
\ir _as.psql
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_a'),
                 '42501', null, 'buyer_c: never sends a file');

\set who seller_a
\ir _as.psql
select notary_transmission_send(:'tr_a') as token_a \gset
select ok(:'token_a' ~ '^[A-Za-z0-9_-]{43}$', 'seller_a: the send gives the token of the link once');
select is((select status || '|' || notary_email || '|' || (expires_at - sent_at)::text
             from notary_transmissions where id = :'tr_a'),
          'sent|c.durand@notaires.test|30 days', 'seller_a: sent to the notary of the property, 30 days');
select throws_ok(format($$select token_hash from notary_transmissions where id = %L$$, :'tr_a'),
                 '42501', null, 'seller_a: never reads the hash of the token');
select throws_ok(format($$select checked_by from notary_transmissions where id = %L$$, :'tr_a'),
                 '42501', null, 'seller_a: never reads who checked');
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_a'),
                 '22023', null, 'seller_a: a file sent is not sent twice');
reset role;
select is((select token_hash from notary_transmissions where id = :'tr_a'),
          encode(extensions.digest(:'token_a', 'sha256'), 'hex'),
          'only the sha256 of the token is stored');
select is((select count(*)::int from notifications
            where profile_id = tests.uid('admin') and type = 'notary.sent'
              and data->>'transmission_id' = :'tr_a'), 1,
          'admin: told that a file was sent');

-- ===========================================================================
-- Who reads
-- ===========================================================================
\set who seller_b
\ir _as.psql
select is((select count(*)::int from notary_transmissions where property_id = :'prop_a'), 0,
          'seller_b: never reads the transmissions of seller_a');
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from notary_transmissions where property_id = :'prop_a'), 0,
          'buyer_c: reads no transmission');
\set who anon
\ir _as.psql
select throws_ok('select count(*) from notary_transmissions', '42501', null,
                 'anon: cannot read the table');
select throws_ok('select count(*) from notary_transmission_openings', '42501', null,
                 'anon: cannot read the openings');
select throws_ok(format($$select notary_transmission_prepare(%L, array[%L]::uuid[])$$, :'prop_a', :'a1'),
                 '42501', null, 'anon: prepares nothing');
\set who admin
\ir _as.psql
select is((select count(*)::int from notary_transmissions where property_id = :'prop_a'), 1,
          'admin: reads the transmissions');
select is((select status from admin_notary_transmissions(:'prop_a')), 'sent',
          'admin: the list of the team');
\set who seller_a
\ir _as.psql
select throws_ok(format($$select * from admin_notary_transmissions(%L)$$, :'prop_a'),
                 '42501', null, 'seller_a: never the list of the team');

-- ===========================================================================
-- The link
-- ===========================================================================
\set who anon
\ir _as.psql
select is(jsonb_array_length(notary_transmission_by_token(:'token_a')->'documents'), 2,
          'anon: the link shows the two documents');
select is(notary_transmission_by_token(:'token_a')->>'address_line', '1 rue du Notaire',
          'anon: the property the notary needs');
select is(notary_transmission_by_token('pas-un-jeton'), null, 'anon: nothing for a malformed token');
select is(notary_transmission_by_token(rpad('A', 43, 'b')), null, 'anon: nothing for a wrong token');
select is(notary_transmission_by_token(:'token_a')->'documents'->0->'storage_path', null,
          'anon: never the path of a file on the page');
select is((select count(*)::int from notary_transmission_files(:'token_a', :'a1')), 1,
          'anon: one document of the transmission');
select is((select count(*)::int from notary_transmission_files(:'token_a', :'a3')), 0,
          'anon: never a document outside the transmission');
select is((select count(*)::int from notary_transmission_files(:'token_a', :'b1')), 0,
          'anon: never a document of another property');
select is((select count(*)::int from notary_transmission_files(:'token_a')), 2,
          'anon: every document, for the ZIP');
select is((select count(*)::int from notary_transmission_files(rpad('A', 43, 'b'))), 0,
          'anon: no file for a wrong token');

\set who seller_a
\ir _as.psql
-- Three pages (three calls above), one document, one ZIP; nothing for the refusals.
select is((select string_agg(kind || ':' || n, ',' order by kind)
             from (select kind, count(*) as n from notary_transmission_openings
                    where transmission_id = :'tr_a' group by kind) o),
          'document:1,page:3,zip:1', 'seller_a: reads each opening of the link');
\set who seller_b
\ir _as.psql
select is((select count(*)::int from notary_transmission_openings where transmission_id = :'tr_a'), 0,
          'seller_b: never the openings of seller_a');

-- Cut, then sent again.
\set who seller_a
\ir _as.psql
select lives_ok(format($$select notary_transmission_revoke(%L)$$, :'tr_a'), 'seller_a: cuts the link');
\set who anon
\ir _as.psql
select is(notary_transmission_by_token(:'token_a'), null, 'anon: nothing once the link is cut');
select is((select count(*)::int from notary_transmission_files(:'token_a', :'a1')), 0,
          'anon: no file once the link is cut');
\set who seller_a
\ir _as.psql
select notary_transmission_resend(:'tr_a') as token_a2 \gset
select isnt(:'token_a2'::text, :'token_a'::text, 'seller_a: « Renvoyer » gives a new link');
\set who anon
\ir _as.psql
select is(jsonb_array_length(notary_transmission_by_token(:'token_a2')->'documents'), 2,
          'anon: the new link opens');
select is(notary_transmission_by_token(:'token_a'), null, 'anon: the old one stays cut');

-- Expired after 30 days.
reset role;
update notary_transmissions
   set sent_at = now() - interval '31 days', expires_at = now() - interval '1 day'
 where token_hash = encode(extensions.digest(:'token_a2', 'sha256'), 'hex');
\set who anon
\ir _as.psql
select is(notary_transmission_by_token(:'token_a2'), null, 'anon: nothing once expired');
reset role;
select is((select status from notary_transmissions
            where token_hash = encode(extensions.digest(:'token_a2', 'sha256'), 'hex')),
          'expired', 'a link found expired is marked so');

-- ===========================================================================
-- Sérénité: the team checks first
-- ===========================================================================
\set who seller_a
\ir _as.psql
select notary_transmission_prepare(:'prop_s', array[:'s1']::uuid[]) as tr_s \gset
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_s'),
                 'LKN02', null, 'seller_a: a Sérénité file never leaves before the check');
select lives_ok(format($$select notary_transmission_request_review(%L)$$, :'tr_s'),
                'seller_a: asks the team to check');
select throws_ok(format($$select notary_transmission_check(%L)$$, :'tr_s'),
                 '42501', null, 'seller_a: never checks their own file');
reset role;
select is((select count(*)::int from notifications
            where profile_id = tests.uid('admin') and type = 'notary.review_requested'
              and read_at is null and data->>'transmission_id' = :'tr_s'), 1,
          'admin: told that a check is asked');

\set who admin
\ir _as.psql
select throws_ok(format($$select notary_transmission_missing(%L, '')$$, :'tr_s'),
                 '22023', null, 'admin: a missing piece is said');
select lives_ok(format($$select notary_transmission_missing(%L, 'Le mesurage Carrez manque.')$$, :'tr_s'),
                'admin: « Pièce manquante »');
\set who seller_a
\ir _as.psql
select is((select status || '|' || team_note from notary_transmissions where id = :'tr_s'),
          'missing_piece|Le mesurage Carrez manque.', 'seller_a: reads the note of the team');
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_s'),
                 'LKN02', null, 'seller_a: still not sent');
-- The seller adds the piece: a new selection, a new check.
select is(notary_transmission_prepare(:'prop_s', array[:'s1', :'s2']::uuid[]), :'tr_s'::uuid,
          'seller_a: changes the selection');
select lives_ok(format($$select notary_transmission_request_review(%L)$$, :'tr_s'),
                'seller_a: asks again');
\set who admin
\ir _as.psql
select lives_ok(format($$select notary_transmission_check(%L, 'Dossier complet.')$$, :'tr_s'),
                'admin: « Dossier vérifié »');
select throws_ok(format($$select notary_transmission_check(%L)$$, :'tr_s'),
                 '22023', null, 'admin: checks only what is asked');
reset role;
select is((select string_agg(action, ',' order by id) from audit_log
            where entity = 'notary_transmission' and entity_id = :'tr_s'),
          'notary_transmission.missing_piece,notary_transmission.check',
          'the decisions of the team are in audit_log');
select is((select string_agg(type, ',' order by type) from notifications
            where profile_id = tests.uid('seller_a') and data->>'transmission_id' = :'tr_s'),
          'notary.checked,notary.missing_piece', 'seller_a: told of each decision');
select is((select count(*)::int from notifications
            where profile_id = tests.uid('admin') and type = 'notary.review_requested'
              and read_at is null and data->>'transmission_id' = :'tr_s'), 0,
          'admin: the requests handled are read');

-- A selection changed after the check goes back to the team.
\set who seller_a
\ir _as.psql
select is(notary_transmission_prepare(:'prop_s', array[:'s2']::uuid[]), :'tr_s'::uuid,
          'seller_a: changes the selection after the check');
select is((select status from notary_transmissions where id = :'tr_s'), 'draft',
          'seller_a: the check no longer holds');
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_s'),
                 'LKN02', null, 'seller_a: to check again before it leaves');
select notary_transmission_prepare(:'prop_s', array[:'s1', :'s2']::uuid[]) as tr_s \gset
\o /dev/null
select notary_transmission_request_review(:'tr_s');
\o
\set who admin
\ir _as.psql
\o /dev/null
select notary_transmission_check(:'tr_s', null);
\o
\set who seller_a
\ir _as.psql
select ok(notary_transmission_send(:'tr_s') ~ '^[A-Za-z0-9_-]{43}$',
          'seller_a: sends once checked');
select is((select status || '|' || notary_email from notary_transmissions where id = :'tr_s'),
          'sent|p.martin@notaires.test', 'seller_a: the Sérénité file left');

-- ===========================================================================
-- No notary, privileges, deletion with the property
-- ===========================================================================
\set who seller_b
\ir _as.psql
select notary_transmission_prepare(:'prop_b', array[:'b1']::uuid[]) as tr_b \gset
select throws_ok(format($$select notary_transmission_send(%L)$$, :'tr_b'),
                 'LKN01', null, 'seller_b: no notary recorded, nothing leaves');

reset role;
select is(has_function_privilege('anon', 'public.notary_transmission_send(uuid)', 'execute'), false,
          'anon: never sends');
select is(has_function_privilege('authenticated', 'public.notary_transmission_of_token(text)', 'execute'),
          false, 'the lookup of a token is internal');
select is(has_function_privilege('authenticated', 'public.notary_transmission_decide(uuid, boolean, text)',
                                  'execute'),
          false, 'the decision goes through check or missing only');
select ok(rate_limit_hit(:'server_key', 'notary', repeat('a', 64)),
          'rate_limit_hit knows the bucket « notary »');
select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('public.notary_transmissions'::regclass,
                          'public.notary_transmission_openings'::regclass)),
          'both tables have their RLS');
update properties set deleted_at = now() where id = :'prop_a';
select is((select count(*)::int from notary_transmissions where property_id = :'prop_a'), 0,
          'a property deleted: its transmissions go');

select * from finish();
rollback;
