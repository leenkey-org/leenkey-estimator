-- The free assistant paused at 85 $ estimated (DECISIONS.md 2026-12-13):
-- ai_free_pauses is written by the task (service role) and read by the team
-- only; ai_free_paused() tells anyone whether the pause of the month in
-- progress holds; only the team lifts it (admin_ai_free_pause_lift, written
-- in audit_log), for the month.
begin;
\ir _helpers.psql
select plan(19);
\ir _plan.psql

select date_trunc('month', (now() at time zone 'Europe/Paris'))::date as month \gset

-- Nothing paused yet ------------------------------------------------------------------
\set who anon
\ir _as.psql
select is(ai_free_paused(), false, 'anon: nothing paused at first');
select throws_ok($$select count(*) from ai_free_pauses$$, '42501', null, 'anon: the table is not readable');
select throws_ok($$select admin_ai_free_pause_lift()$$, '42501', null, 'anon: never lifts the pause');

-- Clients never write it ------------------------------------------------------------
\set who seller_a
\ir _as.psql
select throws_ok(format($$insert into ai_free_pauses (month, estimated_usd) values (%L, 1)$$, :'month'),
                 '42501', null, 'seller_a: never pauses the assistant');
\set who admin
\ir _as.psql
select throws_ok(format($$insert into ai_free_pauses (month, estimated_usd) values (%L, 1)$$, :'month'),
                 '42501', null, 'admin: the task pauses, not the team');
select is(admin_ai_free_pause_lift(), false, 'admin: nothing to lift yet');

-- The task trips the breaker --------------------------------------------------------------
reset role;
set local role service_role;
insert into ai_free_pauses (month, estimated_usd) values (:'month', 85.40);
select throws_ok(format($$insert into ai_free_pauses (month, estimated_usd) values (%L, 90)$$, :'month'),
                 '23505', null, 'service role: once a month');
select throws_ok($$insert into ai_free_pauses (month, estimated_usd) values ('2026-12-02', 90)$$,
                 '23514', null, 'a month is its first day');
select is(ai_free_paused(), true, 'service role: paused');

\set who anon
\ir _as.psql
select is(ai_free_paused(), true, 'anon (the assistant of the site): paused');
\set who buyer_c
\ir _as.psql
select is(ai_free_paused(), true, 'buyer_c: paused');
select is((select count(*)::int from ai_free_pauses), 0, 'buyer_c: reads no row');
\set who seller_a
\ir _as.psql
select throws_ok($$select admin_ai_free_pause_lift()$$, '42501', null, 'seller_a: never lifts the pause');
select is((select count(*)::int from ai_free_pauses), 0, 'seller_a: reads no row');

-- The team lifts it for the month ----------------------------------------------------------
\set who admin
\ir _as.psql
select is((select estimated_usd from ai_free_pauses where month = :'month'), 85.40::numeric,
          'admin: reads the pause of the month');
select is(admin_ai_free_pause_lift(), true, 'admin: lifts it');
select is(ai_free_paused(), false, 'lifted: the free assistant answers again');
reset role;
select is((select row(action, entity, actor_id = tests.uid('admin'))::text from audit_log
            where action = 'ai.free_pause_lifted' order by created_at desc limit 1),
          '(ai.free_pause_lifted,ai_free_pauses,t)', 'the lift is written in audit_log');
-- The task does not trip it again this month: the row stays (unique month).
set local role service_role;
select throws_ok(format($$insert into ai_free_pauses (month, estimated_usd) values (%L, 92)$$, :'month'),
                 '23505', null, 'lifted: not tripped again this month');

select * from finish();
rollback;
