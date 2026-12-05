-- The dispute in the co-ownership on the technical sheet of a visit
-- (DECISIONS.md 2026-12-05): visit_coownership_dispute gives it, for a
-- confirmed or done visit, to its buyer, to the seller of the property and
-- to the team; null for anyone else and for a cancelled visit.
-- Fixtures in postal code 99979, written as the owner of the tables.
begin;
\ir _helpers.psql
select plan(9);
\ir _plan.psql

reset role;
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, coownership_dispute)
values (tests.uid('seller_a'), 'appartement', '1 rue de la Fiche', '99979', 'Ficheville', 60, 3, true)
returning id as prop \gset
insert into visit_slots (property_id, starts_at, ends_at)
values (:'prop', now() + interval '3 days', now() + interval '3 days 30 minutes')
returning id as slot \gset
insert into visit_slots (property_id, starts_at, ends_at)
values (:'prop', now() + interval '4 days', now() + interval '4 days 30 minutes')
returning id as slot2 \gset
insert into visits (slot_id, property_id, buyer_id, status)
values (:'slot', :'prop', tests.uid('buyer_c'), 'confirmed')
returning id as visit \gset
insert into visits (slot_id, property_id, buyer_id, status, cancelled_at, cancelled_by)
values (:'slot2', :'prop', tests.uid('buyer_d'), 'cancelled', now(), tests.uid('buyer_d'))
returning id as cancelled \gset

\set who buyer_c
\ir _as.psql
select is(visit_coownership_dispute(:'visit'), true, 'buyer_c: reads it on the sheet of their visit');
\set who seller_a
\ir _as.psql
select is(visit_coownership_dispute(:'visit'), true, 'seller_a: reads it for a visit of their property');
\set who admin
\ir _as.psql
select is(visit_coownership_dispute(:'visit'), true, 'admin: reads it');
\set who buyer_d
\ir _as.psql
select is(visit_coownership_dispute(:'visit'), null, 'buyer_d: nothing for the visit of another buyer');
select is(visit_coownership_dispute(:'cancelled'), null, 'buyer_d: nothing for their cancelled visit');
\set who seller_b
\ir _as.psql
select is(visit_coownership_dispute(:'visit'), null, 'seller_b: nothing');
\set who anon
\ir _as.psql
select throws_ok(format('select visit_coownership_dispute(%L)', :'visit'), '42501', null,
                 'anon: may not call it');

-- Outside a co-ownership: nothing, whatever was stored.
reset role;
update properties set type = 'maison', is_coownership = false where id = :'prop';
\set who buyer_c
\ir _as.psql
select is(visit_coownership_dispute(:'visit'), null, 'outside a co-ownership: nothing');
select is((select count(*)::int from properties where id = :'prop'), 0,
          'buyer_c: still does not read the property itself');

select * from finish();
rollback;
