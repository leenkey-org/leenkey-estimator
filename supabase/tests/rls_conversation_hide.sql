-- « Supprimer la conversation » for oneself (DECISIONS.md 2026-12-09): a
-- participant hides a listing conversation from their own list; the other
-- participant and the team keep it; it comes back with a later message;
-- hiding marks it read (and its notifications); never the adviser's, never
-- for someone else.
begin;
\ir _helpers.psql
select plan(28);
\ir _plan.psql

-- seller_a: a published listing; buyer_c writes to it.
\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '12 rue de la Gare', '91600', 'Savigny-sur-Orge', 68, 3)
returning id as prop_a \gset
insert into listings (property_id, title, description, price_cents)
values (:'prop_a', 'Appartement 3 pièces', 'Proche gare.', 35000000)
returning id as listing_a \gset
\o /dev/null
select tests.dpe(:'listing_a');
select listing_submit(:'listing_a');
\o

\set who admin
\ir _as.psql
\o /dev/null
select listing_publish(:'listing_a');
\o

\set who buyer_c
\ir _as.psql
select conversation_open(:'listing_a', 'Bonjour, est-il toujours disponible ?') as conv \gset

-- The message ten minutes ago (one transaction, one now()).
reset role;
update messages set created_at = now() - interval '10 minutes' where conversation_id = :'conv';
update conversations set last_message_at = now() - interval '10 minutes',
                         buyer_last_read_at = now() - interval '10 minutes'
 where id = :'conv';

-- An advisor conversation of seller_a (the webhook opens it for a paid plan;
-- inserted as the owner here), with a message of the team.
insert into conversations (kind, property_id, seller_id)
values ('advisor', :'prop_a', tests.uid('seller_a'))
returning id as advisor \gset
insert into messages (conversation_id, sender_id, body, kind)
values (:'advisor', tests.uid('admin'), 'Bonjour, je suis votre conseiller Leenkey.', 'system');

-- ===========================================================================
-- Before: both participants see it, seller_a has it unread
-- ===========================================================================
\set who seller_a
\ir _as.psql
select ok(exists (select 1 from conversation_summaries() where id = :'conv'),
          'seller_a: the conversation is in their list');
select is((select unread from conversation_summaries() where id = :'conv'), true,
          'seller_a: the buyer message is unread');
select is((select count(*)::int from notifications
            where profile_id = tests.uid('seller_a') and group_key = 'conversation:' || :'conv'
              and read_at is null), 1,
          'seller_a: one unread notification of the message');

-- ===========================================================================
-- Who cannot hide it
-- ===========================================================================
\set who anon
\ir _as.psql
select throws_ok(format('select conversation_hide(%L)', :'conv'), '42501', null,
                 'anon: cannot hide a conversation');
select throws_ok('select * from conversation_hides', '42501', null,
                 'anon: cannot read the hidden conversations');

\set who buyer_d
\ir _as.psql
select throws_ok(format('select conversation_hide(%L)', :'conv'), '42501', null,
                 'buyer_d: not a participant, cannot hide it');

\set who seller_b
\ir _as.psql
select throws_ok(format('select conversation_hide(%L)', :'conv'), '42501', null,
                 'seller_b: not a participant, cannot hide it');

\set who admin
\ir _as.psql
select throws_ok(format('select conversation_hide(%L)', :'conv'), '42501', null,
                 'admin: cannot hide a conversation for one of its participants');
select throws_ok(format('select conversation_hide(%L)', gen_random_uuid()), '42501', null,
                 'a conversation that does not exist: refused');

\set who seller_a
\ir _as.psql
select throws_ok(format('select conversation_hide(%L)', :'advisor'), '22023', null,
                 'seller_a: the conversation with the adviser cannot be hidden');
select throws_ok(format($$insert into conversation_hides (conversation_id, profile_id)
                          values (%L, tests.uid('seller_a'))$$, :'conv'), '42501', null,
                 'seller_a: no direct insert, only through conversation_hide');

-- ===========================================================================
-- seller_a hides it
-- ===========================================================================
select lives_ok(format('select conversation_hide(%L)', :'conv'), 'seller_a: hides the conversation');
select ok(not exists (select 1 from conversation_summaries() where id = :'conv'),
          'seller_a: gone from their list');
select ok(exists (select 1 from conversation_summaries() where id = :'advisor'),
          'seller_a: the adviser stays in their list');
select is((select count(*)::int from conversation_hides where conversation_id = :'conv'), 1,
          'seller_a: reads their own hide');
select is((select count(*)::int from notifications
            where profile_id = tests.uid('seller_a') and group_key = 'conversation:' || :'conv'
              and read_at is null), 0,
          'seller_a: its notification is read');
select lives_ok(format('select conversation_hide(%L)', :'conv'),
                'seller_a: hiding it again changes nothing');
select throws_ok(format($$delete from conversation_hides where conversation_id = %L$$, :'conv'),
                 '42501', null, 'seller_a: cannot delete their hide directly');

\set who buyer_c
\ir _as.psql
select ok(exists (select 1 from conversation_summaries() where id = :'conv'),
          'buyer_c: keeps the conversation');
select is((select count(*)::int from messages where conversation_id = :'conv'), 1,
          'buyer_c: keeps its messages');
select is((select count(*)::int from conversation_hides), 0,
          'buyer_c: does not see the hide of seller_a');

\set who admin
\ir _as.psql
select is((select count(*)::int from messages where conversation_id = :'conv'), 1,
          'admin: still reads the messages of the hidden conversation');
select is((select count(*)::int from conversation_hides), 0,
          'admin: the hides are not read by the team either');

-- ===========================================================================
-- A message after the hide brings it back
-- ===========================================================================
-- The hide five minutes ago: the next message is later.
reset role;
update conversation_hides set hidden_at = now() - interval '5 minutes' where conversation_id = :'conv';
update conversations set seller_last_read_at = now() - interval '5 minutes' where id = :'conv';

\set who buyer_c
\ir _as.psql
select lives_ok(format($$insert into messages (conversation_id, sender_id, body)
                         values (%L, tests.uid('buyer_c'), 'Et la cave ?')$$, :'conv'),
                'buyer_c: writes again');

\set who seller_a
\ir _as.psql
select ok(exists (select 1 from conversation_summaries() where id = :'conv'),
          'seller_a: the conversation is back in their list');
select is((select unread from conversation_summaries() where id = :'conv'), true,
          'seller_a: with the new message unread');

-- ===========================================================================
-- The buyer side hides too
-- ===========================================================================
\set who buyer_c
\ir _as.psql
select lives_ok(format('select conversation_hide(%L)', :'conv'), 'buyer_c: hides the conversation');
select ok(not exists (select 1 from conversation_summaries() where id = :'conv'),
          'buyer_c: gone from their list, still in the one of seller_a');

select * from finish();
rollback;
