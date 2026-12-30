-- Security audit of 2026-12-27, S-15 (docs/SECURITE.md): the rows of the
-- log of the assistant that feed the budget of the month are written by this
-- site's server only. Until now an account could insert into its own
-- conversations rows « assistant » with the tokens, the model and the cache
-- figures of its choice (policy ai_messages_insert_own and the column grants
-- of 20261015130000_plans_sales_messaging.sql); since
-- 20261212120100_ai_plans_budget.sql those rows drive the estimate of the
-- month, its alerts and the pause of the free assistant.
--
-- !! An existing policy changes: ai_messages_insert_own (see 3). !!
-- !! Two existing functions are replaced: ai_month_usage(date) and       !!
-- !! admin_ai_usage(integer) (see 2), same signatures and grants.         !!
--
-- 1. ai_messages.input_tokens and output_tokens: null, or from 0 to a cap
--    (2 000 000 and 200 000: twice the largest context window of a model,
--    1 000 000 tokens, and well above the largest answer a model writes,
--    128 000 tokens; the site asks for 16 000 at most, core/ai/models.ts).
--    Added « not valid » (the new rows are checked at once), then validated
--    if the rows of before comply; if a row of before does not (a row forged
--    while the hole was open), the constraint stays « not valid » and a
--    warning says so: nothing is deleted here.
-- 2. ai_month_usage(date) and admin_ai_usage(integer) never raise on a row
--    and count only what is a number: the cache figures kept in the content
--    are cast only when they match ^[0-9]{1,12}$, the tokens of the columns
--    are counted only within the caps of 1 (a row of before outside them
--    counts for nothing).
-- 3. ai_message_log(server key, conversation, role, content, model, tokens):
--    the only way an answer of the model (« assistant ») or the result of a
--    tool written by the site (« tool ») enters the log of an account. It
--    proves the caller is this site's server (rate_limit_server: the key
--    derived from CRON_SECRET, checked against the Vault, as rate_limit_hit
--    and listing_view_increment), then that the conversation is the one of
--    auth.uid() and is not the log of a scheduled task. Without the secret
--    in the Vault it refuses everything (42501): the answers of the model are
--    then not logged, and the site says the assistant is unavailable.
--    The policy ai_messages_insert_own is replaced: a client inserts
--    directly only its own messages (role « user ») and, because
--    ai_listing_update and ai_prefill_offer run with the rights of the
--    caller (security invoker, so that the policies of listings and offers
--    apply), the confirmed result of those three tools in the exact shape
--    these functions write; never an answer of the model, never a model or
--    tokens (the column grants on model, input_tokens and output_tokens are
--    revoked). A result forged in that shape counts for nothing in the
--    budget and changes only the account's own conversation.
--    Unchanged: ai_messages_select_own_or_admin, the restrictive policy
--    ai_messages_no_own_task_log, the functions that write as their owner
--    (ai_visitor_*, ai_advisor_handoff, ai_create_case) and the scheduled
--    tasks (service role).
--
-- RLS: policy ai_messages_insert_own replaced as said in 3; insert grants on
-- ai_messages.model, input_tokens and output_tokens revoked from
-- authenticated; no table created; no enum value added.

-- 1. ---------------------------------------------------------------------------
alter table public.ai_messages
  add constraint ai_messages_input_tokens_check
    check (input_tokens is null or input_tokens between 0 and 2000000) not valid,
  add constraint ai_messages_output_tokens_check
    check (output_tokens is null or output_tokens between 0 and 200000) not valid;

do $$
begin
  alter table public.ai_messages validate constraint ai_messages_input_tokens_check;
  alter table public.ai_messages validate constraint ai_messages_output_tokens_check;
exception when check_violation then
  raise warning 'ai_messages: rows of before break the caps on the tokens; the constraints stay NOT VALID (new rows are checked). Find them: select id, conversation_id, input_tokens, output_tokens from public.ai_messages where input_tokens not between 0 and 2000000 or output_tokens not between 0 and 200000;';
end;
$$;

-- 2. ---------------------------------------------------------------------------
-- ai_month_usage of 20261212120100_ai_plans_budget.sql, tolerant.
create or replace function public.ai_month_usage(p_month date default null)
returns table (model text, answers bigint, input_tokens bigint, output_tokens bigint,
               cache_read_tokens bigint, cache_write_tokens bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_month date := date_trunc('month',
                    coalesce(p_month, (now() at time zone 'Europe/Paris')::date))::date;
begin
  if not (current_user = 'service_role' or public.is_admin()) then
    raise exception 'ai_month_usage: team only' using errcode = '42501';
  end if;
  return query
    select coalesce(m.model, ''),
           count(*),
           coalesce(sum(case when m.input_tokens between 0 and 2000000
                             then m.input_tokens else 0 end), 0)::bigint,
           coalesce(sum(case when m.output_tokens between 0 and 200000
                             then m.output_tokens else 0 end), 0)::bigint,
           coalesce(sum(case when m.content -> 'usage' ->> 'cacheReadInputTokens' ~ '^[0-9]{1,12}$'
                             then (m.content -> 'usage' ->> 'cacheReadInputTokens')::bigint
                             else 0 end), 0)::bigint,
           coalesce(sum(case when m.content -> 'usage' ->> 'cacheCreationInputTokens' ~ '^[0-9]{1,12}$'
                             then (m.content -> 'usage' ->> 'cacheCreationInputTokens')::bigint
                             else 0 end), 0)::bigint
      from public.ai_messages m
     where m.role = 'assistant'
       and m.created_at >= v_month::timestamp at time zone 'Europe/Paris'
       and m.created_at < (v_month + interval '1 month')::timestamp at time zone 'Europe/Paris'
     group by 1
     order by 1;
end;
$$;

-- admin_ai_usage of 20261112140000_admin_assistant.sql, tolerant.
create or replace function public.admin_ai_usage(p_days integer default 30)
returns table (
  day date,
  context text,
  model text,
  answers bigint,
  input_tokens bigint,
  output_tokens bigint,
  cache_read_tokens bigint,
  cache_write_tokens bigint
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin_ai_usage: admin only' using errcode = '42501';
  end if;
  return query
    select (m.created_at at time zone 'Europe/Paris')::date,
           c.context,
           coalesce(m.model, ''),
           count(*),
           coalesce(sum(case when m.input_tokens between 0 and 2000000
                             then m.input_tokens else 0 end), 0)::bigint,
           coalesce(sum(case when m.output_tokens between 0 and 200000
                             then m.output_tokens else 0 end), 0)::bigint,
           -- Read from the prompt cache, written to it: kept beside the
           -- answer (core/ai/log.ts), billed apart from input_tokens.
           coalesce(sum(case when m.content -> 'usage' ->> 'cacheReadInputTokens' ~ '^[0-9]{1,12}$'
                             then (m.content -> 'usage' ->> 'cacheReadInputTokens')::bigint
                             else 0 end), 0)::bigint,
           coalesce(sum(case when m.content -> 'usage' ->> 'cacheCreationInputTokens' ~ '^[0-9]{1,12}$'
                             then (m.content -> 'usage' ->> 'cacheCreationInputTokens')::bigint
                             else 0 end), 0)::bigint
      from public.ai_messages m
      join public.ai_conversations c on c.id = m.conversation_id
     where m.role = 'assistant'
       and m.created_at >= (date_trunc('day', now() at time zone 'Europe/Paris')
                            - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366) - 1))
                           at time zone 'Europe/Paris'
     group by 1, 2, 3
     order by 1 desc, 2, 3;
end;
$$;

-- 3. ---------------------------------------------------------------------------
-- An answer of the model or a result of a tool, written by the site with the
-- session of the person (core/ai/log.ts). The unique index of the results of
-- a tool (ai_messages_tool_result_idx) answers a second result with 23505,
-- as the direct insert did.
create function public.ai_message_log(
  p_server text,
  p_conversation uuid,
  p_role text,
  p_content jsonb,
  p_model text default null,
  p_input_tokens int default null,
  p_output_tokens int default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  perform public.rate_limit_server(p_server);
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ai_conversations c
                  where c.id = p_conversation and c.profile_id = uid
                    and c.kind not in ('listing_summary', 'document_analysis')) then
    raise exception 'assistant conversation not found' using errcode = '42501';
  end if;
  if p_content is null or jsonb_typeof(p_content) <> 'object'
     or octet_length(p_content::text) > 524288 then
    raise exception 'ai_message_log: invalid content' using errcode = '22023';
  end if;
  if p_role = 'assistant' then
    if p_content ->> 'type' is distinct from 'assistant'
       or jsonb_typeof(p_content -> 'blocks') is distinct from 'array'
       or p_model is null or char_length(p_model) not between 1 and 100
       or p_input_tokens is null or p_input_tokens not between 0 and 2000000
       or p_output_tokens is null or p_output_tokens not between 0 and 200000 then
      raise exception 'ai_message_log: invalid answer' using errcode = '22023';
    end if;
    insert into public.ai_messages (conversation_id, role, content, model, input_tokens, output_tokens)
    values (p_conversation, 'assistant', p_content, p_model, p_input_tokens, p_output_tokens);
  elsif p_role = 'tool' then
    if p_content ->> 'type' is distinct from 'tool_result'
       or char_length(coalesce(p_content ->> 'tool_use_id', '')) not between 1 and 200
       or p_model is not null or p_input_tokens is not null or p_output_tokens is not null then
      raise exception 'ai_message_log: invalid result' using errcode = '22023';
    end if;
    insert into public.ai_messages (conversation_id, role, content)
    values (p_conversation, 'tool', p_content);
  else
    raise exception 'ai_message_log: an answer or a result only' using errcode = '22023';
  end if;
end;
$$;
comment on function public.ai_message_log(text, uuid, text, jsonb, text, int, int) is
  'S-15 (docs/SECURITE.md, 2026-12-27): the answers of the model and the results of the tools enter the log of an account through this site''s server only.';

revoke execute on function public.ai_message_log(text, uuid, text, jsonb, text, int, int)
  from public, anon;
grant execute on function public.ai_message_log(text, uuid, text, jsonb, text, int, int)
  to authenticated;

drop policy ai_messages_insert_own on public.ai_messages;
create policy ai_messages_insert_own on public.ai_messages
  for insert to authenticated
  with check (
    public.owns_ai_conversation(conversation_id)
    and model is null and input_tokens is null and output_tokens is null
    and (role = 'user'
         -- What ai_listing_update and ai_prefill_offer write, with the
         -- rights of the caller.
         or (role = 'tool'
             and content ->> 'type' = 'tool_result'
             and content ->> 'status' = 'confirmed'
             and content ->> 'name' in ('update_listing_description', 'update_listing_price',
                                        'prefill_offer')))
  );
revoke insert (model, input_tokens, output_tokens) on public.ai_messages from authenticated;
