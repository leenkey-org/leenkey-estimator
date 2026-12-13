-- The 12 months of a paid plan run from the start of the adviser's
-- accompaniment (DECISIONS.md 2026-12-13): at the payment with an immediate
-- start, otherwise the day after the last day of the withdrawal period (at
-- the time of day of the payment, in Paris). plan_term_start is the
-- webhook's (service role) only; stripe_checkout_complete sets ends_at with
-- it, for a new order as for an upgrade; the tools of the plan start at the
-- payment all the same.
begin;
\ir _helpers.psql
select plan(15);
\ir _plan.psql

insert into plans (code, name, tagline, price_cents, description, features, position) values
  ('autonomie', 'Autonomie', 'Tous les outils pour vendre vous-même.', 0, 'Gratuit', '{}', 1),
  ('accompagne', 'Accompagné', 'Vous vendez. Nous vous accompagnons.', 99000, 'Accompagné', '{Conseiller}', 2),
  ('serenite', 'Sérénité', 'Nous pilotons avec vous.', 150000, 'Sérénité', '{Conseiller,Visites}', 3)
on conflict (code) do nothing;

\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '12 rue de la Gare', '91600', 'Savigny-sur-Orge', 68, 3)
returning id as prop \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '3 allée des Tilleuls', '91200', 'Athis-Mons', 110, 5)
returning id as prop2 \gset

-- Nobody but the webhook ----------------------------------------------------------
select throws_ok($$select plan_term_start(now(), false)$$, '42501', null,
                 'seller_a: plan_term_start is not theirs to call');
\set who anon
\ir _as.psql
select throws_ok($$select plan_term_start(now(), false)$$, '42501', null,
                 'anon: plan_term_start is not theirs to call');

-- The start of the accompaniment ------------------------------------------------------
reset role;
grant usage on schema tests to service_role;
grant execute on function tests.uid(text) to service_role;
set local role service_role;
select is(plan_term_start('2026-12-13 14:00+01', true), '2026-12-13 14:00+01'::timestamptz,
          'immediate start: the accompaniment starts at the payment');
select is(plan_term_start('2026-12-13 14:00+01', false), '2026-12-29 14:00+01'::timestamptz,
          'no immediate start: the day after the last day (Sunday 27 to Monday 28), same time of day');
select is(plan_term_start('2027-04-22 10:30+02', false), '2027-05-08 10:30+02'::timestamptz,
          'no immediate start: a last day on Ascension Thursday goes to the Friday');
select is(plan_term_start('2027-03-20 23:30+01', false), '2027-04-06 23:30+02'::timestamptz,
          'no immediate start: the time of day in Paris, across the change of time');
select is(plan_term_start('2026-12-13 14:00+01', null), '2026-12-29 14:00+01'::timestamptz,
          'no answer to the immediate start: as without it');

-- The webhook --------------------------------------------------------------------------
select is((select stripe_checkout_complete('evt_t1', 'cs_t1', 'pi_t1', :'prop', tests.uid('seller_a'), 'accompagne',
            false, 99000, 0, true, now(), '2026-06-28', '2026-10-17') ->> 'status'),
          'processed', 'webhook: a plan paid with an immediate start');
select is((select ends_at from subscriptions where stripe_checkout_session_id = 'cs_t1'),
          now() + interval '12 months', 'immediate start: 12 months from the payment');

select is((select stripe_checkout_complete('evt_t2', 'cs_t2', 'pi_t2', :'prop2', tests.uid('seller_a'), 'accompagne',
            false, 99000, 0, false, now(), '2026-06-28', '2026-10-17') ->> 'status'),
          'processed', 'webhook: a plan paid without an immediate start');
select is((select row(activated_at, ends_at)::text from subscriptions where stripe_checkout_session_id = 'cs_t2'),
          row(now(), plan_term_start(now(), false) + interval '12 months')::text,
          'no immediate start: in force from the payment, 12 months from the day after the withdrawal period');
select is((select property_current_plan(:'prop2'))::text, 'accompagne',
          'no immediate start: the tools of the plan from the payment');

-- An upgrade: its own order, its own choice, the 12 months starting again.
select is((select stripe_checkout_complete('evt_t3', 'cs_t3', 'pi_t3', :'prop', tests.uid('seller_a'), 'serenite',
            true, 51000, 0, false, now(), '2026-06-28', '2026-10-17') ->> 'status'),
          'processed', 'webhook: an upgrade paid without an immediate start');
select is((select ends_at from subscriptions where stripe_checkout_session_id = 'cs_t3'),
          plan_term_start(now(), false) + interval '12 months',
          'upgrade: 12 months again, from the day after its own withdrawal period');

-- A held order is still recorded, never in force.
select is((select stripe_checkout_complete('evt_t4', 'cs_t4', 'pi_t4', :'prop2', tests.uid('seller_a'), 'accompagne',
            false, 99000, 0, false, now(), '2026-06-28', '2026-10-17') ->> 'status'),
          'held', 'webhook: the same plan paid twice is held');

select * from finish();
rollback;
