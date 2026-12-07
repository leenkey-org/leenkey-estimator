-- « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
-- 2026-12-08): what was told to a seller about the documents of their sale
-- file (document_freshness_notices) is written by the daily task alone
-- (service role, document_freshness_notify), once per document and per
-- event, once per file incomplete; read by the team, by nobody else (the
-- seller reads the notification). What the task reads
-- (document_freshness_candidates) is for the service role only. Fixtures in
-- postal code 99978: the file passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(42);
\ir _plan.psql

-- seller_a: a flat (in a co-ownership) with an old DPE read by the
-- assistant, a PV d'AG read as illegible (no date), a title deed (never
-- ages); seller_b: a flat without a document.
\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '3 rue des Échéances', '99978', 'Datevile', 60, 3)
returning id as prop \gset
\set who seller_b
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'appartement', '4 rue des Échéances', '99978', 'Datevile', 40, 2)
returning id as prop_b \gset

reset role;
insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes,
                       analysis, analyzed_at)
values (:'prop', tests.uid('seller_a'), 'dpe', 'DPE ancien',
        :'prop' || '/sale/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000,
        '{"quality": "ok", "date": "2012-01-10"}', now())
returning id as dpe \gset
insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes,
                       analysis, analyzed_at)
values (:'prop', tests.uid('seller_a'), 'pv_ag', 'PV 2024',
        :'prop' || '/sale/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000,
        '{"quality": "illegible", "date": "2024-06-01"}', now())
returning id as pv \gset
insert into documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes)
values (:'prop', tests.uid('seller_a'), 'titre_propriete', 'Titre',
        :'prop' || '/sale/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000)
returning id as deed \gset

-- ===========================================================================
-- What the task reads: the service role only
-- ===========================================================================
set local role service_role;
create temp table candidates as
  select * from document_freshness_candidates('{taxe_fonciere,appel_charges,pv_ag}')
   where property_id in (:'prop', :'prop_b');
reset role;
grant all on candidates to authenticated, anon, service_role;
select is((select array_agg(document_type::text order by document_type::text) from candidates),
          array['dpe', 'pv_ag'],
          'the task reads the documents that age or have a rule of the code, never the others');
select is((select document_date || '|' || validity_months || '|' || requirement
             from candidates where document_id = :'dpe'),
          '2012-01-10|120|required', 'with the date read and the validity of its rule');
select is((select document_date from candidates where document_id = :'pv'), null,
          'no date from a document the assistant could not read as it is');
select is((select property_type::text || '|' || title from candidates where document_id = :'pv'),
          'appartement|PV 2024', 'and the type of the property, the name of the document');

\set who seller_a
\ir _as.psql
select throws_ok($$select * from document_freshness_candidates('{pv_ag}')$$, '42501', null,
                 'seller_a: never reads what the task reads');
\set who admin
\ir _as.psql
select throws_ok($$select * from document_freshness_candidates('{pv_ag}')$$, '42501', null,
                 'admin: neither');
\set who anon
\ir _as.psql
select throws_ok($$select * from document_freshness_candidates('{pv_ag}')$$, '42501', null,
                 'anon: neither');

-- ===========================================================================
-- A client never tells, never writes what was told
-- ===========================================================================
\set who seller_a
\ir _as.psql
select throws_ok(format($$select document_freshness_notify(%L, 'dpe', 'expired', %L)$$, :'prop', :'dpe'),
                 '42501', null, 'seller_a: never tells by themselves');
select throws_ok(format($$insert into document_freshness_notices (property_id, document_id, document_type, event)
                          values (%L, %L, 'dpe', 'expired')$$, :'prop', :'dpe'),
                 '42501', null, 'seller_a: never writes a notice');
\set who admin
\ir _as.psql
select throws_ok(format($$select document_freshness_notify(%L, 'dpe', 'expired', %L)$$, :'prop', :'dpe'),
                 '42501', null, 'admin: never tells from the back office');
select throws_ok(format($$insert into document_freshness_notices (property_id, document_id, document_type, event)
                          values (%L, %L, 'dpe', 'expired')$$, :'prop', :'dpe'),
                 '42501', null, 'admin: never writes a notice');
\set who anon
\ir _as.psql
select throws_ok(format($$select document_freshness_notify(%L, 'dpe', 'expired', %L)$$, :'prop', :'dpe'),
                 '42501', null, 'anon: never tells');

-- ===========================================================================
-- The task tells once
-- ===========================================================================
reset role;
set local role service_role;
select is(document_freshness_notify(:'prop', 'dpe', 'expired', :'dpe',
                                    '{"reason": "validity", "date": "2012-01-10", "valid_until": "2022-01-09", "months": 120}'),
          true, 'the task tells a document to refresh');
select is(document_freshness_notify(:'prop', 'dpe', 'expired', :'dpe', '{"reason": "validity"}'),
          false, 'once: the same document and the same event tell nothing more');
select is(document_freshness_notify(:'prop', 'pv_ag', 'incomplete', null,
                                    '{"reason": "minutes_count", "filed": 1, "expected": 3}'),
          true, 'a file incomplete is told');
select is(document_freshness_notify(:'prop', 'pv_ag', 'incomplete'), false,
          'once, while it stays incomplete');
-- Its own words win over the facts of the task.
select is(document_freshness_notify(:'prop', 'dpe', 'expiring', :'dpe',
                                    '{"event": "expired", "document_title": "Faux", "property_id": "x"}'),
          true, 'another event of the same document is told');
select throws_ok(format($$select document_freshness_notify(%L, 'pv_ag', 'incomplete', %L)$$, :'prop', :'pv'),
                 '22023', null, 'a file incomplete is about its type, not a document');
select throws_ok(format($$select document_freshness_notify(%L, 'dpe', 'expired')$$, :'prop'),
                 '22023', null, 'a document expired names its document');
select throws_ok(format($$select document_freshness_notify(%L, 'dpe', 'perime', %L)$$, :'prop', :'dpe'),
                 '22023', null, 'an event of the list only');
select throws_ok(format($$select document_freshness_notify(%L, 'dpe', 'expired', %L, '[1]')$$, :'prop', :'dpe'),
                 '22023', null, 'facts as an object only');
select is(document_freshness_notify(:'prop_b', 'dpe', 'expired', :'dpe'), false,
          'never about the document of another property');
select is(document_freshness_notify(:'prop', 'amiante', 'expired', :'dpe'), false,
          'never a document under another type');
reset role;

select is((select count(*)::int from document_freshness_notices where property_id = :'prop'), 3,
          'three notices kept');
select is((select count(*)::int from notifications
            where profile_id = tests.uid('seller_a') and type = 'document.to_refresh'
              and data->>'property_id' = :'prop'),
          3, 'three notifications to the seller, one per notice');
select is((select data->>'document_title' || '|' || (data->>'valid_until') || '|' || link || '|'
                  || group_key || '|' || (email_after is not null)::text
             from notifications
            where profile_id = tests.uid('seller_a') and type = 'document.to_refresh'
              and data->>'event' = 'expired' and data->>'document_id' = :'dpe'),
          'DPE ancien|2022-01-09|/vendeur/biens/' || :'prop' || '/documents|document-refresh:'
            || :'prop' || '|true',
          'with the document, its end, the tab and one email per property');
select is((select data->>'event' || '|' || (data->>'document_title') || '|' || (data->>'property_id')
             from notifications
            where profile_id = tests.uid('seller_a') and type = 'document.to_refresh'
              and data->>'document_id' = :'dpe' and data->>'event' = 'expiring'),
          'expiring|DPE ancien|' || :'prop', 'the facts of the base win over those of the task');
select is((select count(*)::int from notifications
            where profile_id <> tests.uid('seller_a') and type = 'document.to_refresh'
              and data->>'property_id' in (:'prop', :'prop_b')),
          0, 'nobody else is told');

-- ===========================================================================
-- Who reads what was told: the team only
-- ===========================================================================
\set who seller_a
\ir _as.psql
select is((select count(*)::int from document_freshness_notices), 0,
          'seller_a: reads no notice, even of their property');
select throws_ok(format($$delete from document_freshness_notices where property_id = %L$$, :'prop'),
                 '42501', null, 'seller_a: never forgets one');
select throws_ok(format($$update document_freshness_notices set event = 'expiring' where property_id = %L$$, :'prop'),
                 '42501', null, 'seller_a: never changes one');
\set who seller_b
\ir _as.psql
select is((select count(*)::int from document_freshness_notices), 0, 'seller_b: reads none');
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from document_freshness_notices), 0, 'buyer_c: reads none');
\set who buyer_d
\ir _as.psql
select is((select count(*)::int from document_freshness_notices), 0, 'buyer_d: reads none');
\set who anon
\ir _as.psql
select throws_ok('select count(*) from document_freshness_notices', '42501', null, 'anon: reads none');
\set who admin
\ir _as.psql
select is((select count(*)::int from document_freshness_notices where property_id = :'prop'), 3,
          'admin: reads them');
select throws_ok(format($$delete from document_freshness_notices where property_id = %L$$, :'prop'),
                 '42501', null, 'admin: never forgets one');

-- ===========================================================================
-- A file no longer incomplete is forgotten by the task, then told again
-- ===========================================================================
reset role;
set local role service_role;
select lives_ok(format($$delete from document_freshness_notices
                          where property_id = %L and document_type = 'pv_ag' and event = 'incomplete'$$,
                        :'prop'),
                'the task forgets a file no longer incomplete');
select is(document_freshness_notify(:'prop', 'pv_ag', 'incomplete'), true,
          'incomplete again: told again');
reset role;

-- A document deleted is no longer read, nor told.
update documents set deleted_at = now() where id = :'pv';
set local role service_role;
select is((select count(*)::int from document_freshness_candidates('{pv_ag}') where document_id = :'pv'), 0,
          'a document deleted is not read');
reset role;
update documents set deleted_at = now() where id = :'dpe';
set local role service_role;
select is(document_freshness_notify(:'prop', 'dpe', 'expired', :'dpe'), false,
          'nor told');
reset role;
-- A property deleted: nothing is read of it.
update properties set deleted_at = now() where id = :'prop';
set local role service_role;
select is((select count(*)::int from document_freshness_candidates('{pv_ag}') where property_id = :'prop'), 0,
          'nothing of a property deleted');
reset role;

select * from finish();
rollback;
