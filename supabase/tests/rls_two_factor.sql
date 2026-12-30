-- Two-factor authentication (DECISIONS.md 2026-12-18): a session opened with
-- the password alone (aal1) of an account that has a verified factor is
-- refused by the database: mfa_satisfied() is false, the request of the API
-- is refused by mfa_pre_request() (called here directly, as PostgREST calls
-- it), an admin is no longer an admin (is_admin()). At aal2 everything is as
-- before; an account without a factor, a factor not verified yet and a
-- visitor change nothing. The back office reads whether an account is
-- enrolled and writes the removal in audit_log, never on one's own account.
--
-- S-17 and S-19 (docs/SECURITE.md, audit of 2026-12-27): an admin is an admin
-- for the database at aal2 only, even without a factor (staff_mfa_settings,
-- which no client and no service key changes, lifts it on the local stack
-- and the CI: this file sets it as in production first); the removal by the
-- team is requested (written in audit_log) before the factors go, confirmed
-- once they are gone, never for an account of the team.
--
-- The factors are rows of auth.mfa_factors, a table created by Supabase
-- Auth: on the bare database of the CI (no Supabase Auth), nobody can be
-- enrolled and the assertions that need a factor are skipped; they run on
-- the local stack (scripts/local-stack.sh).
begin;
\ir _helpers.psql
select plan(69);
\ir _plan.psql

select to_regclass('auth.mfa_factors') is not null as has_mfa \gset
-- As on the preprod and in production (scripts/db-rls-test.sh switched it
-- off for the other files, whose admin has no authenticator app).
update staff_mfa_settings set required = true;

-- What is installed ------------------------------------------------------------
select is((select count(*)::int
             from pg_db_role_setting s
             join pg_roles r on r.oid = s.setrole
            cross join unnest(s.setconfig) as c(setting)
            where r.rolname = 'authenticator'
              and c.setting = 'pgrst.db_pre_request=public.mfa_pre_request'),
          1, 'PostgREST runs mfa_pre_request before each request');
select is((select permissive::text from pg_policies
            where schemaname = 'storage' and tablename = 'objects' and policyname = 'mfa_satisfied_all'),
          'RESTRICTIVE', 'storage.objects: a restrictive policy asks mfa_satisfied()');
select ok(not has_function_privilege('anon', 'public.mfa_satisfied()', 'execute'),
          'anon: may not call mfa_satisfied');
select ok(not has_function_privilege('authenticated', 'public.mfa_enrolled(uuid)', 'execute'),
          'a client never asks whether an account is enrolled');
select ok(not has_function_privilege('anon', 'public.admin_mfa_enrolled(uuid)', 'execute')
          and not has_function_privilege('anon', 'public.admin_mfa_removed(uuid, int)', 'execute')
          and not has_function_privilege('anon', 'public.admin_mfa_removal_begin(uuid)', 'execute'),
          'anon: may not call the functions of the back office');
select is((select relrowsecurity from pg_class where oid = 'public.staff_mfa_settings'::regclass), true,
          'staff_mfa_settings has RLS');
select ok(not has_table_privilege('anon', 'public.staff_mfa_settings', 'select,insert,update,delete')
          and not has_table_privilege('authenticated', 'public.staff_mfa_settings', 'select,insert,update,delete')
          and not has_table_privilege('service_role', 'public.staff_mfa_settings', 'select,insert,update,delete'),
          'staff_mfa_settings: no client and no service key reads or changes it');
select ok(not has_function_privilege('anon', 'public.staff_mfa_required()', 'execute')
          and not has_function_privilege('authenticated', 'public.staff_mfa_required()', 'execute'),
          'a client never asks whether the team must be at aal2');

-- A visitor ----------------------------------------------------------------------
\set who anon
\ir _as.psql
select lives_ok($$select mfa_pre_request()$$, 'anon: the request passes');
select ok(rate_limit_hit(:'server_key', 'mfa', repeat('a', 64)),
          'site: the bucket « mfa » counts a wrong code');

-- Accounts without a factor: nothing changes ---------------------------------------
\set who seller_a
\ir _as.psql
select ok(mfa_satisfied(), 'seller_a without a factor, no aal in the token: satisfied');
select lives_ok($$select mfa_pre_request()$$, 'seller_a without a factor: the request passes');
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(mfa_satisfied(), 'seller_a without a factor at aal1: satisfied');
select lives_ok($$select mfa_pre_request()$$, 'seller_a without a factor at aal1: the request passes');
select throws_ok(format($$select admin_mfa_enrolled(%L)$$, tests.uid('seller_b')), '42501', null,
                 'seller_a: does not read whether another account is enrolled');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_b')), '42501', null,
                 'seller_a: writes no removal');

-- The admin without a factor: an ordinary account until a code is verified.
\set who admin
\ir _as.psql
select ok(not is_admin(), 'admin without a factor, no aal in the token: not an admin for the database');
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(not is_admin(), 'admin without a factor at aal1: not an admin for the database');
select ok(mfa_satisfied(), 'admin without a factor at aal1: the API still answers (to enroll)');
select lives_ok($$select mfa_pre_request()$$, 'admin without a factor at aal1: the request passes');
select is((select count(*)::int from profiles where id = tests.uid('admin')), 1,
          'admin without a factor at aal1: reads their own profile');
select is((select count(*)::int from profiles where id = tests.uid('seller_a')), 0,
          'admin without a factor at aal1: reads no other account');
select is((select count(*)::int from audit_log), 0,
          'admin without a factor at aal1: reads nothing of the back office');
select throws_ok(format($$select admin_mfa_enrolled(%L)$$, tests.uid('seller_a')), '42501', null,
                 'admin without a factor at aal1: no function of the back office');
select throws_ok(format($$select admin_mfa_removal_begin(%L)$$, tests.uid('seller_a')), '42501', null,
                 'admin without a factor at aal1: requests no removal');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')), '42501', null,
                 'admin without a factor at aal1: writes no removal');
select throws_ok('select required from staff_mfa_settings', '42501', null,
                 'admin at aal1: never reads the setting');
select throws_ok('update staff_mfa_settings set required = false', '42501', null,
                 'admin at aal1: never lifts the obligation');
select throws_ok('select staff_mfa_required()', '42501', null,
                 'admin at aal1: never calls its reader');

-- The local stack and the CI: the owner of the base lifts it, nobody else.
reset role;
set local role service_role;
select throws_ok('update staff_mfa_settings set required = false', '42501', null,
                 'the service key never lifts the obligation');
reset role;
update staff_mfa_settings set required = false;
\set who admin
\ir _as.psql
select ok(is_admin(), 'obligation lifted by the owner (local stack, CI): the admin of the seed is an admin at aal1');
\set who seller_a
\ir _as.psql
select ok(not is_admin(), 'obligation lifted: seller_a is still not an admin');
reset role;
update staff_mfa_settings set required = true;

-- At aal2 (a code verified): an admin. The removal is never written alone.
\set who admin
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal2"}')::text, true);
\o
select ok(is_admin(), 'admin at aal2: an admin for the database');
select throws_ok('update staff_mfa_settings set required = false', '42501', null,
                 'admin at aal2: never lifts the obligation either');
select is(admin_mfa_enrolled(tests.uid('seller_a')), false,
          'admin: seller_a is not enrolled');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('admin')), '22023', null,
                 'admin: never on their own account');
select throws_ok(format($$select admin_mfa_removal_begin(%L)$$, tests.uid('admin')), '22023', null,
                 'admin: requests no removal on their own account');
select throws_ok(format($$select admin_mfa_removal_begin(%L)$$, tests.uid('seller_a')), 'LKM02', null,
                 'admin: no removal requested for an account without a verified factor');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')), '22023', null,
                 'admin: a removal that was not requested is never written');
select is((select count(*)::int from audit_log
            where action like 'user.two_factor_remov%' and entity_id = tests.uid('seller_a')), 0,
          'admin: audit_log holds no removal that did not happen');
-- An account of the team: its factor is removed from the Supabase dashboard.
reset role;
update profiles set roles = '{buyer,admin}' where id = tests.uid('buyer_d');
\set who admin
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal2"}')::text, true);
\o
select throws_ok(format($$select admin_mfa_removal_begin(%L)$$, tests.uid('buyer_d')), 'LKM01', null,
                 'admin: never requests the removal of another member of the team');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('buyer_d')), 'LKM01', null,
                 'admin: never writes the removal of another member of the team');
reset role;
update profiles set roles = '{buyer}' where id = tests.uid('buyer_d');

-- Accounts with a factor ---------------------------------------------------------
\if :has_mfa
reset role;
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret) values
  (gen_random_uuid(), tests.uid('seller_a'), 'totp', 'verified', now(), now(), 'rls-test'),
  (gen_random_uuid(), tests.uid('admin'), 'totp', 'verified', now(), now(), 'rls-test'),
  -- An enrollment started and not confirmed protects nothing yet.
  (gen_random_uuid(), tests.uid('seller_b'), 'totp', 'unverified', now(), now(), 'rls-test');

-- Seller A, enrolled: the password alone opens nothing.
\set who seller_a
\ir _as.psql
select ok(not mfa_satisfied(), 'seller_a enrolled, no aal in the token: not satisfied');
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(not mfa_satisfied(), 'seller_a enrolled at aal1: not satisfied');
select throws_ok($$select mfa_pre_request()$$, '42501', 'two-factor verification required',
                 'seller_a enrolled at aal1: the request is refused');
\o /dev/null
select set_config('request.path', '/rpc/push_device_unregister', true);
\o
select lives_ok($$select mfa_pre_request()$$,
                'seller_a enrolled at aal1: this phone may still leave the account');
\o /dev/null
select set_config('request.path', '/rpc/push_device_register', true);
\o
select throws_ok($$select mfa_pre_request()$$, '42501', null,
                 'seller_a enrolled at aal1: no other function passes');
\o /dev/null
select set_config('request.path', '', true),
       set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal2"}')::text, true);
\o
select ok(mfa_satisfied(), 'seller_a enrolled at aal2: satisfied');
select lives_ok($$select mfa_pre_request()$$, 'seller_a enrolled at aal2: the request passes');

-- Seller B, a factor not verified: as without one.
\set who seller_b
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(mfa_satisfied(), 'seller_b, factor not verified, at aal1: satisfied');
select lives_ok($$select mfa_pre_request()$$, 'seller_b, factor not verified: the request passes');

-- Buyer C, no factor: the factors of the others change nothing.
\set who buyer_c
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(mfa_satisfied(), 'buyer_c without a factor at aal1: satisfied');
select lives_ok($$select mfa_pre_request()$$, 'buyer_c without a factor: the request passes');

-- The admin, enrolled: an admin at aal2 only.
\set who admin
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(not is_admin(), 'admin enrolled at aal1: not an admin for the database');
select is((select count(*)::int from audit_log), 0,
          'admin enrolled at aal1: reads nothing of the back office');
select throws_ok(format($$select admin_mfa_enrolled(%L)$$, tests.uid('seller_a')), '42501', null,
                 'admin enrolled at aal1: no function of the back office');
select throws_ok($$select mfa_pre_request()$$, '42501', null,
                 'admin enrolled at aal1: the request is refused');
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal2"}')::text, true);
\o
select ok(is_admin(), 'admin enrolled at aal2: an admin');
select is(admin_mfa_enrolled(tests.uid('seller_a')), true, 'admin at aal2: seller_a is enrolled');

-- The removal by the team: requested, done, confirmed.
select throws_ok(format($$select admin_mfa_removal_begin(%L)$$, tests.uid('seller_b')), 'LKM02', null,
                 'admin at aal2: a factor never verified is nothing to remove');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')), '22023', null,
                 'admin at aal2: nothing confirmed before a request');
select is(admin_mfa_removal_begin(tests.uid('seller_a')), 1,
          'admin at aal2: the removal is requested, the base counts the verified factors');
select is((select row(actor_id, meta ->> 'factors')::text from audit_log
            where action = 'user.two_factor_removal_started' and entity = 'profile'
              and entity_id = tests.uid('seller_a')),
          format('(%s,1)', tests.uid('admin')),
          'admin at aal2: audit_log holds the request before anything is removed');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')), '22023', null,
                 'admin at aal2: not confirmed while the account still has its factor');
reset role;
delete from auth.mfa_factors where user_id = tests.uid('seller_a');
\set who seller_a
\ir _as.psql
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')), '42501', null,
                 'seller_a: confirms nothing');
\set who admin
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal2"}')::text, true);
\o
select lives_ok(format($$select admin_mfa_removed(%L, 5)$$, tests.uid('seller_a')),
                'admin at aal2: the removal is confirmed once the factors are gone');
select is((select row(actor_id, meta ->> 'factors')::text from audit_log
            where action = 'user.two_factor_removed' and entity = 'profile'
              and entity_id = tests.uid('seller_a')),
          format('(%s,1)', tests.uid('admin')),
          'admin at aal2: audit_log says who removed it and how many factors (those of the request)');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')), '22023', null,
                 'admin at aal2: a request is confirmed once');

-- A visitor, still.
\set who anon
\ir _as.psql
select lives_ok($$select mfa_pre_request()$$, 'anon: the request still passes');
\else
select skip('auth.mfa_factors is created by Supabase Auth: absent from this database', 27);
\endif

select * from finish();
rollback;
