-- « Espace vendeur à deux niveaux » (DECISIONS.md 2026-12-08): what the tab
-- « Documents » reads of one property, read for all the properties of the
-- seller at once (seller_diagnostic_requirements, seller_document_analyses).
-- Security invoker: a seller reads their own properties only, a property of
-- someone else is left out (never an error, never a row); buyers, the team
-- through these functions and anonymous visitors read nothing. Fixtures in
-- postal code 99977: the file passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(14);
\ir _plan.psql

\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '1 rue des Ventes', '99977', 'Ventevile', 60, 3)
returning id as prop_a1 \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '2 rue des Ventes', '99977', 'Ventevile', 90, 4)
returning id as prop_a2 \gset
\set who seller_b
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'appartement', '3 rue des Ventes', '99977', 'Ventevile', 40, 2)
returning id as prop_b \gset

reset role;
insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes,
                       analysis, analyzed_at)
values (:'prop_a1', tests.uid('seller_a'), 'dpe', 'DPE',
        :'prop_a1' || '/sale/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000,
        '{"quality": "ok", "date": "2024-01-10"}', now())
returning id as doc_a1 \gset
insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes)
values (:'prop_b', tests.uid('seller_b'), 'dpe', 'DPE B',
        :'prop_b' || '/sale/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000)
returning id as doc_b \gset

-- ===========================================================================
-- The seller: their properties, all at once, as one property at a time
-- ===========================================================================
\set who seller_a
\ir _as.psql
select is((select array_agg(distinct property_id order by property_id)
             from seller_diagnostic_requirements(array[:'prop_a1', :'prop_a2']::uuid[])),
          (select array_agg(id order by id) from (values (:'prop_a1'::uuid), (:'prop_a2'::uuid)) v(id)),
          'seller_a: the requirements of each of their properties');
select is((select count(*) from seller_diagnostic_requirements(array[:'prop_a1']::uuid[])),
          (select count(*) from diagnostic_requirements(:'prop_a1')),
          'the same lines as the function of one property');
select is((select count(*) filter (where filed)
             from seller_diagnostic_requirements(array[:'prop_a1']::uuid[])),
          (select count(*) filter (where filed) from diagnostic_requirements(:'prop_a1')),
          'with what is filed');
select is((select array_agg(document_id)
             from seller_document_analyses(array[:'prop_a1', :'prop_a2']::uuid[])),
          array[:'doc_a1'::uuid], 'seller_a: the analyses of the documents of their properties');
select is((select property_id || '|' || status
             from seller_document_analyses(array[:'prop_a1']::uuid[])),
          :'prop_a1' || '|done', 'each with its property and its state');
select lives_ok(format('select * from seller_diagnostic_requirements(%L::uuid[])',
                       array[:'prop_a1', :'prop_b']),
                'a property of someone else in the list: no error');
select is((select count(*) from seller_diagnostic_requirements(array[:'prop_b']::uuid[])), 0::bigint,
          'seller_a: never the requirements of a property of seller_b');
select is((select count(*) from seller_document_analyses(array[:'prop_b', :'prop_a1']::uuid[])
            where property_id = :'prop_b'), 0::bigint,
          'seller_a: never the analyses of a property of seller_b');

\set who seller_b
\ir _as.psql
select is((select count(*) from seller_document_analyses(array[:'prop_a1']::uuid[])), 0::bigint,
          'seller_b: never the analyses of seller_a');

-- ===========================================================================
-- Nobody else through these functions
-- ===========================================================================
\set who buyer_c
\ir _as.psql
select is((select count(*) from seller_diagnostic_requirements(array[:'prop_a1', :'prop_b']::uuid[])),
          0::bigint, 'buyer_c: no requirement');
select is((select count(*) from seller_document_analyses(array[:'prop_a1', :'prop_b']::uuid[])),
          0::bigint, 'buyer_c: no analysis');
\set who admin
\ir _as.psql
select is((select count(*) from seller_document_analyses(array[:'prop_a1']::uuid[])), 0::bigint,
          'admin: not through the space of a seller (the back office reads one property)');
\set who anon
\ir _as.psql
select throws_ok(format('select * from seller_diagnostic_requirements(%L::uuid[])', array[:'prop_a1']),
                 '42501', null, 'anon: may not call it');
select throws_ok(format('select * from seller_document_analyses(%L::uuid[])', array[:'prop_a1']),
                 '42501', null, 'anon: nor the other one');

select * from finish();
rollback;
