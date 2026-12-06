-- Free or rented, the lease, the residence use (DECISIONS.md 2026-12-05,
-- avenant n° 2). properties.occupancy and properties.residence_use are
-- written by the seller, cleared for land. The lease of a property sold
-- rented: read and written by the owner of the property alone (while it is
-- said « Loué » and not deleted), read by the team (never written), nothing
-- for the other seller, the buyers or a visitor; checked values; cleared
-- when the property leaves « Loué », becomes land, is deleted or goes with
-- the account; given back by account_export. public_listing_occupancy gives
-- a visitor the occupancy, the nature of the lease, the rent and the next
-- term of a published listing only, never the deposit, the payments nor the
-- residence use. Fixtures in postal code 99979: the file passes on an empty
-- and on a seeded database.
begin;
\ir _helpers.psql
select plan(52);
\ir _plan.psql

select has_column('public', 'properties', 'occupancy', 'properties has occupancy');
select has_column('public', 'properties', 'residence_use', 'properties has residence_use');
select hasnt_column('public', 'public_listings', 'occupancy', 'public_listings does not give the occupancy');
select hasnt_column('public', 'public_listings', 'residence_use', 'public_listings does not give the residence use');

-- seller_a: a listing online (a buyer reads it); seller_b: a draft.
\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, location,
                        occupancy, residence_use)
values (tests.uid('seller_a'), 'appartement', '3 rue des Locataires', '99979', 'Bailville', 48, 2,
        extensions.st_setsrid(extensions.st_makepoint(2.3713, 48.7114), 4326)::extensions.geography,
        'loue', 'locative')
returning id as prop_a \gset
insert into listings (property_id, title, description, price_cents)
values (:'prop_a', 'Studio vendu loué', 'Description.', 21000000)
returning id as listing_a \gset
\set who seller_b
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, occupancy)
values (tests.uid('seller_b'), 'maison', '4 rue des Locataires', '99979', 'Bailville', 90, 4, 'libre')
returning id as prop_b \gset
insert into listings (property_id, title, description, price_cents)
values (:'prop_b', 'Maison libre', 'Description.', 31000000)
returning id as listing_b \gset

-- ===========================================================================
-- Occupancy and residence use, written by the seller, checked values
-- ===========================================================================
\set who seller_a
\ir _as.psql
select is((select occupancy || '|' || residence_use from properties where id = :'prop_a'), 'loue|locative',
          'seller_a: says their property is rented and a rental property');
select throws_ok(format($$update properties set occupancy = 'occupe' where id = %L$$, :'prop_a'),
                 '23514', null, 'occupancy: libre or loue only');
select throws_ok(format($$update properties set residence_use = 'vacances' where id = %L$$, :'prop_a'),
                 '23514', null, 'residence_use: principale, secondaire or locative only');

-- ===========================================================================
-- The owner writes the lease
-- ===========================================================================
select lives_ok(format($$insert into property_leases (property_id, lease_kind, start_date, end_date,
                           rent_monthly_cents, charges_monthly_cents, deposit_cents, payments)
                         values (%L, 'meuble', '2024-09-01', '2027-08-31', 78000, 6000, 156000, 'a_jour')$$,
                       :'prop_a'),
                'seller_a: enters the lease of their rented property');
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_a'),
                 '23505', null, 'seller_a: one lease per property');
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_b'),
                 '42501', null, 'seller_a: never for the property of seller_b');
select throws_ok(format($$insert into property_leases (id, property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, %L, 'vide', '2024-09-01', 70000, 'a_jour')$$,
                        gen_random_uuid(), :'prop_b'),
                 '42501', null, 'seller_a: only the columns of the lease are written');
select is((select rent_monthly_cents from property_leases where property_id = :'prop_a'), 78000,
          'seller_a: reads it');
select lives_ok(format($$update property_leases set payments = 'retards', end_date = null, deposit_cents = null
                         where property_id = %L$$, :'prop_a'),
                'seller_a: changes it, the term and the deposit may go');
select is((select payments || '|' || coalesce(end_date::text, '-') from property_leases where property_id = :'prop_a'),
          'retards|-', 'seller_a: the change is kept');
select throws_ok(format($$update property_leases set property_id = %L where property_id = %L$$,
                        :'prop_b', :'prop_a'),
                 '42501', null, 'seller_a: never moves it to another property');

-- Checked values (as the form checks them).
select throws_ok(format($$update property_leases set lease_kind = 'saisonnier' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'a nature of lease from the list');
select throws_ok(format($$update property_leases set payments = 'parfois' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'a situation of the payments from the list');
select throws_ok(format($$update property_leases set rent_monthly_cents = -1 where property_id = %L$$, :'prop_a'),
                 '23514', null, 'a rent is never negative');
select throws_ok(format($$update property_leases set deposit_cents = -1 where property_id = %L$$, :'prop_a'),
                 '23514', null, 'a deposit is never negative');
select throws_ok(format($$update property_leases set end_date = '2020-01-01' where property_id = %L$$, :'prop_a'),
                 '23514', null, 'the next term is after the start');
select throws_ok(format($$update property_leases set start_date = null where property_id = %L$$, :'prop_a'),
                 '23502', null, 'the start of the lease is required');

\set who seller_b
\ir _as.psql
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_b'),
                 '42501', null, 'seller_b: no lease for a property said « Libre »');
select is((select count(*)::int from property_leases where property_id = :'prop_a'), 0,
          'seller_b: never the lease of seller_a');
update property_leases set rent_monthly_cents = 1 where property_id = :'prop_a';
delete from property_leases where property_id = :'prop_a';
update properties set occupancy = 'libre' where id = :'prop_a';

-- ===========================================================================
-- Buyers, visitor, team
-- ===========================================================================
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from property_leases where property_id in (:'prop_a', :'prop_b')), 0,
          'buyer_c: reads no lease');
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_a'),
                 '42501', null, 'buyer_c: writes none');
\set who buyer_d
\ir _as.psql
select is((select count(*)::int from property_leases where property_id in (:'prop_a', :'prop_b')), 0,
          'buyer_d: reads no lease');
\set who anon
\ir _as.psql
select throws_ok('select count(*) from property_leases', '42501', null, 'anon: cannot read leases');
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_a'),
                 '42501', null, 'anon: writes none');

\set who admin
\ir _as.psql
select is((select count(*)::int from property_leases where property_id = :'prop_a'), 1,
          'admin: reads the lease');
update property_leases set rent_monthly_cents = 1 where property_id = :'prop_a';
delete from property_leases where property_id = :'prop_a';
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_b'),
                 '42501', null, 'admin: writes none');

-- What the others tried changed nothing.
\set who seller_a
\ir _as.psql
select is((select rent_monthly_cents || '|' || (select occupancy from properties where id = :'prop_a')
             from property_leases where property_id = :'prop_a'),
          '78000|loue', 'seller_b and the team changed nothing, deleted nothing');

-- ===========================================================================
-- What a visitor reads of a published listing
-- ===========================================================================
\o /dev/null
select tests.dpe(:'listing_a');
select listing_submit(:'listing_a');
\o
update property_leases set end_date = '2027-08-31' where property_id = :'prop_a';
\set who anon
\ir _as.psql
select is((select count(*)::int from public_listing_occupancy(:'listing_a')), 0,
          'anon: nothing of a listing in review');
\set who admin
\ir _as.psql
\o /dev/null
select listing_publish(:'listing_a');
\o
\set who anon
\ir _as.psql
select is((select occupancy || '|' || lease_kind || '|' || rent_monthly_cents || '|' || end_date
             from public_listing_occupancy(:'listing_a')),
          'loue|meuble|78000|2027-08-31', 'anon: a published listing is sold rented, its lease and rent');
select is((select string_agg(a, ',' order by a)
             from unnest((select proargnames from pg_proc where proname = 'public_listing_occupancy')) a),
          'end_date,lease_kind,occupancy,p_listing_id,rent_monthly_cents',
          'never the deposit, the payments nor the residence use');
select is((select count(*)::int from public_listing_occupancy(:'listing_b')), 0,
          'anon: nothing of a draft');
\set who buyer_c
\ir _as.psql
select is((select occupancy from public_listing_occupancy(:'listing_a')), 'loue',
          'buyer_c: reads it too');

-- ===========================================================================
-- Cleared: no longer rented, land, deleted, account closed; export
-- ===========================================================================
\set who seller_a
\ir _as.psql
select is((select e->>'lease_kind' from jsonb_array_elements(account_export()->'leases') e
            where e->>'property_id' = :'prop_a'), 'meuble',
          'seller_a: the export gives the lease back');
select is((select e->>'occupancy' || '|' || (e->>'residence_use')
             from jsonb_array_elements(account_export()->'properties') e
            where e->>'id' = :'prop_a'), 'loue|locative',
          'seller_a: the export gives the occupancy and the residence use');
update properties set occupancy = 'libre' where id = :'prop_a';
select is((select count(*)::int from property_leases where property_id = :'prop_a'), 0,
          'no longer rented: the lease goes');
select is((select occupancy from public_listing_occupancy(:'listing_a')), 'libre',
          'the listing now says free');
select is((select lease_kind from public_listing_occupancy(:'listing_a')), null,
          'and no lease');
update properties set occupancy = 'loue' where id = :'prop_a';
insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
values (:'prop_a', 'vide', '2023-01-01', 70000, 'impayes');

-- seller_b turns their house into land: occupancy and residence use cleared.
\set who seller_b
\ir _as.psql
update properties set residence_use = 'secondaire', occupancy = 'loue' where id = :'prop_b';
insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
values (:'prop_b', 'commercial', '2022-04-01', 150000, 'a_jour');
update properties set type = 'terrain', rooms = 0 where id = :'prop_b';
select is((select coalesce(occupancy, '-') || '|' || coalesce(residence_use, '-') from properties where id = :'prop_b'),
          '-|-', 'land: neither occupancy nor residence use');
select is((select count(*)::int from property_leases where property_id = :'prop_b'), 0,
          'land: the lease goes');
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, occupancy, residence_use)
values (tests.uid('seller_b'), 'terrain', '5 rue des Locataires', '99979', 'Bailville', 900, 0, 'loue', 'principale')
returning id as land_b \gset
select is((select coalesce(occupancy, '-') || '|' || coalesce(residence_use, '-') from properties where id = :'land_b'),
          '-|-', 'land created: neither occupancy nor residence use');

-- seller_a deletes the listing: its property goes, the lease with it.
\set who seller_a
\ir _as.psql
\o /dev/null
select listing_delete(:'listing_a');
\o
reset role;
select is((select count(*)::int from property_leases where property_id = :'prop_a'), 0,
          'a property deleted: its lease goes');
\set who seller_a
\ir _as.psql
select throws_ok(format($$insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
                          values (%L, 'vide', '2024-09-01', 70000, 'a_jour')$$, :'prop_a'),
                 '42501', null, 'seller_a: never a lease for a property deleted');
select is((select count(*)::int from jsonb_array_elements(account_export()->'leases') e
            where e->>'property_id' = :'prop_a'), 0,
          'seller_a: nothing left to export');

-- seller_b closes the account: its properties go, their leases with them.
\set who seller_b
\ir _as.psql
update properties set type = 'maison', rooms = 4, occupancy = 'loue' where id = :'prop_b';
insert into property_leases (property_id, lease_kind, start_date, rent_monthly_cents, payments)
values (:'prop_b', 'vide', '2022-04-01', 90000, 'a_jour');
select lives_ok($$select account_close()$$, 'seller_b: closes the account');
reset role;
select is((select count(*)::int from property_leases where property_id = :'prop_b'), 0,
          'an account closed: the leases of its properties go');

-- The privileges: no trigger function for a client.
select is(has_function_privilege('authenticated', 'public.properties_lease_clear()', 'execute'), false,
          'properties_lease_clear is never called by a client');
select ok(has_table_privilege('anon', 'public.property_leases', 'select') = false,
          'anon: no privilege on the table');
select ok((select relrowsecurity from pg_class where oid = 'public.property_leases'::regclass),
          'the table has its RLS');

select * from finish();
rollback;
