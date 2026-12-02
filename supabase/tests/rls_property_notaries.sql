-- The notary of a property (DECISIONS.md 2026-12-02, « Coordonnées du
-- notaire »): third-party personal data. Read and written by the owner of
-- the property alone, read by the team (never written), nothing for the
-- other seller, the buyers or a visitor; checked values; never written for a
-- property deleted; cleared with the property (listing deleted) or with the
-- account (closed); given back by account_export. Fixtures in postal code
-- 99981: the file passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(36);
\ir _plan.psql

-- seller_a: a listing online (a buyer could read it); seller_b: a draft.
\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, location)
values (tests.uid('seller_a'), 'maison', '3 rue des Notaires', '99981', 'Actevile', 110, 5,
        extensions.st_setsrid(extensions.st_makepoint(2.3713, 48.7114), 4326)::extensions.geography)
returning id as prop_a \gset
insert into listings (property_id, title, description, price_cents)
values (:'prop_a', 'Maison chez le notaire', 'Description.', 41000000)
returning id as listing_a \gset
\o /dev/null
select tests.dpe(:'listing_a');
select listing_submit(:'listing_a');
\o
\set who admin
\ir _as.psql
\o /dev/null
select listing_publish(:'listing_a');
\o
\set who seller_b
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'appartement', '4 rue des Notaires', '99981', 'Actevile', 50, 2)
returning id as prop_b \gset

-- ===========================================================================
-- The owner writes the contact of their notary
-- ===========================================================================
\set who seller_a
\ir _as.psql
select lives_ok(format($$insert into property_notaries (property_id, name, office, email, phone, address)
                         values (%L, 'Maître Claire Durand', 'Étude Durand et associés',
                                 'c.durand@notaires.test', '01 23 45 67 89', '5 place de la Mairie, 91600 Actevile')$$,
                       :'prop_a'),
                'seller_a: enters the notary of their property');
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître Bis', 'Étude Bis', 'bis@notaires.test', '0123456789')$$, :'prop_a'),
                 '23505', null, 'seller_a: one notary per property');
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître Autre', 'Étude Autre', 'autre@notaires.test', '0123456789')$$, :'prop_b'),
                 '42501', null, 'seller_a: never for the property of seller_b');
select throws_ok(format($$insert into property_notaries (id, property_id, name, office, email, phone)
                          values (%L, %L, 'Maître Id', 'Étude Id', 'id@notaires.test', '0123456789')$$,
                        gen_random_uuid(), :'prop_b'),
                 '42501', null, 'seller_a: only the columns of the contact are written');
select is((select name from property_notaries where property_id = :'prop_a'), 'Maître Claire Durand',
          'seller_a: reads it');
select lives_ok(format($$update property_notaries set phone = '+33 1 23 45 67 80', address = null
                         where property_id = %L$$, :'prop_a'),
                'seller_a: changes it, the address may go');
select is((select phone || '|' || coalesce(address, '-') from property_notaries where property_id = :'prop_a'),
          '+33 1 23 45 67 80|-', 'seller_a: the change is kept');
select throws_ok(format($$update property_notaries set property_id = %L where property_id = %L$$,
                        :'prop_b', :'prop_a'),
                 '42501', null, 'seller_a: never moves it to another property');

-- Checked values (as the form checks them).
select throws_ok(format($$update property_notaries set email = 'pas-une-adresse' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'an email is an address');
select throws_ok(format($$update property_notaries set phone = 'appelez-moi' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'a phone is digits');
select throws_ok(format($$update property_notaries set name = ' ' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'a name is required');
select throws_ok(format($$update property_notaries set office = '' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'an office is required');
select throws_ok(format($$update property_notaries set address = repeat('a', 301) where property_id = %L$$, :'prop_a'),
                 '23514', null, 'an address of 300 characters at most');

\set who seller_b
\ir _as.psql
select lives_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                         values (%L, 'Maître Paul Martin', 'Office notarial Martin', 'p.martin@notaires.test', '0612345678')$$,
                       :'prop_b'),
                'seller_b: enters the notary of their draft, without address');
select is((select count(*)::int from property_notaries where property_id in (:'prop_a', :'prop_b')), 1,
          'seller_b: reads their own only');
select is((select count(*)::int from property_notaries where property_id = :'prop_a'), 0,
          'seller_b: never the notary of seller_a');
update property_notaries set name = 'Forgé' where property_id = :'prop_a';
delete from property_notaries where property_id = :'prop_a';

-- ===========================================================================
-- Buyers, visitor, team
-- ===========================================================================
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from property_notaries where property_id in (:'prop_a', :'prop_b')), 0,
          'buyer_c: reads no notary, even of a listing online');
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître C', 'Étude C', 'c@notaires.test', '0123456789')$$, :'prop_a'),
                 '42501', null, 'buyer_c: writes none');
\set who buyer_d
\ir _as.psql
select is((select count(*)::int from property_notaries where property_id in (:'prop_a', :'prop_b')), 0,
          'buyer_d: reads no notary');
\set who anon
\ir _as.psql
select throws_ok('select count(*) from property_notaries', '42501', null, 'anon: cannot read notaries');
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître X', 'Étude X', 'x@notaires.test', '0123456789')$$, :'prop_a'),
                 '42501', null, 'anon: writes none');

\set who admin
\ir _as.psql
select is((select count(*)::int from property_notaries where property_id in (:'prop_a', :'prop_b')), 2,
          'admin: reads every notary');
update property_notaries set name = 'Changé par l''équipe' where property_id = :'prop_a';
delete from property_notaries where property_id = :'prop_b';
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître Admin', 'Étude Admin', 'admin@notaires.test', '0123456789')$$,
                        :'prop_a'),
                 '42501', null, 'admin: writes none');

-- What the others tried changed nothing.
\set who seller_a
\ir _as.psql
select is((select name from property_notaries where property_id = :'prop_a'), 'Maître Claire Durand',
          'seller_b and the team changed nothing, deleted nothing');

-- ===========================================================================
-- Export, deletion with the property, with the account
-- ===========================================================================
select is((select account_export()->'notaries'->0->>'email'), 'c.durand@notaires.test',
          'seller_a: the export gives the notary back');
select is((select jsonb_array_length(account_export()->'notaries')), 1,
          'seller_a: the export gives their notary only');
\set who seller_b
\ir _as.psql
select is((select account_export()->'notaries'->0->>'name'), 'Maître Paul Martin',
          'seller_b: the export gives theirs');

-- seller_a deletes the listing: its property goes, the notary with it.
\set who seller_a
\ir _as.psql
\o /dev/null
select listing_delete(:'listing_a');
\o
reset role;
select is((select count(*)::int from property_notaries where property_id = :'prop_a'), 0,
          'a property deleted: its notary goes');
\set who seller_a
\ir _as.psql
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître Retour', 'Étude Retour', 'r@notaires.test', '0123456789')$$, :'prop_a'),
                 '42501', null, 'seller_a: never a notary for a property deleted');
select is((select jsonb_array_length(account_export()->'notaries')), 0,
          'seller_a: nothing left to export');

-- seller_b closes the account: its properties go, the notary with them.
\set who seller_b
\ir _as.psql
select lives_ok($$select account_close()$$, 'seller_b: closes the account');
reset role;
select is((select count(*)::int from property_notaries where property_id = :'prop_b'), 0,
          'an account closed: the notaries of its properties go');

-- The privileges: no function of this file for a client.
select is(has_function_privilege('authenticated', 'public.properties_notary_clear()', 'execute'), false,
          'properties_notary_clear is never called by a client');
select ok(has_table_privilege('anon', 'public.property_notaries', 'select') = false,
          'anon: no privilege on the table');
select ok((select relrowsecurity from pg_class where oid = 'public.property_notaries'::regclass),
          'the table has its RLS');
select is((select count(*)::int from pg_policies
            where schemaname = 'public' and tablename = 'property_notaries'), 4,
          'four policies: read, insert, update, delete');

select * from finish();
rollback;
