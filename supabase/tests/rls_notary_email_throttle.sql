-- S-16 (docs/SECURITE.md, audit of 2026-12-27): the emails to the notary are
-- counted by the base, whatever calls notary_transmission_send, _resend or
-- _add_documents: 5 per property per hour, 10 per property and 20 per
-- account per 24 hours, LKN04 beyond and the whole call undone. The table of
-- the counts is open to nobody. The site counts too, per account (bucket
-- « notary_send » of rate_limit_hit). Fixtures in postal code 99962: the
-- file passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(33);
\ir _plan.psql

insert into plans (code, name, tagline, price_cents, description, features, position) values
  ('autonomie', 'Autonomie', 'Tous les outils pour vendre vous-même.', 0, 'Gratuit', '{}', 1)
on conflict (code) do nothing;

-- seller_a: two properties without paid plan; seller_b: one. A notary each.
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '1 rue du Débit', '99962', 'Limiteville', 100, 5)
returning id as p1 \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '2 rue du Débit', '99962', 'Limiteville', 60, 3)
returning id as p2 \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'appartement', '3 rue du Débit', '99962', 'Limiteville', 40, 2)
returning id as pb \gset
create function pg_temp.doc(p_property uuid, p_type text) returns uuid
language sql as $$
  insert into public.documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes)
  select p.id, p.owner_id, p_type::public.document_type, p_type,
         p.id::text || '/sale/' || gen_random_uuid()::text || '.pdf', 'application/pdf', 1000
    from public.properties p where p.id = p_property
  returning id;
$$;
select pg_temp.doc(:'p1', 'dpe') as d1, pg_temp.doc(:'p1', 'erp') as d2,
       pg_temp.doc(:'p1', 'titre_propriete') as d3, pg_temp.doc(:'p1', 'carrez') as d4,
       pg_temp.doc(:'p1', 'plomb') as d5, pg_temp.doc(:'p1', 'amiante') as d6,
       pg_temp.doc(:'p1', 'electricite') as d7, pg_temp.doc(:'p1', 'gaz') as d8,
       pg_temp.doc(:'p2', 'dpe') as e1, pg_temp.doc(:'pb', 'dpe') as b1 \gset
insert into property_notaries (property_id, name, office, email, phone) values
  (:'p1', 'Maître Claire Durand', 'Étude Durand', 'c.durand@notaires.test', '0123456789'),
  (:'p2', 'Maître Claire Durand', 'Étude Durand', 'c.durand@notaires.test', '0123456789'),
  (:'pb', 'Maître Paul Martin', 'Office Martin', 'p.martin@notaires.test', '0123456780');
-- Only what this file sends.
delete from notary_transmission_emails
 where sender_id in (tests.uid('seller_a'), tests.uid('seller_b'));

select is((select relrowsecurity from pg_class where oid = 'public.notary_transmission_emails'::regclass),
          true, 'notary_transmission_emails has RLS');
select is(has_function_privilege('authenticated', 'public.notary_transmissions_email_cap()', 'execute'),
          false, 'the function of the trigger: never a client');

-- ===========================================================================
-- Five emails for a property in the hour
-- ===========================================================================
\set who seller_a
\ir _as.psql
select notary_transmission_prepare(:'p1', array[:'d1']::uuid[]) as tr \gset
reset role;
select is((select count(*)::int from notary_transmission_emails where property_id = :'p1'), 0,
          'a preparation is not an email');
\set who seller_a
\ir _as.psql
select lives_ok(format($$select notary_transmission_send(%L)$$, :'tr'), 'seller_a: sends the file (1)');
select lives_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'d2'),
                'seller_a: completes it (2)');
select lives_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'d3'),
                'seller_a: again (3)');
select lives_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'d4'),
                'seller_a: again (4)');
select lives_ok(format($$select notary_transmission_resend(%L)$$, :'tr'), 'seller_a: sends it again (5)');
select id as tr2 from notary_transmissions where property_id = :'p1' and status = 'sent' \gset
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr2', :'d5'),
                 'LKN04', null, 'seller_a: the 6th email of the hour for this property is refused');
select is((select cardinality(document_ids) from notary_transmissions where id = :'tr2'), 4,
          'seller_a: and nothing was added to the link');
select throws_ok(format($$select notary_transmission_resend(%L)$$, :'tr2'),
                 'LKN04', null, 'seller_a: « Renvoyer » is refused too');
select is((select status from notary_transmissions where id = :'tr2'), 'sent',
          'seller_a: and the link was not cut');
select lives_ok(format($$select notary_transmission_prepare(%L, array[%L]::uuid[])$$, :'p2', :'e1'),
                'seller_a: what sends no email is never refused');

-- The table is open to nobody.
select throws_ok('select count(*) from notary_transmission_emails', '42501', null,
                 'seller_a: reads no count');
select throws_ok(format($$insert into notary_transmission_emails (property_id, sender_id, kind)
                          values (%L, auth.uid(), 'sent')$$, :'p1'),
                 '42501', null, 'seller_a: writes no count');
select throws_ok(format($$delete from notary_transmission_emails where property_id = %L$$, :'p1'),
                 '42501', null, 'seller_a: deletes no count');
\set who buyer_c
\ir _as.psql
select throws_ok('select count(*) from notary_transmission_emails', '42501', null,
                 'buyer_c: reads no count');
\set who buyer_d
\ir _as.psql
select throws_ok('select count(*) from notary_transmission_emails', '42501', null,
                 'buyer_d: reads no count');
\set who admin
\ir _as.psql
select throws_ok('select count(*) from notary_transmission_emails', '42501', null,
                 'admin: reads no count, even the admin');
\set who anon
\ir _as.psql
select throws_ok('select count(*) from notary_transmission_emails', '42501', null,
                 'anon: reads no count');
reset role;
select is((select string_agg(kind, ',' order by kind) from notary_transmission_emails
            where property_id = :'p1' and sender_id = tests.uid('seller_a')),
          'completed,completed,completed,sent,sent', 'five emails counted, by kind');

-- Another account is not held by the count of seller_a.
\set who seller_b
\ir _as.psql
select notary_transmission_prepare(:'pb', array[:'b1']::uuid[]) as tr_b \gset
select lives_ok(format($$select notary_transmission_send(%L)$$, :'tr_b'),
                'seller_b: sends its own file');
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr2', :'d5'),
                 '42501', null, 'seller_b: never completes the file of seller_a');

-- ===========================================================================
-- An hour later; ten in 24 hours
-- ===========================================================================
reset role;
update notary_transmission_emails set created_at = now() - interval '61 minutes'
 where property_id = :'p1';
\set who seller_a
\ir _as.psql
select lives_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr2', :'d5'),
                'seller_a: an hour later, completes the file (6 in the day)');
reset role;
insert into notary_transmission_emails (property_id, sender_id, kind, created_at)
select :'p1', tests.uid('seller_a'), 'completed', now() - interval '2 hours' from generate_series(1, 4);
\set who seller_a
\ir _as.psql
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr2', :'d6'),
                 'LKN04', null, 'seller_a: the 11th email of the day for this property is refused');

-- ===========================================================================
-- Twenty per account in 24 hours, all its properties together
-- ===========================================================================
reset role;
delete from notary_transmission_emails where property_id = :'p1';
insert into notary_transmission_emails (property_id, sender_id, kind, created_at)
select :'p2', tests.uid('seller_a'), 'sent', now() - interval '3 hours' from generate_series(1, 20);
insert into notary_transmission_emails (property_id, sender_id, kind, created_at)
values (:'p2', tests.uid('seller_a'), 'sent', now() - interval '3 days');
\set who seller_a
\ir _as.psql
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr2', :'d6'),
                 'LKN04', null, 'seller_a: the 21st email of the day of the account is refused, whatever the property');
reset role;
update notary_transmission_emails set created_at = now() - interval '25 hours'
 where property_id = :'p2' and created_at > now() - interval '1 day';
\set who seller_a
\ir _as.psql
select lives_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr2', :'d6'),
                'seller_a: a day later, completes the file');
reset role;
select is((select count(*)::int from notary_transmission_emails
            where sender_id = tests.uid('seller_a') and created_at < now() - interval '2 days'), 0,
          'the counts older than two days are deleted when the account sends again');
select is((select count(*)::int from notary_transmission_emails
            where sender_id = tests.uid('seller_a') and property_id = :'p1'), 1,
          'and the email that left is counted');

-- ===========================================================================
-- The limit of the site, per account
-- ===========================================================================
select encode(sha256('notary-send-account'), 'hex') as account \gset
delete from rate_limits where bucket = 'notary_send';
\set who anon
\ir _as.psql
select throws_ok(format('select rate_limit_hit(%L, %L, %L)', repeat('0', 64), 'notary_send', :'account'),
                 '42501', null, 'anon: never counts without the key of the site');
select is((select array_agg(ok) from (select rate_limit_hit(:'server_key', 'notary_send', :'account') as ok
                                        from generate_series(1, 10)) x),
          array_fill(true, array[10]), 'notary_send: 10 in the hour pass');
select ok(not rate_limit_hit(:'server_key', 'notary_send', :'account'), 'notary_send: the 11th is refused');
select ok(rate_limit_hit(:'server_key', 'mfa', :'account'), 'the other buckets still count');

select * from finish();
rollback;
