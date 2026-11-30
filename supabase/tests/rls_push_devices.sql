-- APP-01 (DECISIONS.md 2026-11-29): the devices of the mobile application.
-- A device is read and deleted by its owner alone (not the team, not another
-- account, not a visitor), written only by push_device_register and
-- push_device_unregister; a token given again by another account moves to
-- it; 10 devices per account. notifications.pushed_at is the server's; a new
-- notification of an account with a device calls /api/cron/send-push through
-- pg_net, and never fails because of it. An account closed loses its devices.
-- Tokens of the fixtures start with « rlstest »: the file passes on an empty
-- and on a seeded database.
begin;
\ir _helpers.psql
select plan(46);
\ir _plan.psql

\set tok_c 'rlstest-token-buyer-c:APA91b_0123456789'
\set tok_x 'rlstest-token-shared:APA91b_0123456789'

-- ===========================================================================
-- Registering
-- ===========================================================================
\set who anon
\ir _as.psql
select throws_ok(format($$select push_device_register(%L, 'ios')$$, :'tok_c'),
                 '42501', null, 'anon: cannot register a device');
select throws_ok('select count(*) from push_devices', '42501', null, 'anon: reads no device');

\set who buyer_c
\ir _as.psql
select lives_ok(format($$select push_device_register(%L, 'ios')$$, :'tok_c'),
                'buyer_c: registers their phone');
select lives_ok(format($$select push_device_register(%L, 'ios')$$, :'tok_c'),
                'buyer_c: registers it again (each sign-in)');
select is((select count(*) from push_devices where token = :'tok_c')::int, 1,
          'one row per token');
select is((select platform || ' ' || (profile_id = tests.uid('buyer_c'))::text
             from push_devices where token = :'tok_c'),
          'ios true', 'buyer_c: reads their device');
select throws_ok(format($$select push_device_register(%L, 'web')$$, :'tok_c'),
                 '22023', null, 'ios or android only');
select throws_ok($$select push_device_register('court', 'ios')$$,
                 '22023', null, 'a token of 16 characters at least');
select throws_ok($$select push_device_register('rlstest token with spaces', 'android')$$,
                 '22023', null, 'a token of the characters of Firebase only');
select throws_ok(format($$insert into push_devices (profile_id, token, platform) values (%L, 'rlstest-forged-0123456789', 'ios')$$,
                        tests.uid('buyer_c')),
                 '42501', null, 'buyer_c: never an insert of their own');
select throws_ok($$update push_devices set disabled_at = now()$$,
                 '42501', null, 'buyer_c: never an update of their own');

-- ===========================================================================
-- Reading: the owner alone
-- ===========================================================================
\set who buyer_d
\ir _as.psql
select is((select count(*) from push_devices where token = :'tok_c')::int, 0,
          'buyer_d: does not see the device of buyer_c');
select is(push_device_unregister(:'tok_c'), false, 'buyer_d: cannot unregister it');
delete from push_devices where token = :'tok_c';
\set who seller_a
\ir _as.psql
select is((select count(*) from push_devices where token = :'tok_c')::int, 0,
          'seller_a: does not see it');
\set who seller_b
\ir _as.psql
select is((select count(*) from push_devices where token = :'tok_c')::int, 0,
          'seller_b: does not see it');
\set who admin
\ir _as.psql
select is((select count(*) from push_devices where token = :'tok_c')::int, 0,
          'admin: does not see it either (owner only)');
reset role;
select is((select count(*) from push_devices where token = :'tok_c')::int, 1,
          'buyer_d: their delete did nothing');

-- The export of the account: its phones, never their token.
\set who buyer_c
\ir _as.psql
select is((select jsonb_array_length(account_export()->'push_devices')), 1,
          'buyer_c: their phone is in their export');
select ok(not (account_export()::text like '%rlstest-token-buyer-c%'),
          'buyer_c: their export never gives the token');
\set who buyer_d
\ir _as.psql
select is((select jsonb_array_length(account_export()->'push_devices')), 0,
          'buyer_d: the export gives their own phones only');
reset role;

-- ===========================================================================
-- One phone, two accounts in turn: the token moves
-- ===========================================================================
\set who buyer_c
\ir _as.psql
\o /dev/null
select push_device_register(:'tok_x', 'android');
\o
\set who buyer_d
\ir _as.psql
select lives_ok(format($$select push_device_register(%L, 'android')$$, :'tok_x'),
                'buyer_d: signs in on the same phone');
reset role;
select is((select profile_id from push_devices where token = :'tok_x'), tests.uid('buyer_d'),
          'the token now belongs to buyer_d');
\set who buyer_c
\ir _as.psql
select is((select count(*) from push_devices where token = :'tok_x')::int, 0,
          'buyer_c: no longer has it');

-- A token refused by Firebase, given again by the application: active again.
reset role;
update push_devices set disabled_at = now() where token = :'tok_x';
\set who buyer_d
\ir _as.psql
\o /dev/null
select push_device_register(:'tok_x', 'android');
\o
select is((select disabled_at from push_devices where token = :'tok_x'), null,
          'registered again: active again');
select is(push_device_unregister(:'tok_x'), true, 'buyer_d: signs out, the device goes');
select is((select count(*) from push_devices where token = :'tok_x')::int, 0, 'it is gone');

-- 10 devices per account at most.
\set who seller_b
\ir _as.psql
\o /dev/null
select push_device_register('rlstest-seller-b-device-' || n, 'android') from generate_series(1, 11) n;
\o
select is((select count(*) from push_devices where token like 'rlstest-seller-b-device-%')::int, 10,
          'seller_b: 10 devices at most');

-- buyer_c deletes their own row (the list of their devices, later).
\set who buyer_c
\ir _as.psql
\o /dev/null
select push_device_register('rlstest-token-buyer-c-second-0123', 'android');
\o
delete from push_devices where token = 'rlstest-token-buyer-c-second-0123';
reset role;
select is((select count(*) from push_devices where token = 'rlstest-token-buyer-c-second-0123')::int, 0,
          'buyer_c: deletes their own device');

-- ===========================================================================
-- The other phones signed out (password changed or reset)
-- ===========================================================================
\set who seller_a
\ir _as.psql
\o /dev/null
select push_device_register('rlstest-seller-a-phone-0123456789', 'ios');
\o
\set who buyer_d
\ir _as.psql
\o /dev/null
select push_device_register('rlstest-buyer-d-phone-' || n || '-0123', 'android') from generate_series(1, 3) n;
\o
select is(push_devices_forget_others('rlstest-buyer-d-phone-1-0123'), 2,
          'buyer_d changes their password on phone 1: the 2 other phones go');
select is((select string_agg(token, ',') from push_devices), 'rlstest-buyer-d-phone-1-0123',
          'buyer_d: this phone keeps its device');
reset role;
select is((select count(*) from push_devices where token = 'rlstest-seller-a-phone-0123456789')::int, 1,
          'the device of seller_a stays');
\set who buyer_d
\ir _as.psql
select is(push_devices_forget_others(null), 1,
          'from the website (no token of the application): every device of buyer_d goes');
select is((select count(*) from push_devices)::int, 0, 'buyer_d: no device left');
\set who anon
\ir _as.psql
select throws_ok($$select push_devices_forget_others(null)$$, '42501', null,
                 'anon: cannot call it');
reset role;

-- ===========================================================================
-- notifications.pushed_at: the server's
-- ===========================================================================
select notification_add(tests.uid('buyer_c'), 'step.advanced', '{}', '/acquereur') as notif_c \gset
\set who buyer_c
\ir _as.psql
select throws_ok(format($$update notifications set pushed_at = now() where id = %L$$, :'notif_c'),
                 '42501', null, 'buyer_c: cannot set pushed_at');
select throws_ok(format($$select push_call(%L)$$, :'notif_c'), '42501', null,
                 'buyer_c: cannot call the push route');
reset role;
select is(has_function_privilege('service_role', 'public.push_call(uuid)', 'execute'), false,
          'push_call: the trigger only, not the service role');
select is(has_function_privilege('authenticated', 'public.notifications_push()', 'execute'), false,
          'notifications_push: not callable by a user');

-- ===========================================================================
-- The call of the route at a new notification (pg_net, Vault)
-- ===========================================================================
\o /dev/null
select vault.create_secret('http://127.0.0.1:9', 'site_url')
 where not exists (select 1 from vault.secrets where name = 'site_url');
\o
select to_regclass('net.http_request_queue') is not null as has_net \gset

select notification_add(tests.uid('buyer_c'), 'step.advanced', '{}', '/acquereur') as pushed \gset
select notification_add(tests.uid('admin'), 'step.advanced', '{}', '/vendeur') as no_device \gset
select notification_add(tests.uid('buyer_c'), 'step.advanced', '{}', '/acquereur', null, null, now(), now())
  as already_read \gset
select notification_add(tests.uid('buyer_c'), 'step.advanced', '{}', '/acquereur', null, null,
                        now() - interval '2 hours') as old_one \gset

-- The queue of pg_net (absent from a database without the extension: the
-- counts are then those expected).
create temp table push_requests as select null::text as url, null::jsonb as body limit 0;
\if :has_net
insert into push_requests
select url, convert_from(body, 'utf8')::jsonb from net.http_request_queue
 where url like '%/api/cron/send-push';
\else
insert into push_requests values ('http://127.0.0.1:9/api/cron/send-push',
                                  jsonb_build_object('notification_id', :'pushed'));
\endif
select is((select count(*) from push_requests where body->>'notification_id' = :'pushed')::int, 1,
          'a notification to an account with a device: the push route is called');
select is((select count(*) from push_requests where body->>'notification_id' = :'no_device')::int, 0,
          'none for an account without a device');
select is((select count(*) from push_requests where body->>'notification_id' = :'already_read')::int, 0,
          'none for a notification written read');
select is((select count(*) from push_requests where body->>'notification_id' = :'old_one')::int, 0,
          'none for an old notification (imported)');

-- A push call that fails never makes the notification fail.
create or replace function public.push_call(p_notification uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'pg_net down';
end;
$$;
select lives_ok(format($$select notification_add(%L, 'step.advanced', '{}', '/acquereur')$$,
                       tests.uid('buyer_c')),
                'the push route unreachable: the notification is written all the same');
select is((select count(*) from notifications where profile_id = tests.uid('buyer_c')
            and type = 'step.advanced' and created_at = now())::int, 4,
          'it is there');

-- ===========================================================================
-- An account closed: its devices go
-- ===========================================================================
update profiles set deleted_at = now() where id = tests.uid('buyer_c');
select is((select count(*) from push_devices where profile_id = tests.uid('buyer_c'))::int, 0,
          'buyer_c closes their account: their devices are deleted');
select is((select count(*) from push_devices where profile_id = tests.uid('seller_b'))::int, 10,
          'not those of seller_b');

select * from finish();
rollback;
