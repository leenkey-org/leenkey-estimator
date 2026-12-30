-- S-15 (docs/SECURITE.md, audit of 2026-12-27): the answers of the model and
-- the results of the tools enter the log of an account through this site's
-- server only (ai_message_log, with the key derived from CRON_SECRET); an
-- account inserts directly only its own messages, never a model nor tokens;
-- the tokens are bounded; the usage of the month never raises on a row and
-- counts only what is a number.
begin;
\ir _helpers.psql
select plan(38);
\ir _plan.psql

reset role;
select is(has_function_privilege('anon', 'public.ai_message_log(text, uuid, text, jsonb, text, int, int)', 'execute'),
          false, 'ai_message_log: never a visitor');
select is(has_function_privilege('authenticated', 'public.ai_message_log(text, uuid, text, jsonb, text, int, int)', 'execute'),
          true, 'ai_message_log: an account, with the key of the server');
select is(has_column_privilege('authenticated', 'public.ai_messages', 'input_tokens', 'insert')
          or has_column_privilege('authenticated', 'public.ai_messages', 'output_tokens', 'insert')
          or has_column_privilege('authenticated', 'public.ai_messages', 'model', 'insert'),
          false, 'ai_messages: a client writes neither the model nor the tokens');
select is(has_column_privilege('authenticated', 'public.ai_messages', 'content', 'insert'), true,
          'ai_messages: a client still writes its own messages');

-- Seller A --------------------------------------------------------------------
\set who seller_a
\ir _as.psql
insert into ai_conversations (profile_id, context) values (tests.uid('seller_a'), 'seller')
returning id as conv \gset

select lives_ok(format($$insert into ai_messages (conversation_id, role, content)
                         values (%L, 'user', '{"type":"user","text":"Bonjour","context":null}')$$, :'conv'),
                'seller_a: inserts its own message');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content)
                          values (%L, 'assistant', '{"type":"assistant","blocks":[]}')$$, :'conv'),
                 '42501', null, 'seller_a: never an answer of the model, even without tokens');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content, model, input_tokens, output_tokens)
                          values (%L, 'assistant', '{"type":"assistant","blocks":[]}', 'forged', 1500000, 150000)$$, :'conv'),
                 '42501', null, 'seller_a: never an answer with tokens of its choice');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content, input_tokens)
                          values (%L, 'user', '{}', -100000)$$, :'conv'),
                 '42501', null, 'seller_a: no tokens on its own message either');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content, model)
                          values (%L, 'user', '{}', 'forged')$$, :'conv'),
                 '42501', null, 'seller_a: nor a model');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content)
                          values (%L, 'tool', '{"type":"tool_result","tool_use_id":"toolu_x","name":"get_my_properties","status":"done","result":{}}')$$, :'conv'),
                 '42501', null, 'seller_a: never the result of a tool that reads');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content)
                          values (%L, 'tool', '{"type":"tool_result","tool_use_id":"toolu_x","name":"update_listing_price","status":"declined"}')$$, :'conv'),
                 '42501', null, 'seller_a: nor a result that is not a confirmation');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content)
                          values (%L, 'tool', '{"type":"tool_result","tool_use_id":"toolu_x","name":"create_case","status":"confirmed"}')$$, :'conv'),
                 '42501', null, 'seller_a: nor the confirmation of a tool written by a function of the base');
-- What ai_listing_update and ai_prefill_offer write with the rights of the
-- caller (rls_assistant.sql, rls_ai_prefill_offer.sql): the only result a
-- client still inserts. It counts for nothing in the budget.
select lives_ok(format($$insert into ai_messages (conversation_id, role, content)
                         values (%L, 'tool', '{"type":"tool_result","tool_use_id":"toolu_c","name":"update_listing_price","status":"confirmed","result":{"updated":true}}')$$, :'conv'),
                'seller_a: the confirmed result of ai_listing_update, in its shape');

-- The function: the key of the server first.
select throws_ok(format($$select ai_message_log(null, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 5)$$, :'conv'),
                 '42501', null, 'seller_a: nothing without the key of the server');
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 5)$$,
                        repeat('0', 64), :'conv'),
                 '42501', null, 'seller_a: nothing with a key made up');
select lives_ok(format($$select ai_message_log(%L, %L, 'assistant',
                           '{"type":"assistant","blocks":[],"stopReason":"end_turn","usage":{"cacheReadInputTokens":40,"cacheCreationInputTokens":4}}',
                           'model-log-test', 1200, 300)$$, :'server_key', :'conv'),
                'the site, for seller_a: logs an answer and its tokens');
select is((select model || '|' || input_tokens || '|' || output_tokens from ai_messages
            where conversation_id = :'conv' and role = 'assistant'),
          'model-log-test|1200|300', 'seller_a: reads it in its log');
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', -1, 5)$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: never negative tokens');
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 2000001, 5)$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: never more input tokens than the cap');
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 200001)$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: never more output tokens than the cap');
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', null, 10, 5)$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: an answer has its model');
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"suggestion"}', 'm', 10, 5)$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: an answer in the shape of an answer');
select throws_ok(format($$select ai_message_log(%L, %L, 'user', '{"type":"user","text":"x","context":null}')$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: an answer or a result only');
select lives_ok(format($$select ai_message_log(%L, %L, 'tool',
                           '{"type":"tool_result","tool_use_id":"toolu_1","name":"get_my_properties","status":"done","result":{}}')$$,
                       :'server_key', :'conv'),
                'the site, for seller_a: logs the result of a tool');
select throws_ok(format($$select ai_message_log(%L, %L, 'tool',
                            '{"type":"tool_result","tool_use_id":"toolu_1","name":"get_my_properties","status":"error","result":{}}')$$,
                        :'server_key', :'conv'),
                 '23505', null, 'the site: a second result for the same call is refused');
select throws_ok(format($$select ai_message_log(%L, %L, 'tool',
                            '{"type":"tool_result","tool_use_id":"toolu_2","name":"x","status":"done"}', 'm', 10, 5)$$,
                        :'server_key', :'conv'),
                 '22023', null, 'the site: a result has neither model nor tokens');

-- The log of a scheduled task, in the name of seller_a: closed to them.
reset role;
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '1 rue du Journal', '99961', 'Logville', 50, 2)
returning id as prop \gset
insert into ai_conversations (profile_id, context, kind, property_id)
values (tests.uid('seller_a'), 'seller', 'listing_summary', :'prop')
returning id as task_log \gset
\set who seller_a
\ir _as.psql
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 5)$$,
                        :'server_key', :'task_log'),
                 '42501', null, 'seller_a: never the log of a scheduled task, even through the site');

-- Seller B, admin, visitor ----------------------------------------------------
\set who seller_b
\ir _as.psql
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 5)$$,
                        :'server_key', :'conv'),
                 '42501', null, 'seller_b: never the conversation of seller_a');
\set who buyer_c
\ir _as.psql
select throws_ok(format($$select ai_message_log(%L, %L, 'tool',
                            '{"type":"tool_result","tool_use_id":"toolu_9","name":"x","status":"done"}')$$,
                        :'server_key', :'conv'),
                 '42501', null, 'buyer_c: neither');
select is((select count(*)::int from ai_messages where conversation_id = :'conv'), 0,
          'buyer_c: reads nothing of it');
\set who admin
\ir _as.psql
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 5)$$,
                        :'server_key', :'conv'),
                 '42501', null, 'admin: reads the log of seller_a, never writes in it');
select is((select count(*)::int from ai_messages where conversation_id = :'conv' and role = 'assistant'), 1,
          'admin: reads the answer logged');
\set who anon
\ir _as.psql
select throws_ok(format($$select ai_message_log(%L, %L, 'assistant', '{"type":"assistant","blocks":[]}', 'm', 10, 5)$$,
                        :'server_key', :'conv'),
                 '42501', null, 'anon: never, even with the key');

-- The caps, whoever writes ----------------------------------------------------
reset role;
select throws_ok(format($$insert into ai_messages (conversation_id, role, content, model, input_tokens, output_tokens)
                          values (%L, 'assistant', '{}', 'm', -1, 0)$$, :'task_log'),
                 '23514', null, 'the table: no negative tokens');
select throws_ok(format($$insert into ai_messages (conversation_id, role, content, model, input_tokens, output_tokens)
                          values (%L, 'assistant', '{}', 'm', 0, 200001)$$, :'task_log'),
                 '23514', null, 'the table: no tokens above the cap');

-- The usage of the month: rows whose cache figures are not numbers (they
-- could be written before this migration) count for what is a number.
insert into ai_messages (conversation_id, role, content, model, input_tokens, output_tokens) values
  (:'task_log', 'assistant', '{"usage": {"cacheReadInputTokens": "abc", "cacheCreationInputTokens": -5}}',
   'model-log-test', 100, 10),
  (:'task_log', 'assistant', '{"usage": {"cacheReadInputTokens": 1e30, "cacheCreationInputTokens": {"a": 1}}}',
   'model-log-test', 100, 10),
  (:'task_log', 'assistant', '{"usage": "none"}', 'model-log-test', null, null),
  (:'task_log', 'assistant', '{"usage": {"cacheReadInputTokens": 60, "cacheCreationInputTokens": 6}}',
   'model-log-test', 100, 10);
set local role service_role;
select is((select answers || '|' || input_tokens || '|' || output_tokens || '|' || cache_read_tokens || '|' || cache_write_tokens
             from ai_month_usage() where model = 'model-log-test'),
          '5|1500|330|100|10', 'the daily task: the month, whatever the rows hold');
\set who admin
\ir _as.psql
select is((select sum(answers) || '|' || sum(input_tokens) || '|' || sum(cache_read_tokens) || '|' || sum(cache_write_tokens)
             from admin_ai_usage(1) where model = 'model-log-test'),
          '5|1500|100|10', 'admin: the tokens by day too');
\set who seller_a
\ir _as.psql
select throws_ok('select * from ai_month_usage()', '42501', null, 'seller_a: still never the tokens of the month');

select * from finish();
rollback;
