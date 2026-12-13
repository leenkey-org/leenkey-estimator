-- Tasks of the sale ticked from the data (DECISIONS.md 2026-12-13,
-- 20261214120000_sale_tasks_auto.sql): the price sent with the listing, the
-- notary known (and unticked when removed), the file sent to the notary
-- (kept once sent), the avant-contrat filed; never by hand by the seller,
-- never for the property of someone else; a task a person ticked never
-- unticked by the data; the plan switched, its template from the data; the
-- team marks two of them from a case. Fixtures in postal code 99983: the
-- file passes on an empty and on a seeded database.
begin;
\ir _helpers.psql
select plan(33);
\ir _plan.psql

-- The templates as the seed loads them (codes, events, owners), when
-- missing: the file runs on an empty or a seeded database.
insert into plans (code, name, tagline, price_cents, description, features, position) values
  ('autonomie', 'Autonomie', 'Tous les outils pour vendre vous-même.', 0, 'Gratuit', '{}', 1),
  ('accompagne', 'Accompagné', 'Vous vendez. Nous vous accompagnons.', 99000, 'Accompagné', '{}', 2)
on conflict (code) do nothing;
insert into sale_steps (plan, code, position, title, description, owner)
select pl.plan, s.code, s.position, s.title, s.title, 'seller'
from (values ('autonomie'::plan_code), ('accompagne')) as pl(plan)
cross join (values ('prepare', 1, 'Préparer ma vente'), ('publish', 2, 'Créer et publier mon annonce'),
                   ('contacts_visits', 3, 'Gérer mes contacts et mes visites'),
                   ('offers', 4, 'Recevoir et négocier mes offres'),
                   ('notary', 5, 'Préparer ma vente avec le notaire'), ('closing', 6, 'Finaliser ma vente'))
     as s(code, position, title)
on conflict (plan, code) do nothing;
insert into sale_step_tasks (step_id, code, title, auto_trigger, required, position, owner)
select st.id, t.code, t.code, t.event, t.owner <> 'leenkey', t.position, t.owner
from sale_steps st
join (values
  ('prepare', 'checklist_viewed', 'documents.checklist_viewed', 'seller', 4, 'A,C'),
  ('prepare', 'price_strategy', 'listing.price_confirmed', 'seller', 6, 'C'),
  ('publish', 'listing_written', 'listing.draft_complete', 'seller', 1, 'A,C'),
  ('publish', 'listing_submitted', 'listing.submitted', 'seller', 2, 'A,C'),
  ('notary', 'notary_chosen', 'notary.chosen', 'seller', 1, 'A,C'),
  ('notary', 'notary_file_sent', 'notary.file_sent', 'seller', 3, 'A,C'),
  ('notary', 'precontract_signed', 'precontract.signed', 'both', 4, 'A,C'))
  as t(step_code, code, event, owner, position, plans)
  on t.step_code = st.code
 and (st.plan = 'autonomie' and t.plans like '%A%' or st.plan = 'accompagne' and t.plans like '%C%')
on conflict (step_id, code) do nothing;

create function tests.done(p_property uuid, p_code text) returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from sale_task_status st
                   join sale_step_tasks t on t.id = st.task_id
                   join sale_steps s on s.id = t.step_id
                   join sale_progress sp on sp.property_id = st.property_id and sp.plan = s.plan
                  where st.property_id = p_property and t.code = p_code and st.done_at is not null);
$$;
create function tests.step(p_property uuid) returns text
language sql security definer set search_path = public as $$
  select current_step_code from sale_progress where property_id = p_property;
$$;
create function tests.task(p_property uuid, p_code text) returns uuid
language sql security definer set search_path = public as $$
  select t.id from sale_step_tasks t
    join sale_steps s on s.id = t.step_id
    join sale_progress sp on sp.plan = s.plan and sp.property_id = p_property
   where t.code = p_code;
$$;
grant execute on function tests.done(uuid, text), tests.step(uuid), tests.task(uuid, text)
  to authenticated;

-- seller_a: a property in Accompagné (a), one in Autonomie (f); seller_b: one (b).
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '1 rue des Tâches', '99983', 'Actevile', 60, 3)
returning id as prop_a \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '2 rue des Tâches', '99983', 'Actevile', 90, 4)
returning id as prop_f \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'appartement', '3 rue des Tâches', '99983', 'Actevile', 40, 2)
returning id as prop_b \gset
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at)
values (:'prop_a', tests.uid('seller_a'), 'accompagne', 99000, now());
select is((select plan::text from sale_progress where property_id = :'prop_a'), 'accompagne',
          'the sale of prop_a is in Accompagné');

-- ===========================================================================
-- The price: sent with the listing, never while typed
-- ===========================================================================
\set who seller_a
\ir _as.psql
insert into listings (property_id, title, description, price_cents)
values (:'prop_a', 'Appartement 3 pièces', 'Au calme.', 30000000)
returning id as listing_a \gset
select ok(not tests.done(:'prop_a', 'price_strategy'), 'a price in a draft: not set yet');
select throws_ok(format($$insert into sale_task_status (property_id, task_id, done_at, done_by)
                          values (%L, %L, now(), auth.uid())$$,
                        :'prop_a', tests.task(:'prop_a', 'price_strategy')),
                 '42501', null, 'seller_a: never ticks the price by hand');
\o /dev/null
select tests.dpe(:'listing_a');
select listing_submit(:'listing_a');
\o
select ok(tests.done(:'prop_a', 'price_strategy'), 'the listing sent with its price: price task done');
select is((select done_by from sale_task_status
            where property_id = :'prop_a' and task_id = tests.task(:'prop_a', 'price_strategy')),
          null::uuid, 'ticked by the data, by nobody');

-- ===========================================================================
-- The notary: done while known, to do again once removed
-- ===========================================================================
select tests.step(:'prop_a') as step_sent \gset
select ok(:'step_sent' in ('publish', 'contacts_visits'), 'sent: the sale at step 2 or 3');
insert into property_notaries (property_id, name, office, email, phone)
values (:'prop_a', 'Maître Claire Durand', 'Étude Durand', 'c.durand@notaires.test', '0123456789');
select ok(tests.done(:'prop_a', 'notary_chosen'), 'the notary entered: « Notaire choisi » done');
select is(tests.step(:'prop_a'), :'step_sent', 'a notary known early never moves the sale');
delete from property_notaries where property_id = :'prop_a';
select ok(not tests.done(:'prop_a', 'notary_chosen'), 'the notary removed: to do again');
select throws_ok(format($$insert into sale_task_status (property_id, task_id, done_at, done_by)
                          values (%L, %L, now(), auth.uid())$$,
                        :'prop_a', tests.task(:'prop_a', 'notary_chosen')),
                 '42501', null, 'seller_a: never ticks « Notaire choisi » by hand');
with u as (update sale_task_status set done_at = now()
            where property_id = :'prop_a' and task_id = tests.task(:'prop_a', 'notary_chosen')
            returning 1)
select is((select count(*) from u)::int, 0, 'seller_a: never sets its status by hand');

-- seller_b: nothing on the sale of seller_a.
\set who seller_b
\ir _as.psql
select throws_ok(format($$insert into property_notaries (property_id, name, office, email, phone)
                          values (%L, 'Maître Autre', 'Étude Autre', 'autre@notaires.test', '0123456789')$$,
                        :'prop_a'),
                 '42501', null, 'seller_b: never enters the notary of seller_a');
select throws_ok(format($$insert into sale_task_status (property_id, task_id, done_at)
                          values (%L, %L, now())$$, :'prop_a', tests.task(:'prop_a', 'notary_chosen')),
                 '42501', null, 'seller_b: never ticks a task of seller_a');
select throws_ok(format($$select sale_sync_tasks(%L)$$, :'prop_a'),
                 '42501', null, 'seller_b: never runs the computation of the tasks');
select throws_ok(format($$select sale_task_set(%L, 'notary.chosen', true)$$, :'prop_a'),
                 '42501', null, 'seller_b: never sets a task of an event');
select ok(not tests.done(:'prop_a', 'notary_chosen'), 'the task of seller_a still to do');
\set who buyer_c
\ir _as.psql
select throws_ok(format($$select sale_task_set(%L, 'precontract.signed', true)$$, :'prop_a'),
                 '42501', null, 'buyer_c: never sets a task of an event');
\set who anon
\ir _as.psql
select throws_ok(format($$select sale_sync_tasks(%L)$$, :'prop_a'),
                 '42501', null, 'anon: never runs the computation of the tasks');

-- A task the team ticked is never unticked by the data.
reset role;
insert into sale_task_status (property_id, task_id, done_at, done_by)
values (:'prop_b', tests.task(:'prop_b', 'notary_chosen'), now(), tests.uid('admin'));
insert into property_notaries (property_id, name, office, email, phone)
values (:'prop_b', 'Maître Paul Martin', 'Office Martin', 'p.martin@notaires.test', '0123456780');
delete from property_notaries where property_id = :'prop_b';
select ok(tests.done(:'prop_b', 'notary_chosen'), 'ticked by a person: kept when the notary is removed');

-- ===========================================================================
-- The file sent to the notary: done once sent, kept once the link is cut
-- ===========================================================================
\set who seller_a
\ir _as.psql
insert into property_notaries (property_id, name, office, email, phone)
values (:'prop_a', 'Maître Claire Durand', 'Étude Durand', 'c.durand@notaires.test', '0123456789');
select id as doc_a from documents where property_id = :'prop_a' and type = 'dpe' and deleted_at is null limit 1 \gset
select notary_transmission_prepare(:'prop_a', array[:'doc_a']::uuid[]) as tr_a \gset
select ok(not tests.done(:'prop_a', 'notary_file_sent'), 'prepared, not sent: to do');
\o /dev/null
select notary_transmission_send(:'tr_a');
\o
select ok(tests.done(:'prop_a', 'notary_file_sent'), 'sent: « Dossier transmis au notaire » done');
select lives_ok(format($$select notary_transmission_revoke(%L)$$, :'tr_a'), 'seller_a cuts the link');
select ok(tests.done(:'prop_a', 'notary_file_sent'), 'the link cut: the file was sent, still done');
select is(tests.step(:'prop_a'), :'step_sent', 'a file sent early never moves the sale');

-- ===========================================================================
-- The avant-contrat filed
-- ===========================================================================
reset role;
select :'prop_b' || '/sale/' || gen_random_uuid() || '.pdf' as path_b \gset
select :'prop_a' || '/sale/' || gen_random_uuid() || '.pdf' as path_a \gset
insert into storage.objects (bucket_id, name, owner, metadata) values
  ('documents', :'path_a', tests.uid('seller_a'), '{"mimetype": "application/pdf", "size": 1000}'),
  ('documents', :'path_b', tests.uid('seller_b'), '{"mimetype": "application/pdf", "size": 1000}');
\set who seller_b
\ir _as.psql
select throws_ok(format($$select document_add(%L, 'avant_contrat', 'Compromis', %L)$$, :'prop_a', :'path_a'),
                 '42501', null, 'seller_b: never files an avant-contrat on the property of seller_a');
\set who seller_a
\ir _as.psql
select ok(not tests.done(:'prop_a', 'precontract_signed'), 'no avant-contrat: to do');
select lives_ok(format($$select document_add(%L, 'avant_contrat', 'Compromis signé', %L)$$, :'prop_a', :'path_a'),
                'seller_a files the avant-contrat signed');
select ok(tests.done(:'prop_a', 'precontract_signed'), '« Avant-contrat signé » done');
select ok(tests.step(:'prop_a') in ('notary', 'closing'),
          'the avant-contrat signed: the sale with the notary, or after it');
select ok(not tests.done(:'prop_b', 'precontract_signed'), 'nothing on the sale of seller_b');

-- ===========================================================================
-- Another plan: the tasks of its template from the data
-- ===========================================================================
\set who seller_a
\ir _as.psql
insert into listings (property_id, title, description, price_cents)
values (:'prop_f', 'Maison 4 pièces', 'Jardin.', 42000000)
returning id as listing_f \gset
\o /dev/null
select tests.dpe(:'listing_f');
select listing_submit(:'listing_f');
\o
reset role;
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at)
values (:'prop_f', tests.uid('seller_a'), 'accompagne', 99000, now());
select ok(tests.done(:'prop_f', 'price_strategy'),
          'Accompagné bought after the sending: its price task done from the listing');

-- ===========================================================================
-- The team marks « Avant-contrat signé » from a case, never « Notaire choisi »
-- ===========================================================================
reset role;
update sale_progress set plan = 'accompagne' where property_id = :'prop_b';
insert into cases (property_id, profile_id, source, plan, status, subject)
values (:'prop_b', tests.uid('seller_b'), 'manual', 'accompagne', 'new', 'Avant-contrat')
returning id as case_b \gset
\set who admin
\ir _as.psql
select is((select admin_case_task_set(:'case_b', tests.task(:'prop_b', 'precontract_signed'), true)), true,
          'admin: marks « Avant-contrat signé » from a case');
select throws_ok(format('select admin_case_task_set(%L, %L, true)', :'case_b',
                        tests.task(:'prop_b', 'notary_chosen')),
                 '22023', null, 'admin: « Notaire choisi » is the seller''s, never from a case');

select * from finish();
rollback;
