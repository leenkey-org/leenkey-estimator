-- A dispute in the co-ownership (DECISIONS.md 2026-12-04):
-- properties.coownership_dispute is written by the seller of the property,
-- read as the rest of its row (owner and team), never public, and cleared
-- outside a co-ownership. Fixtures in 99980.
begin;
\ir _helpers.psql
select plan(11);
\ir _plan.psql

select has_column('public', 'properties', 'coownership_dispute', 'properties has coownership_dispute');
select hasnt_column('public', 'public_listings', 'coownership_dispute', 'public_listings does not give it');

\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, location, coownership_dispute)
values (tests.uid('seller_a'), 'appartement', '1 rue du Syndic', '99980', 'Litigeville', 60, 3,
        extensions.st_setsrid(extensions.st_makepoint(2.43, 48.77), 4326)::extensions.geography, true)
returning id as flat \gset
select is((select coownership_dispute from properties where id = :'flat'), true,
          'seller_a: says a dispute is in progress in the co-ownership of their flat');
update properties set coownership_dispute = false where id = :'flat';
select is((select coownership_dispute from properties where id = :'flat'), false,
          'seller_a: changes it');
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, location, coownership_dispute)
values (tests.uid('seller_a'), 'maison', '2 rue du Syndic', '99980', 'Litigeville', 110, 5,
        extensions.st_setsrid(extensions.st_makepoint(2.43, 48.77), 4326)::extensions.geography, true)
returning id as house \gset
select is((select coownership_dispute from properties where id = :'house'), null,
          'a house outside a co-ownership keeps no dispute');
update properties set is_coownership = true, coownership_dispute = true where id = :'house';
select is((select coownership_dispute from properties where id = :'house'), true,
          'a house in a co-ownership keeps it');
update properties set is_coownership = false where id = :'house';
select is((select coownership_dispute from properties where id = :'house'), null,
          'out of the co-ownership: cleared');

\set who seller_b
\ir _as.psql
update properties set coownership_dispute = true where id = :'flat';
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from properties where id = :'flat'), 0,
          'buyer_c: does not read the dispute of the flat of seller_a');
\set who anon
\ir _as.psql
select throws_ok('select coownership_dispute from properties', '42501', null,
                 'anon: no access to coownership_dispute');
\set who admin
\ir _as.psql
select is((select coownership_dispute from properties where id = :'flat'), false,
          'admin: reads it, unchanged by seller_b');
\set who seller_b
\ir _as.psql
select is((select count(*)::int from properties where id = :'flat'), 0,
          'seller_b: does not read the property of seller_a');

select * from finish();
rollback;
