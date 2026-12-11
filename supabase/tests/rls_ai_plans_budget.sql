-- « IA par formule, quotas, budget » (DECISIONS.md 2026-12-10). The right
-- `ai_extended` and what reads it: the level of the analysis decided by the
-- queue (a quick read without it, the full analysis with it or for a
-- document filed before the rule), a quick read that holds nothing but its
-- type, its date, its validity and its quality, its full analysis after an
-- upgrade; the assistant of a buyer reads the documents of a property with
-- the right only, and is told how many it may not read; the tokens of the
-- month for the team and the daily task; the alerts of the budget, read by
-- the team only. Fixtures in postal code 99966.
begin;
\ir _helpers.psql
select plan(50);
\ir _plan.psql

-- The plans and the right, as the seed and the migration give them.
insert into plans (code, name, tagline, price_cents, description, features, position) values
  ('autonomie', 'Autonomie', 'Tous les outils.', 0, 'Gratuit', '{}', 1),
  ('accompagne', 'Accompagné', 'Un conseiller.', 99000, 'Accompagné', '{Conseiller}', 2),
  ('serenite', 'Sérénité', 'Jusqu''à la signature.', 150000, 'Sérénité', '{Dossier}', 3)
on conflict (code) do nothing;
insert into plan_entitlements (plan, feature) values
  ('accompagne', 'ai_extended'), ('serenite', 'ai_extended')
on conflict do nothing;

-- seller_a: a property under Autonomie, one under Accompagné; seller_b: one
-- under Autonomie whose documents are shared with buyer_c.
reset role;
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '1 rue des Formules', '99966', 'Planville', 60, 3)
returning id as free \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '2 rue des Formules', '99966', 'Planville', 110, 5)
returning id as paid \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'maison', '3 rue des Formules', '99966', 'Planville', 90, 4)
returning id as other \gset
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at)
values (:'paid', tests.uid('seller_a'), 'accompagne', 99000, now() - interval '2 days');

-- Nothing else waits in the queue while this file runs (a seeded base).
update documents set analysis_attempts = 3 where analyzed_at is null and analysis_attempts < 3;

create function pg_temp.doc(p_property uuid, p_type text, p_title text) returns uuid
language sql as $$
  insert into public.documents (property_id, owner_id, type, title, storage_path, mime_type, size_bytes)
  select p.id, p.owner_id, p_type::public.document_type, p_title,
         p.id::text || '/sale/' || gen_random_uuid()::text || '.pdf', 'application/pdf', 1000
    from public.properties p where p.id = p_property
  returning id;
$$;
select pg_temp.doc(:'free', 'dpe', 'DPE Autonomie') as free_doc,
       pg_temp.doc(:'paid', 'dpe', 'DPE Accompagné') as paid_doc \gset
-- Filed before the rule (the migration gave it « full »), not read yet.
select pg_temp.doc(:'free', 'erp', 'ERP ancien') as old_doc \gset
update documents set analysis_level = 'full', created_at = now() - interval '1 day' where id = :'old_doc';

select '{"type_detected": "dpe", "date": "2024-03-12", "valid_until": "2034-03-11",
         "quality": "ok", "quality_note": null}' as quick_ok,
       '{"type_detected": "dpe", "date": "2024-03-12", "valid_until": null, "quality": "ok",
         "quality_note": null, "summary_seller": "Un résumé."}' as quick_more,
       '{"type_detected": "dpe", "date": "2024-03-12", "key_facts": [], "points_of_attention": [],
         "summary_seller": "Résumé vendeur.", "summary_buyer": "Résumé acquéreur.",
         "public_facts": {}, "quality": "ok", "quality_note": null}' as full_ok \gset

-- ===========================================================================
-- The right
-- ===========================================================================
select ok('ai_extended' = any(enum_range(null::plan_feature)::text[]), 'plan_feature has ai_extended');
select is((select array_agg(plan::text order by plan::text) from plan_entitlements where feature = 'ai_extended'),
          array['accompagne', 'serenite'], 'Accompagné and Sérénité have it, Autonomie not');
\set who seller_a
\ir _as.psql
select is(has_entitlement(:'paid', 'ai_extended'), true, 'seller_a: their paid property has it');
select is(has_entitlement(:'free', 'ai_extended'), false, 'seller_a: their free property has not');
reset role;
select is(has_function_privilege('authenticated', 'public.property_has_feature(uuid, plan_feature)', 'execute'),
          false, 'property_has_feature: never a client');
select is(has_function_privilege('anon', 'public.property_has_feature(uuid, plan_feature)', 'execute'),
          false, 'nor a visitor');
select is(has_function_privilege('service_role', 'public.property_has_feature(uuid, plan_feature)', 'execute'),
          true, 'the service role may');
select is(has_column_privilege('authenticated', 'public.documents', 'analysis_level', 'select'), false,
          'the level of an analysis is not a readable column');

-- ===========================================================================
-- The level decided by the queue
-- ===========================================================================
set local role service_role;
create temp table claimed as select * from document_analysis_claim(3);
reset role;
grant all on claimed to authenticated, anon, service_role;
select is((select level from claimed where document_id = :'free_doc'), 'quick',
          'a document of a property without the right: a quick read');
select is((select level from claimed where document_id = :'paid_doc'), 'full',
          'a document of a property with the right: the full analysis');
select is((select level from claimed where document_id = :'old_doc'), 'full',
          'a document filed before the rule: the full analysis, whatever the plan');

set local role service_role;
select throws_ok(format($$select document_analysis_record(%L, %L::jsonb, 'quick')$$, :'free_doc', :'quick_more'),
                 '22023', null, 'a quick read holds no summary');
select throws_ok(format($$select document_analysis_record(%L, %L::jsonb, 'partial')$$, :'free_doc', :'quick_ok'),
                 '22023', null, 'a level is quick or full');
select is(document_analysis_record(:'free_doc', :'quick_ok'::jsonb, 'quick'), true, 'the quick read is recorded');
select is(document_analysis_record(:'paid_doc', :'full_ok'::jsonb), true, 'the full analysis is recorded (full by default)');
select is(document_analysis_record(:'paid_doc', :'quick_ok'::jsonb, 'quick'), false,
          'nothing replaces a full analysis, a quick read the least');
reset role;
select is((select analysis_level || '|' || analysis_attempts from documents where id = :'free_doc'), 'quick|0',
          'a quick read gives back the attempts of its document');

\set who seller_a
\ir _as.psql
select is((select level || '|' || status || '|' || upgrading::text || '|' || (analysis->>'valid_until')
             from document_analyses(:'free') where document_id = :'free_doc'),
          'quick|done|false|2034-03-11', 'seller_a reads the quick read with its level');
select is((select level from document_analyses(:'paid') where document_id = :'paid_doc'), 'full',
          'and the full analysis with its own');
select is((select level from seller_document_analyses(array[:'free']::uuid[]) where document_id = :'free_doc'),
          'quick', 'the overview of the space reads it too');

-- A quick read is never taken again while the property has not the right.
set local role service_role;
select is((select count(*)::int from document_analysis_claim(3) where document_id = :'free_doc'), 0,
          'a quick read stays one under Autonomie');

-- ===========================================================================
-- An upgrade: the quick reads are taken again for their full analysis
-- ===========================================================================
reset role;
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at)
values (:'free', tests.uid('seller_a'), 'serenite', 150000, now());
\set who seller_a
\ir _as.psql
select is((select upgrading from document_analyses(:'free') where document_id = :'free_doc'), true,
          'after an upgrade, the seller reads that the full analysis is on its way');
set local role service_role;
create temp table upgraded as select * from document_analysis_claim(3);
reset role;
grant all on upgraded to authenticated, anon, service_role;
select is((select level from upgraded where document_id = :'free_doc'), 'full',
          'the quick read is claimed again, for its full analysis');
select is((select analyzed_at is not null and analysis->>'valid_until' = '2034-03-11' from documents where id = :'free_doc'),
          true, 'its quick read stays meanwhile');
set local role service_role;
select is(document_analysis_record(:'free_doc', :'full_ok'::jsonb, 'full'), true, 'the full analysis replaces it');
reset role;
select is((select analysis_level || '|' || (analysis->>'summary_buyer') from documents where id = :'free_doc'),
          'full|Résumé acquéreur.', 'the document now has its full analysis');

-- A full analysis that fails keeps the quick read.
select pg_temp.doc(:'free', 'erp', 'ERP lu vite') as quick_kept \gset
update documents set analysis = :'quick_ok'::jsonb, analyzed_at = now(), analysis_level = 'quick',
                     analysis_attempts = 0
 where id = :'quick_kept';
set local role service_role;
select is((select level from document_analysis_claim(3) where document_id = :'quick_kept'), 'full',
          'another quick read claimed for its full analysis');
select lives_ok(format($$select document_analysis_fail(%L, 'refused', true)$$, :'quick_kept'),
                'its full analysis fails for good');
reset role;
select is((select analysis_level || '|' || analysis_attempts || '|' || (analyzed_at is not null)::text
             from documents where id = :'quick_kept'),
          'quick|3|true', 'the quick read stays, not taken again');

-- A type changed: a quick read goes with its level; a full analysis stays full.
update documents set type = 'amiante' where id = :'quick_kept';
update documents set type = 'amiante' where id = :'paid_doc';
select is((select coalesce(analysis_level, '-') from documents where id = :'quick_kept'), '-',
          'a quick read of another type: its level is decided again');
select is((select analysis_level from documents where id = :'paid_doc'), 'full',
          'a full analysis of another type: full again');

-- ===========================================================================
-- The buyers
-- ===========================================================================
-- seller_b (Autonomie): a full analysis written before the rule, a quick read.
select pg_temp.doc(:'other', 'carrez', 'Carrez analysé') as other_full,
       pg_temp.doc(:'other', 'erp', 'ERP lu vite') as other_quick \gset
update documents set analysis = :'full_ok'::jsonb, analyzed_at = now(), analysis_level = 'full'
 where id = :'other_full';
update documents set analysis = :'quick_ok'::jsonb, analyzed_at = now(), analysis_level = 'quick'
 where id = :'other_quick';
-- seller_a (now Sérénité): the full analysis of free_doc.
insert into document_shares (document_id, buyer_id) values
  (:'other_full', tests.uid('buyer_c')), (:'other_quick', tests.uid('buyer_c')),
  (:'free_doc', tests.uid('buyer_c'));

select is(has_function_privilege('anon', 'public.shared_document_answers_withheld(uuid)', 'execute'), false,
          'anon has no right to execute the count');
\set who buyer_c
\ir _as.psql
select is((select array_agg(title order by title) from shared_document_answers()), array['DPE Autonomie'],
          'buyer_c: the assistant reads the documents of a property with the right only');
select is(shared_document_answers_withheld(), 2,
          'buyer_c: and is told how many shared documents it may not read');
select is((select array_agg(title order by title) from shared_document_summaries()),
          array['Carrez analysé', 'DPE Autonomie'],
          'buyer_c: the summaries of full analyses stay readable on their page, whatever the plan');
select is((select count(*)::int from shared_document_summaries() where document_id = :'other_quick'), 0,
          'a quick read gives no summary to a buyer');
\set who buyer_d
\ir _as.psql
select is(shared_document_answers_withheld(), 0, 'buyer_d: nothing shared, nothing withheld');
\set who seller_b
\ir _as.psql
select is(shared_document_answers_withheld(), 0, 'seller_b: their own documents are not counted');

-- ===========================================================================
-- The tokens of the month
-- ===========================================================================
reset role;
insert into ai_conversations (profile_id, context, kind, property_id)
values (tests.uid('seller_a'), 'seller', 'document_analysis', :'paid')
returning id as conversation \gset
insert into ai_messages (conversation_id, role, content, model, input_tokens, output_tokens) values
  (:'conversation', 'assistant', '{"usage": {"cacheReadInputTokens": 100, "cacheCreationInputTokens": 10}}',
   'model-budget-test', 76000, 2600),
  (:'conversation', 'assistant', '{}', 'model-budget-test', 1000, 100),
  (:'conversation', 'user', '{}', 'model-budget-test', 999999, 999999);
insert into ai_messages (conversation_id, role, content, model, input_tokens, output_tokens, created_at)
values (:'conversation', 'assistant', '{}', 'model-budget-test', 500000, 50000, now() - interval '40 days');

\set who anon
\ir _as.psql
select throws_ok('select * from ai_month_usage()', '42501', null, 'anon: no tokens of the month');
\set who seller_a
\ir _as.psql
select throws_ok('select * from ai_month_usage()', '42501', null, 'seller_a: the team only');
\set who admin
\ir _as.psql
select is((select answers || '|' || input_tokens || '|' || output_tokens || '|' || cache_read_tokens || '|' || cache_write_tokens
             from ai_month_usage() where model = 'model-budget-test'),
          '2|77000|2700|100|10', 'admin: the answers of this month, by model, cache included');
reset role;
set local role service_role;
select is((select answers::int from ai_month_usage() where model = 'model-budget-test'), 2,
          'the daily task reads them too');
select is((select answers::int from ai_month_usage(((now() - interval '40 days') at time zone 'Europe/Paris')::date)
            where model = 'model-budget-test'), 1, 'any month asked');

-- ===========================================================================
-- The alerts of the budget
-- ===========================================================================
reset role;
select is((select relrowsecurity from pg_class where oid = 'public.ai_budget_alerts'::regclass), true,
          'ai_budget_alerts has RLS');
set local role service_role;
insert into ai_budget_alerts (month, threshold_usd, estimated_usd) values ('2099-12-01', 50, 52.10);
select throws_ok($$insert into ai_budget_alerts (month, threshold_usd, estimated_usd) values ('2099-12-01', 50, 60)$$,
                 '23505', null, 'one alert per month and threshold');
select throws_ok($$insert into ai_budget_alerts (month, threshold_usd, estimated_usd) values ('2099-12-15', 80, 81)$$,
                 '23514', null, 'a month is its first day');
\set who admin
\ir _as.psql
select is((select count(*)::int from ai_budget_alerts where month = '2099-12-01'), 1, 'admin: reads the alerts');
select throws_ok($$insert into ai_budget_alerts (month, threshold_usd, estimated_usd) values ('2099-11-01', 50, 50)$$,
                 '42501', null, 'admin: never writes one (the daily task does)');
\set who seller_a
\ir _as.psql
select is((select count(*)::int from ai_budget_alerts), 0, 'seller_a: reads no alert');
\set who anon
\ir _as.psql
select throws_ok('select count(*) from ai_budget_alerts', '42501', null, 'anon: cannot read them');

select * from finish();
rollback;
