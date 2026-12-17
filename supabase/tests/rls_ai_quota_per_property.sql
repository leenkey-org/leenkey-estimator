-- The daily limit of the assistant per paid property (DECISIONS.md
-- 2026-12-17): a property under a plan with `ai_extended` has its own count
-- of the day (ai_property_quotas, written by ai_quota_consume only), two
-- paid properties are independent, the count of the account stays as it
-- was, an Autonomie property has no count of its own (the account's), the
-- count restarts on a new day in Europe/Paris; another account never counts
-- on nor reads the count of a property; a visitor calls nothing. Fixtures in
-- postal code 99967.
begin;
\ir _helpers.psql
select plan(34);
\ir _plan.psql

-- The plans and the right, as the seed and the migrations give them.
insert into plans (code, name, tagline, price_cents, description, features, position) values
  ('autonomie', 'Autonomie', 'Tous les outils.', 0, 'Gratuit', '{}', 1),
  ('accompagne', 'Accompagné', 'Un conseiller.', 99000, 'Accompagné', '{Conseiller}', 2),
  ('serenite', 'Sérénité', 'Jusqu''à la signature.', 150000, 'Sérénité', '{Dossier}', 3)
on conflict (code) do nothing;
insert into plan_entitlements (plan, feature) values
  ('accompagne', 'ai_extended'), ('serenite', 'ai_extended')
on conflict do nothing;

-- seller_a: one property under Accompagné, one under Sérénité, one under
-- Autonomie; seller_b: one under Accompagné.
reset role;
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '1 rue des Quotas', '99967', 'Quotaville', 110, 5)
returning id as paid1 \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '2 rue des Quotas', '99967', 'Quotaville', 60, 3)
returning id as paid2 \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '3 rue des Quotas', '99967', 'Quotaville', 40, 2)
returning id as free \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_b'), 'maison', '4 rue des Quotas', '99967', 'Quotaville', 90, 4)
returning id as paid_b \gset
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at) values
  (:'paid1', tests.uid('seller_a'), 'accompagne', 99000, now() - interval '2 days'),
  (:'paid2', tests.uid('seller_a'), 'serenite', 150000, now() - interval '1 day'),
  (:'paid_b', tests.uid('seller_b'), 'accompagne', 99000, now() - interval '1 day');
update profiles set ai_messages_today = 0, ai_messages_date = null
 where id in (tests.uid('seller_a'), tests.uid('seller_b'));

select (now() at time zone 'Europe/Paris')::date as today \gset

-- A visitor ------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.ai_quota_consume(integer, uuid)', 'execute'),
          'anon: may not count an assistant message');
select ok(not has_function_privilege('anon', 'public.ai_paid_property_quotas()', 'execute'),
          'anon: may not read the counts of the paid properties');
select ok(to_regprocedure('public.ai_quota_consume(integer)') is null,
          'one version of ai_quota_consume: the old one is dropped');
\set who anon
\ir _as.psql
select throws_ok($$select count(*) from ai_property_quotas$$, '42501', null, 'anon: the table is not readable');

-- Seller A: a count per paid property -------------------------------------------------
\set who seller_a
\ir _as.psql
select is((select array_agg(row(property_id, used)::text order by property_id) from ai_paid_property_quotas()),
          (select array_agg(row(id, 0)::text order by id) from unnest(array[:'paid1', :'paid2']::uuid[]) id),
          'seller_a: its two paid properties, nothing counted yet; not the Autonomie one');
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid1')), '(t,1)',
          'seller_a: a first message on the Accompagné property');
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid1')), '(t,2)',
          'seller_a: a second one, its count goes on');
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid2')), '(t,1)',
          'seller_a: the Sérénité property has its own count');
select is((select row(ai_messages_today, ai_messages_date)::text from profiles where id = tests.uid('seller_a')),
          '(0,)', 'seller_a: the count of the account untouched by messages on a paid property');
select is((select array_agg(row(property_id, used, day = :'today')::text order by property_id)
             from ai_property_quotas where property_id in (:'paid1', :'paid2')),
          (select array_agg(row(id, case when id = :'paid1' then 2 else 1 end, true)::text order by id)
             from unnest(array[:'paid1', :'paid2']::uuid[]) id),
          'seller_a: reads the counts of its properties, dated today in Paris');
select throws_ok(format($$insert into ai_property_quotas (property_id, used, day) values (%L, 0, current_date)$$, :'free'),
                 '42501', null, 'seller_a: never writes a count itself');
select throws_ok(format($$update ai_property_quotas set used = 0 where property_id = %L$$, :'paid1'),
                 '42501', null, 'seller_a: never resets a count itself');
select throws_ok(format($$delete from ai_property_quotas where property_id = %L$$, :'paid1'),
                 '42501', null, 'seller_a: never deletes a count');

-- The Autonomie property: no count of its own, the account's.
select throws_ok(format($$select * from ai_quota_consume(10, %L)$$, :'free'), '42501', null,
                 'seller_a: an Autonomie property has no count of its own');
select is((select row(allowed, used)::text from ai_quota_consume(10)), '(t,1)',
          'seller_a: the message about it counted on the account');
select is((select row(allowed, used)::text from ai_quota_consume(10)), '(t,2)',
          'seller_a: the account counts on');
select is((select used from ai_paid_property_quotas() where property_id = :'paid1'), 2,
          'seller_a: the account pool does not touch the count of a paid property');
select throws_ok(format($$select * from ai_quota_consume(-1, %L)$$, :'paid1'), '22023', null,
                 'seller_a: a negative limit is refused');
select is((select row(allowed, used)::text from ai_quota_consume(0, :'paid1')), '(f,2)',
          'seller_a: a limit of 0 counts nothing');

-- The limit of a property reached: that property only.
reset role;
update ai_property_quotas set used = 100 where property_id = :'paid1';
\set who seller_a
\ir _as.psql
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid1')), '(f,100)',
          'seller_a: refused at 100 on this property, nothing counted');
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid2')), '(t,2)',
          'seller_a: the other paid property still answers (not transferable, not shared)');
select is((select row(allowed, used)::text from ai_quota_consume(10)), '(t,3)',
          'seller_a: the account pool still answers too');

-- Seller B, a buyer, the team -------------------------------------------------------
\set who seller_b
\ir _as.psql
select throws_ok(format($$select * from ai_quota_consume(100, %L)$$, :'paid2'), '42501', null,
                 'seller_b: never counts on a property of seller_a');
select is((select count(*)::int from ai_property_quotas where property_id in (:'paid1', :'paid2')), 0,
          'seller_b: reads no count of seller_a');
select is((select array_agg(property_id) from ai_paid_property_quotas()), array[:'paid_b']::uuid[],
          'seller_b: its own paid property only');
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid_b')), '(t,1)',
          'seller_b: its own count');
\set who buyer_c
\ir _as.psql
select throws_ok(format($$select * from ai_quota_consume(100, %L)$$, :'paid1'), '42501', null,
                 'buyer_c: never counts on a property');
select is((select count(*)::int from ai_property_quotas), 0, 'buyer_c: reads no count');
\set who admin
\ir _as.psql
select is((select count(*)::int from ai_property_quotas where property_id in (:'paid1', :'paid2', :'paid_b')), 3,
          'admin: reads every count');
select throws_ok(format($$select * from ai_quota_consume(null, %L)$$, :'paid1'), '42501', null,
                 'admin: counts on no property of someone else');

-- A new day in Paris: the count restarts, nothing carried over ---------------------------
reset role;
update ai_property_quotas set day = :'today'::date - 1 where property_id = :'paid1';
\set who seller_a
\ir _as.psql
select is((select used from ai_paid_property_quotas() where property_id = :'paid1'), 0,
          'seller_a: yesterday''s count reads 0 today');
select is((select row(allowed, used)::text from ai_quota_consume(100, :'paid1')), '(t,1)',
          'seller_a: the count of yesterday does not weigh on today');

-- A property deleted, or no longer under a paid plan: no count of its own ----------------
reset role;
update properties set deleted_at = now() where id = :'paid2';
\set who seller_a
\ir _as.psql
select throws_ok(format($$select * from ai_quota_consume(100, %L)$$, :'paid2'), '42501', null,
                 'seller_a: a deleted property has no count');
select is((select array_agg(property_id) from ai_paid_property_quotas()), array[:'paid1']::uuid[],
          'seller_a: the deleted property is no longer listed');

select * from finish();
rollback;
