-- S-18 (docs/SECURITE.md, audit of 2026-12-27): the « MFA verification
-- attempt » hook of Supabase Auth. Called by Supabase Auth alone (never a
-- visitor, an account, the team nor the service key); 10 wrong codes for a
-- factor in 15 minutes, then every attempt is rejected, the right code
-- included, until the window is over; a right code before that forgets the
-- wrong ones; a factor is not held by the count of another. The table of
-- the counts is open to nobody. The site counts a code before it verifies
-- it and takes the count back when it was right (rate_limit_refund, bucket
-- « mfa » only, never a visitor).
begin;
\ir _helpers.psql
select plan(42);
\ir _plan.psql

select gen_random_uuid() as f1, gen_random_uuid() as f2, gen_random_uuid() as f_old \gset
select exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') as has_auth_admin \gset
-- Read now: the service key has no use of the schema of the tests.
select tests.uid('seller_a') as seller_a_id \gset
create function pg_temp.attempt(p_factor uuid, p_user text, p_valid boolean) returns text
language sql as $$
  select public.hook_mfa_verification_attempt(
           jsonb_build_object('factor_id', p_factor, 'factor_type', 'totp',
                              'user_id', tests.uid(p_user), 'valid', p_valid)) ->> 'decision';
$$;

-- What is installed --------------------------------------------------------------
select is((select relrowsecurity from pg_class where oid = 'public.mfa_verification_failures'::regclass),
          true, 'mfa_verification_failures has RLS');
select ok(not has_table_privilege('anon', 'public.mfa_verification_failures', 'select,insert,update,delete')
          and not has_table_privilege('authenticated', 'public.mfa_verification_failures', 'select,insert,update,delete'),
          'mfa_verification_failures: no client reads or writes it');
select ok(not has_function_privilege('anon', 'public.hook_mfa_verification_attempt(jsonb)', 'execute'),
          'the hook: never a visitor');
select ok(not has_function_privilege('authenticated', 'public.hook_mfa_verification_attempt(jsonb)', 'execute'),
          'the hook: never an account');
select ok(not has_function_privilege('service_role', 'public.hook_mfa_verification_attempt(jsonb)', 'execute'),
          'the hook: never the service key');
\if :has_auth_admin
select ok(has_function_privilege('supabase_auth_admin', 'public.hook_mfa_verification_attempt(jsonb)', 'execute')
          and has_schema_privilege('supabase_auth_admin', 'public', 'usage'),
          'the hook: Supabase Auth calls it');
\else
select skip('no role supabase_auth_admin on this database', 1);
\endif
select ok(not has_function_privilege('anon', 'public.rate_limit_refund(text, text, text)', 'execute'),
          'rate_limit_refund: never a visitor');

-- Nobody calls the hook, nobody reads the counts ----------------------------------
\set who anon
\ir _as.psql
select throws_ok(format($$select hook_mfa_verification_attempt('{"factor_id":"%s","user_id":"%s","valid":true}')$$,
                        :'f1', tests.uid('seller_a')),
                 '42501', null, 'anon: never calls the hook');
select throws_ok('select count(*) from mfa_verification_failures', '42501', null, 'anon: reads no count');
\set who seller_a
\ir _as.psql
select throws_ok(format($$select hook_mfa_verification_attempt('{"factor_id":"%s","user_id":"%s","valid":true}')$$,
                        :'f1', tests.uid('seller_a')),
                 '42501', null, 'seller_a: never calls the hook, even for its own factor');
select throws_ok('select count(*) from mfa_verification_failures', '42501', null, 'seller_a: reads no count');
select throws_ok(format($$delete from mfa_verification_failures where factor_id = %L$$, :'f1'),
                 '42501', null, 'seller_a: never forgets its wrong codes by hand');
\set who seller_b
\ir _as.psql
select throws_ok('select count(*) from mfa_verification_failures', '42501', null, 'seller_b: reads no count');
\set who buyer_c
\ir _as.psql
select throws_ok('select count(*) from mfa_verification_failures', '42501', null, 'buyer_c: reads no count');
\set who buyer_d
\ir _as.psql
select throws_ok('select count(*) from mfa_verification_failures', '42501', null, 'buyer_d: reads no count');
\set who admin
\ir _as.psql
select throws_ok(format($$select hook_mfa_verification_attempt('{"factor_id":"%s","user_id":"%s","valid":true}')$$,
                        :'f1', tests.uid('seller_a')),
                 '42501', null, 'admin: never calls the hook');
select throws_ok('select count(*) from mfa_verification_failures', '42501', null, 'admin: reads no count');
reset role;
set local role service_role;
select throws_ok(format($$select hook_mfa_verification_attempt('{"factor_id":"%s","user_id":"%s","valid":true}')$$,
                        :'f1', :'seller_a_id'),
                 '42501', null, 'the service key: never calls the hook');

-- Supabase Auth (here the owner of the function) ------------------------------------
reset role;
select is(pg_temp.attempt(:'f1', 'seller_a', true), 'continue', 'a right code: continue');
select is((select count(*)::int from mfa_verification_failures where factor_id = :'f1'), 0,
          'a right code counts nothing');
select is((select array_agg(distinct d) from (select pg_temp.attempt(:'f1', 'seller_a', false) as d
                                               from generate_series(1, 9)) x),
          array['continue'], '9 wrong codes: Supabase Auth answers each (a wrong code)');
select is((select failures from mfa_verification_failures where factor_id = :'f1'), 9, '9 wrong codes counted');
select is(pg_temp.attempt(:'f1', 'seller_a', true), 'continue', 'the right code before the 10th wrong one: continue');
select is((select count(*)::int from mfa_verification_failures where factor_id = :'f1'), 0,
          'and the wrong ones are forgotten');
select is((select array_agg(distinct d) from (select pg_temp.attempt(:'f1', 'seller_a', false) as d
                                               from generate_series(1, 10)) x),
          array['continue'], '10 wrong codes: each answered');
select is(pg_temp.attempt(:'f1', 'seller_a', false), 'reject', 'the 11th attempt is rejected');
select is(pg_temp.attempt(:'f1', 'seller_a', true), 'reject', 'the right code too, until the window is over');
select ok((hook_mfa_verification_attempt(jsonb_build_object('factor_id', :'f1'::uuid, 'user_id', tests.uid('seller_a'),
                                                           'valid', false)) ->> 'message') <> '',
          'a rejection says why');
select is((select failures from mfa_verification_failures where factor_id = :'f1'), 10,
          'rejected attempts do not move the count nor the window');
select is(pg_temp.attempt(:'f2', 'seller_b', false), 'continue',
          'another factor is not held by this count');
select is(pg_temp.attempt(:'f2', 'seller_b', true), 'continue', 'and its right code passes');

-- The window: 15 minutes from the first wrong code.
update mfa_verification_failures set window_start = now() - interval '14 minutes' where factor_id = :'f1';
select is(pg_temp.attempt(:'f1', 'seller_a', true), 'reject', '14 minutes later: still rejected');
update mfa_verification_failures set window_start = now() - interval '16 minutes' where factor_id = :'f1';
select is(pg_temp.attempt(:'f1', 'seller_a', false), 'continue', '16 minutes later: a wrong code is answered again');
select is((select failures || ':' || (window_start = now())::text from mfa_verification_failures
            where factor_id = :'f1'), '1:true', 'and it opens a new window');
update mfa_verification_failures set failures = 10, window_start = now() - interval '16 minutes'
 where factor_id = :'f1';
select is(pg_temp.attempt(:'f1', 'seller_a', true), 'continue', 'after the window, the right code passes');

-- The counts of the factors the account no longer tries are deleted.
insert into mfa_verification_failures (factor_id, user_id, failures, window_start)
values (:'f_old', tests.uid('seller_a'), 3, now() - interval '2 days');
\o /dev/null
select pg_temp.attempt(:'f1', 'seller_a', false);
\o
select is((select count(*)::int from mfa_verification_failures where factor_id = :'f_old'), 0,
          'the count of a factor left for more than a day is deleted');
select throws_ok($$select hook_mfa_verification_attempt('{"valid": false}')$$, '22023', null,
                 'an event without a factor is refused');

-- The count of the site, taken back for a right code -------------------------------
select encode(sha256('mfa-refund-account'), 'hex') as account \gset
delete from rate_limits where bucket = 'mfa' and key = :'account';
\set who anon
\ir _as.psql
\o /dev/null
select rate_limit_hit(:'server_key', 'mfa', :'account') from generate_series(1, 3);
\o
select throws_ok(format('select rate_limit_refund(%L, %L, %L)', :'server_key', 'mfa', :'account'),
                 '42501', null, 'anon: never takes a count back, even with the key');
\set who seller_a
\ir _as.psql
select throws_ok(format('select rate_limit_refund(%L, %L, %L)', repeat('0', 64), 'mfa', :'account'),
                 '42501', null, 'seller_a: never takes a count back without the key of the site');
select throws_ok(format('select rate_limit_refund(%L, %L, %L)', :'server_key', 'signin', :'account'),
                 '22023', null, 'the site: only the codes of the two-factor authentication');
\o /dev/null
select rate_limit_refund(:'server_key', 'mfa', :'account');
\o
reset role;
select is((select hits from rate_limits where bucket = 'mfa' and key = :'account'), 2,
          'the site: a right code gives its count back');
\set who seller_a
\ir _as.psql
\o /dev/null
select rate_limit_refund(:'server_key', 'mfa', :'account') from generate_series(1, 5);
\o
reset role;
select is((select hits from rate_limits where bucket = 'mfa' and key = :'account'), 0,
          'the site: a count never goes below zero');

select * from finish();
rollback;
