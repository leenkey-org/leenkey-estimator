-- Two-factor authentication (DECISIONS.md 2026-12-18): a session opened with
-- the password alone (aal1) of an account that has a verified factor is
-- refused by the database: mfa_satisfied() is false, the request of the API
-- is refused by mfa_pre_request() (called here directly, as PostgREST calls
-- it), an admin is no longer an admin (is_admin()). At aal2 everything is as
-- before; an account without a factor, a factor not verified yet and a
-- visitor change nothing. The back office reads whether an account is
-- enrolled and writes the removal in audit_log, never on one's own account.
--
-- The factors are rows of auth.mfa_factors, a table created by Supabase
-- Auth: on the bare database of the CI (no Supabase Auth), nobody can be
-- enrolled and the assertions that need a factor are skipped; they run on
-- the local stack (scripts/local-stack.sh).
begin;
\ir _helpers.psql
select plan(36);
\ir _plan.psql

select to_regclass('auth.mfa_factors') is not null as has_mfa \gset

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
          and not has_function_privilege('anon', 'public.admin_mfa_removed(uuid, int)', 'execute'),
          'anon: may not call the functions of the back office');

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

\set who admin
\ir _as.psql
\o /dev/null
select set_config('request.jwt.claims',
                  (current_setting('request.jwt.claims')::jsonb || '{"aal":"aal1"}')::text, true);
\o
select ok(is_admin(), 'admin without a factor at aal1: still an admin for the database');
select is(admin_mfa_enrolled(tests.uid('seller_a')), false,
          'admin: seller_a is not enrolled');
select throws_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('admin')), '22023', null,
                 'admin: never on their own account');
select lives_ok(format($$select admin_mfa_removed(%L, 1)$$, tests.uid('seller_a')),
                'admin: the removal of the factors of seller_a is written');
select is((select row(actor_id, meta ->> 'factors')::text from audit_log
            where action = 'user.two_factor_removed' and entity = 'profile'
              and entity_id = tests.uid('seller_a')),
          format('(%s,1)', tests.uid('admin')),
          'admin: audit_log says who removed it and how many factors');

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

-- A visitor, still.
\set who anon
\ir _as.psql
select lives_ok($$select mfa_pre_request()$$, 'anon: the request still passes');
\else
select skip('auth.mfa_factors is created by Supabase Auth: absent from this database', 18);
\endif

select * from finish();
rollback;
