-- The sale file sent to the notary, version 2 (DECISIONS.md 2026-12-13): the
-- pieces in the order of the file, numbered after the accepted offer; the
-- summary snapshot read by the owner and the team only, its buyers only
-- through an accepted offer; the offer served through the token; a file
-- sent completed by its owner only (same token, 30 days again), never on a
-- link cut or expired, never with a document of another property. Fixtures
-- in postal code 99983: the file passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(54);
\ir _plan.psql

-- seller_a: a listing online, three documents and a newer DPE; seller_b: one document.
\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms,
                        is_coownership, copro_lots, carrez_m2)
values (tests.uid('seller_a'), 'appartement', '5 rue du Notaire', '99983', 'Actevile', 62, 3,
        true, 24, 60.5)
returning id as prop \gset
insert into listings (property_id, title, description, price_cents)
values (:'prop', 'Appartement à vendre', 'Description.', 35000000)
returning id as listing \gset
\o /dev/null
select tests.dpe(:'listing');
select listing_submit(:'listing');
\o
\set who admin
\ir _as.psql
\o /dev/null
select listing_publish(:'listing');
\o
reset role;
update profiles set last_name = 'Lenoir', phone = '0611223344' where id = tests.uid('seller_a');
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'maison', '6 rue du Notaire', '99983', 'Actevile', 90, 4)
returning id as prop_b \gset

create temporary table v2_docs (name text primary key, id uuid) on commit drop;
grant all on v2_docs to anon, authenticated;
with d as (
  insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes,
                         analysis, analyzed_at, created_at)
  select x.prop, x.owner, x.type::document_type, x.title,
         x.prop::text || '/sale/' || gen_random_uuid()::text || '.pdf', 'application/pdf', 1000,
         x.analysis, case when x.analysis is not null then now() end,
         now() - make_interval(mins => x.n)
    from (values (1, :'prop'::uuid, tests.uid('seller_a'), 'dpe', 'Mon vieux DPE',
                  '{"quality":"ok","date":"2025-03-14"}'::jsonb),
                 (2, :'prop'::uuid, tests.uid('seller_a'), 'titre_propriete', 'Acte de 1998',
                  '{"quality":"unreadable","date":"1998-01-01"}'::jsonb),
                 (3, :'prop'::uuid, tests.uid('seller_a'), 'erp', 'ERP', null),
                 (4, :'prop'::uuid, tests.uid('seller_a'), 'carrez', 'Carrez', null),
                 (5, :'prop_b'::uuid, tests.uid('seller_b'), 'dpe', 'DPE', null))
         as x(n, prop, owner, type, title, analysis)
  returning id, title
)
insert into v2_docs (name, id)
select case d.title when 'Mon vieux DPE' then 'dpe' when 'Acte de 1998' then 'titre'
                    when 'ERP' then 'erp' when 'Carrez' then 'carrez' else 'foreign' end, d.id
  from d;
select id as dpe from v2_docs where name = 'dpe' \gset
select id as titre from v2_docs where name = 'titre' \gset
select id as erp from v2_docs where name = 'erp' \gset
select id as carrez from v2_docs where name = 'carrez' \gset
select id as foreign_doc from v2_docs where name = 'foreign' \gset
-- The tests.dpe report of the listing: not part of the selections below.
insert into property_notaries (property_id, name, office, email, phone)
values (:'prop', 'Maître Claire Durand', 'Étude Durand', 'c.durand@notaires.test', '0123456789');

-- buyer_c: a project declared, then an offer sent, with a co-buyer, not yet answered.
\set who buyer_c
\ir _as.psql
update buyer_profiles
   set project = 'residence_principale', budget_max_cents = 40000000,
       down_payment_cents = 9000000, loan_needed = true, loan_amount_cents = 24800000
 where profile_id = tests.uid('buyer_c');
insert into offers (listing_id, buyer_id) values (:'listing', tests.uid('buyer_c'))
returning id as offer \gset
update offers
   set buyer_identity = '{"last_name":"Martin","first_name":"Chloé","birth_date":"1990-04-12",
                          "address":{"line":"3 rue Verte","postal_code":"75011","city":"Paris"},
                          "email":"chloe@example.test","phone":"0600000000"}',
       co_buyers = '[{"last_name":"Martin","first_name":"Paul","birth_date":"1989-01-02",
                      "address":{"line":"5 impasse Bleue","postal_code":"69003","city":"Lyon"},
                      "email":"paul@example.test","phone":"0611111111"}]',
       acquisition_mode = 'joint',
       price_cents = 33800000,
       financing_mode = 'loan', down_payment_cents = 9000000, loan_amount_cents = 24800000,
       loan_duration_years = 25, loan_rate_max_pct = 4.20, financing_progress = 'simulation_done',
       condition_prior_sale = true,
       validity_until = now() + interval '5 days', visited = true,
       declarations = '{"accuracy":true,"price_and_financing_checked":true,
                        "legal_effects_understood":true,"info_read":true}'
 where id = :'offer';
\o /dev/null
select offer_submit(:'offer');
\o
select reference as offer_ref from offers where id = :'offer' \gset

-- ===========================================================================
-- Sent before the acceptance: the order of the file, no buyer in the summary
-- ===========================================================================
\set who seller_a
\ir _as.psql
select notary_transmission_prepare(:'prop', array[:'titre', :'dpe']::uuid[]) as tr \gset
select is((select document_ids from notary_transmissions where id = :'tr'),
          array[:'titre', :'dpe']::uuid[], 'seller_a: the order given is kept (the order of the file)');
select is(notary_transmission_prepare(:'prop', array[:'dpe', :'titre']::uuid[]), :'tr'::uuid,
          'seller_a: the same documents in another order, the same preparation');
select is((select status || ':' || (document_ids = array[:'dpe', :'titre']::uuid[])::text
             from notary_transmissions where id = :'tr'),
          'draft:true', 'seller_a: its status kept, the new order kept');
select is(notary_transmission_prepare(:'prop', array[:'titre', :'dpe']::uuid[]), :'tr'::uuid,
          'seller_a: back to the order of the file');
select notary_transmission_send(:'tr') as token \gset
select is((select summary->'offer' from notary_transmissions where id = :'tr'), 'null'::jsonb,
          'seller_a: no accepted offer, no offer in the summary');
select ok((select summary::text !~ 'chloe@example.test|Chloé|0600000000'
             from notary_transmissions where id = :'tr'),
          'seller_a: nothing of the buyer before the acceptance');
select is((select summary->'sellers'->0->>'email' || '|' || (summary->'sellers'->0->>'phone')
                  || '|' || (summary->'sellers'->0->>'last_name')
             from notary_transmissions where id = :'tr'),
          'seller_a@rls.leenkey.test|0611223344|Lenoir', 'seller_a: the seller and their contact details');
select is((select (summary->'property'->>'carrez_m2') || '|' || (summary->'property'->>'copro_lots')
                  || '|' || (summary->'notary'->>'email')
             from notary_transmissions where id = :'tr'),
          '60.50|24|c.durand@notaires.test', 'seller_a: the property and the notary in the summary');
select is((select offer_id from notary_transmissions where id = :'tr'), null,
          'seller_a: no offer attached');

-- Who reads the summary.
select isnt((select summary from notary_transmissions where id = :'tr'), null,
            'seller_a: reads the summary of their file');
\set who admin
\ir _as.psql
select isnt((select summary from notary_transmissions where id = :'tr'), null,
            'admin: reads the summary');
select ok((select notary_transmission_details(:'tr') ? 'summary'), 'admin: the details of a file');
\set who seller_b
\ir _as.psql
select is((select count(*)::int from notary_transmissions where id = :'tr'), 0,
          'seller_b: never the summary of seller_a');
select throws_ok(format($$select notary_transmission_details(%L)$$, :'tr'),
                 '42501', null, 'seller_b: never the details of the file of seller_a');
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from notary_transmissions where id = :'tr'), 0,
          'buyer_c: never the summary, though they offered');
select throws_ok(format($$select notary_transmission_details(%L)$$, :'tr'),
                 '42501', null, 'buyer_c: never the details');
\set who anon
\ir _as.psql
select throws_ok('select summary from notary_transmissions', '42501', null,
                 'anon: never the table');
select throws_ok(format($$select notary_transmission_details(%L)$$, :'tr'),
                 '42501', null, 'anon: never the details');

-- The link: numbered pieces, their date when read well, no title, no path.
select is((select string_agg((d->>'piece_number') || ':' || (d->>'type') || ':'
                             || coalesce(d->>'document_date', '-'), ',' order by (d->>'piece_number')::int)
             from jsonb_array_elements(notary_transmission_by_token(:'token')->'documents') d),
          '1:titre_propriete:-,2:dpe:2025-03-14',
          'anon: the pieces numbered in the order of the file, the date read when the file reads well');
select is((select count(*)::int
             from jsonb_array_elements(notary_transmission_by_token(:'token')->'documents') d
            where d ? 'title' or d ? 'storage_path'), 0,
          'anon: never the title typed by the seller nor a path');
select is(notary_transmission_by_token(:'token')->'offer', 'null'::jsonb, 'anon: no offer yet');
select is(notary_transmission_by_token(:'token')->'summary'->'offer', 'null'::jsonb,
          'anon: the summary without a buyer');
select is((select string_agg(piece_number || ':' || type, ',' order by piece_number)
             from notary_transmission_files(:'token')),
          '1:titre_propriete,2:dpe', 'anon: the files in the same order, numbered');
select is((select count(*)::int from notary_transmission_offer(:'token')), 0,
          'anon: no offer to download');

-- ===========================================================================
-- The offer accepted, the file completed
-- ===========================================================================
\set who seller_a
\ir _as.psql
\o /dev/null
select offer_answer(:'offer', true, true);
\o
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'foreign_doc'),
                 '22023', null, 'seller_a: never a document of another property');
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'dpe'),
                 '22023', null, 'seller_a: never a piece already in the file');
select throws_ok(format($$select notary_transmission_add_documents(%L, '{}'::uuid[])$$, :'tr'),
                 '22023', null, 'seller_a: never nothing');
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[], array[%L]::uuid[])$$,
                        :'tr', :'erp', :'dpe'),
                 '22023', null, 'seller_a: a piece is replaced by a document of its type only');
\set who seller_b
\ir _as.psql
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'erp'),
                 '42501', null, 'seller_b: never completes the file of seller_a');
\set who buyer_c
\ir _as.psql
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'erp'),
                 '42501', null, 'buyer_c: never completes a file');
\set who anon
\ir _as.psql
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'erp'),
                 '42501', null, 'anon: never completes a file');

reset role;
update notary_transmissions set expires_at = now() + interval '2 days' where id = :'tr';
delete from notifications where type = 'notary.completed' and data->>'transmission_id' = :'tr';
\set who seller_a
\ir _as.psql
select is(notary_transmission_add_documents(:'tr', array[:'erp']::uuid[])->'added',
          jsonb_build_array(:'erp'), 'seller_a: adds a piece to the file sent');
select is((select status || '|' || (expires_at > now() + interval '29 days')::text
                  || '|' || (completed_at is not null)::text || '|' || (offer_id = :'offer')::text
             from notary_transmissions where id = :'tr'),
          'sent|true|true|true', 'seller_a: still sent, 30 days again, the accepted offer attached');
select is((select summary->'offer'->>'price_cents' from notary_transmissions where id = :'tr'),
          '33800000', 'seller_a: the summary has the accepted price');
select is((select string_agg((b->>'first_name') || ' ' || (b->>'last_name') || ' ' || (b->>'email')
                             || ' ' || (b->>'phone'), ',')
             from notary_transmissions t, jsonb_array_elements(t.summary->'offer'->'buyers') b
            where t.id = :'tr'),
          'Chloé Martin chloe@example.test 0600000000,Paul Martin paul@example.test 0611111111',
          'seller_a: the buyers and co-buyers once the offer is accepted');
select ok((select summary->'offer'->>'accepted_at' is not null
                  and summary->'offer'->>'financing_status' is not null
                  and (summary->'offer'->>'condition_prior_sale')::boolean
             from notary_transmissions where id = :'tr'),
          'seller_a: the acceptance, the financing declared and the conditions');
select ok((select summary::text !~ '1990-04-12|3 rue Verte' from notary_transmissions where id = :'tr'),
          'seller_a: never the birth date nor the address of a buyer');
reset role;
select is((select count(*)::int from notifications
            where profile_id = tests.uid('admin') and type = 'notary.completed'
              and data->>'transmission_id' = :'tr'), 1,
          'admin: told that the file was completed');

\set who anon
\ir _as.psql
select is((select (o->>'piece_number') || ':' || (o->>'reference')
             from (select notary_transmission_by_token(:'token')->'offer' as o) x),
          '1:' || :'offer_ref',
          'anon: the same link, the offer as the piece 1');
select is((select string_agg(piece_number || ':' || type, ',' order by piece_number)
             from notary_transmission_files(:'token')),
          '2:titre_propriete,3:dpe,4:erp', 'anon: the documents numbered after the offer, the new one last');
select is((select (buyer_identity->>'email') || '|' || price_cents || '|' || (answered_at is not null)::text
             from notary_transmission_offer(:'token')),
          'chloe@example.test|33800000|true', 'anon: the accepted offer for its PDF');
select is((select count(*)::int from notary_transmission_offer(:'token', false)), 1,
          'anon: the offer for a ZIP');

\set who seller_a
\ir _as.psql
select is((select count(*)::int from notary_transmission_openings
            where transmission_id = :'tr' and kind = 'offer'), 1,
          'seller_a: the opening of the offer, once (not for the ZIP)');
-- Replaced: the newer DPE takes the place and the number of the old one.
reset role;
insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes)
values (:'prop', tests.uid('seller_a'), 'dpe', 'DPE 2026',
        :'prop' || '/sale/' || gen_random_uuid()::text || '.pdf', 'application/pdf', 1000)
returning id as dpe2 \gset
\set who seller_a
\ir _as.psql
select is(notary_transmission_add_documents(:'tr', array[:'dpe2', :'carrez']::uuid[], array[:'dpe']::uuid[])->'replaced',
          jsonb_build_array(:'dpe'), 'seller_a: replaces the old DPE');
select is((select document_ids from notary_transmissions where id = :'tr'),
          array[:'titre', :'dpe2', :'erp', :'carrez']::uuid[],
          'seller_a: the new DPE in the place of the old one, the other piece last');
\set who anon
\ir _as.psql
select is((select count(*)::int from notary_transmission_files(:'token', :'dpe')), 0,
          'anon: the piece replaced is no longer served');
select is((select piece_number from notary_transmission_files(:'token', :'dpe2')), 3,
          'anon: the new one has its number');

-- Cut or expired: nothing is added.
reset role;
update notary_transmissions set expires_at = now() - interval '1 minute' where id = :'tr';
\set who seller_a
\ir _as.psql
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'carrez'),
                 'LKN03', null, 'seller_a: never on an expired link');
reset role;
update notary_transmissions set expires_at = now() + interval '10 days' where id = :'tr';
\set who seller_a
\ir _as.psql
\o /dev/null
select notary_transmission_revoke(:'tr');
\o
select throws_ok(format($$select notary_transmission_add_documents(%L, array[%L]::uuid[])$$, :'tr', :'carrez'),
                 'LKN03', null, 'seller_a: never on a link cut');
select notary_transmission_resend(:'tr') as token2 \gset
\set who anon
\ir _as.psql
select is((select count(*)::int from notary_transmission_offer(:'token')), 0,
          'anon: the old link gives no offer');
select is((notary_transmission_by_token(:'token2')->'summary'->'offer'->>'reference'),
          :'offer_ref',
          'anon: « Renvoyer » carries the accepted offer in its summary');

-- ===========================================================================
-- Privileges
-- ===========================================================================
reset role;
select is(has_function_privilege('authenticated', 'public.notary_summary_build(uuid, uuid)', 'execute'),
          false, 'the summary is built by the functions of the seller only');
select is(has_function_privilege('authenticated', 'public.notary_pieces(uuid)', 'execute'),
          false, 'the pieces with their paths are internal');
select is(has_function_privilege('anon', 'public.notary_transmission_files(text, uuid)', 'execute'),
          true, 'anon: the files of a link, by its token');

select * from finish();
rollback;
