-- « IA par formule, quotas, budget » (Cédric et Younes, DECISIONS.md
-- 2026-12-10). Cost measured in production: a full analysis of a document
-- is about 0.36 $ (76 000 tokens read, 2 600 written by MODELS.smart), a
-- message of the assistant about 0.01 $.
--
-- 1. The right `ai_extended` (« Assistant étendu », added by
--    20261212120000_ai_extended_feature.sql) for Accompagné and Sérénité, on
--    any base that has the plans (the reference data of production is loaded
--    by supabase/seed/01_plans.sql, which says the same). Read in SQL by
--    property_has_feature (the plan in force, plan_entitlements, never the
--    name of a plan), for the functions of the scheduled tasks and of the
--    buyers, where has_entitlement (owner or team) does not apply.
-- 2. documents.analysis_level: 'quick' (a quick read: the type, the date and
--    the validity of the document, its quality; what the checklist, the
--    freshness and the DDT need, nothing else) or 'full' (the analysis of
--    L3-05). The documents already filed keep 'full' (their analysis done or
--    to come: the new rule applies to the documents filed from now on); a
--    new document has none until it is read. The queue decides when it
--    claims a document: 'full' when the property has `ai_extended` (or the
--    document already had a full one), 'quick' otherwise. A quick read of a
--    property that gains `ai_extended` (an upgrade) is taken again by the
--    queue for its full analysis, automatically, its quick read shown
--    meanwhile and kept if the full one fails.
-- 3. The buyers: the summaries of /acquereur/documents are those of a full
--    analysis (a quick read has none); the assistant of a buyer reads the
--    analyses of a property that has `ai_extended` only
--    (shared_document_answers), and is told how many documents it may not
--    read (shared_document_answers_withheld): it then says it cannot answer
--    from them.
-- 4. The monthly budget of the model (cap of 100 $ at launch, alerts at 50 $
--    and 80 $, the cap itself set in the console of Anthropic, not here):
--    ai_month_usage (the tokens of the month by model, for the daily task
--    and the team) and ai_budget_alerts (each alert sent once a month), and
--    the daily task /api/cron/ai-budget (pg_cron).
--
-- RLS: one new table (ai_budget_alerts) with its policies; no existing
-- policy changed. Functions replaced: document_analysis_claim (one more
-- column), document_analysis_record (one more parameter), _fail, _release,
-- document_analyses and seller_document_analyses (two more columns),
-- shared_document_summaries, shared_document_answers, documents_type_changed.

-- ---------------------------------------------------------------------------
-- 1. The right
-- ---------------------------------------------------------------------------
insert into public.plan_entitlements (plan, feature)
select p.code, 'ai_extended'::public.plan_feature
  from public.plans p
 where p.code in ('accompagne', 'serenite')
on conflict do nothing;

-- The plan in force of a property includes a right: for the functions of
-- the scheduled tasks and of the buyers (never granted to a client: an
-- account asks has_entitlement, for its own property).
create function public.property_has_feature(p_property uuid, p_feature public.plan_feature)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.plan_entitlements e
     where e.plan = public.property_current_plan(p_property) and e.feature = p_feature);
$$;
revoke execute on function public.property_has_feature(uuid, public.plan_feature)
  from public, anon, authenticated;
grant execute on function public.property_has_feature(uuid, public.plan_feature) to service_role;

-- ---------------------------------------------------------------------------
-- 2. The level of an analysis
-- ---------------------------------------------------------------------------
-- Added with a default, dropped at once: every existing row reads 'full'
-- (no update of the rows), a new row has none until it is read (an analysis
-- recorded without a level, by an older caller, reads 'full'). Not
-- readable by a client (the column grants of L3-01): document_analyses
-- gives it to the seller.
alter table public.documents
  add column analysis_level text default 'full'
    check (analysis_level in ('quick', 'full'));
alter table public.documents alter column analysis_level drop default;
-- The quick reads a property that gains the right sends again.
create index documents_quick_reads_idx on public.documents (property_id)
  where analysis_level = 'quick' and analyzed_at is not null and deleted_at is null;

-- A document whose type changes is another document: a quick read goes
-- with its analysis (the level is decided again), a full one stays full.
create or replace function public.documents_type_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.type is distinct from old.type then
    new.analysis := null;
    new.analyzed_at := null;
    new.public_facts_approved_at := null;
    new.analysis_attempts := 0;
    new.analysis_error := null;
    new.analysis_started_at := null;
    new.analysis_level := nullif(old.analysis_level, 'quick');
  end if;
  return new;
end;
$$;

-- Claims the next documents to read, with the level of each: 'full' when
-- the property has `ai_extended` or the document already had a full
-- analysis (filed before the rule), 'quick' otherwise. Takes too the quick
-- reads of a property that now has `ai_extended`, for their full analysis
-- (3 attempts, as any document). Beyond 25 full analyses on a property, the
-- next documents to analyse fully are closed with the error 'limit' (a
-- quick read is not counted). The limits of the last 24 hours, the order
-- and the claim are those of L3-05.
drop function public.document_analysis_claim(int);
create function public.document_analysis_claim(p_limit int default 1)
returns table (document_id uuid, property_id uuid, owner_id uuid, type public.document_type,
               title text, storage_path text, mime_type text, size_bytes int, attempt int,
               last_error text, property_type public.property_type, surface_m2 numeric,
               carrez_m2 numeric, level text)
language sql volatile security definer set search_path = '' as $$
  delete from public.document_analysis_attempts where created_at < now() - interval '48 hours';

  update public.documents d
     set analysis_error = 'limit', analysis_attempts = 3, analysis_started_at = null
   where d.analyzed_at is null and d.deleted_at is null and d.analysis_attempts < 3
     and (d.analysis_started_at is null or d.analysis_started_at < now() - interval '10 minutes')
     and (d.analysis_level = 'full' or public.property_has_feature(d.property_id, 'ai_extended'))
     and (select count(*) from public.documents o
           where o.property_id = d.property_id and o.deleted_at is null
             and o.analyzed_at is not null and coalesce(o.analysis_level, 'full') = 'full') >= 25;

  with recent as (
    select a.property_id, a.owner_id from public.document_analysis_attempts a
     where a.created_at > now() - interval '24 hours'),
  picked as (
    select d.id, d.property_id, d.analysis_error as last_error, p.owner_id as property_owner,
           p.type as property_type, p.surface_m2, p.carrez_m2,
           case when d.analysis_level = 'full'
                     or public.property_has_feature(d.property_id, 'ai_extended')
                then 'full' else 'quick' end as level
      from public.documents d
      join public.properties p on p.id = d.property_id and p.deleted_at is null
     where d.deleted_at is null and d.analysis_attempts < 3
       and (d.analysis_started_at is null or d.analysis_started_at < now() - interval '10 minutes')
       and (d.analyzed_at is null
            or (d.analysis_level = 'quick'
                and public.property_has_feature(d.property_id, 'ai_extended')
                and (select count(*) from public.documents o
                      where o.property_id = d.property_id and o.deleted_at is null
                        and o.analyzed_at is not null and coalesce(o.analysis_level, 'full') = 'full') < 25))
       and (select count(*) from recent) < 500
       and (select count(*) from recent r where r.property_id = d.property_id) < 40
       and (select count(*) from recent r where r.owner_id = p.owner_id) < 60
     order by d.analysis_attempts, d.created_at
     limit greatest(1, least(coalesce(p_limit, 1), 3))
       for update of d skip locked),
  counted as (
    insert into public.document_analysis_attempts (document_id, property_id, owner_id)
    select picked.id, picked.property_id, picked.property_owner from picked)
  update public.documents d
     set analysis_started_at = now(), analysis_attempts = d.analysis_attempts + 1
    from picked
   where d.id = picked.id
  returning d.id, d.property_id, picked.property_owner, d.type, d.title, d.storage_path,
            d.mime_type, d.size_bytes, d.analysis_attempts, picked.last_error,
            picked.property_type, picked.surface_m2, picked.carrez_m2, picked.level;
$$;

-- Records what was read of a document claimed, at its level. A quick read
-- holds its type, its date, its validity and its quality, nothing else (no
-- summary, no point, no fact): refused otherwise. It gives back the
-- attempts of the document, for a full analysis after an upgrade. A full
-- analysis replaces a quick read; nothing replaces a full one. A document
-- « à vérifier » tells its seller (email too), not twice for the same
-- finding when a full analysis follows a quick read.
drop function public.document_analysis_record(uuid, jsonb);
create function public.document_analysis_record(p_document uuid, p_analysis jsonb,
                                                 p_level text default 'full')
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d record;
  v_quality text := p_analysis->>'quality';
  v_before text;
begin
  if jsonb_typeof(p_analysis) is distinct from 'object'
     or v_quality is null
     or v_quality not in ('ok', 'illegible', 'incomplete', 'wrong_type') then
    raise exception 'not an analysis' using errcode = '22023';
  end if;
  if p_level is null or p_level not in ('quick', 'full') then
    raise exception 'not a level of analysis' using errcode = '22023';
  end if;
  if p_level = 'quick'
     and (p_analysis - array['type_detected', 'date', 'valid_until', 'quality', 'quality_note'])
         <> '{}'::jsonb then
    raise exception 'a quick read holds its type, its date, its validity and its quality only'
      using errcode = '22023';
  end if;
  select analysis->>'quality' into v_before from public.documents
   where id = p_document and analyzed_at is not null;
  update public.documents
     set analysis = p_analysis, analyzed_at = now(), analysis_error = null,
         analysis_started_at = null, public_facts_approved_at = null,
         analysis_level = p_level,
         analysis_attempts = case when p_level = 'quick' then 0 else analysis_attempts end
   where id = p_document
     and (analyzed_at is null or (analysis_level = 'quick' and p_level = 'full'))
  returning id, property_id, type, title, deleted_at into d;
  if not found then
    return false;
  end if;
  if d.deleted_at is null and v_quality <> 'ok' and v_quality is distinct from v_before then
    perform public.notification_add(
      (select owner_id from public.properties where id = d.property_id),
      'document.needs_attention',
      jsonb_build_object(
        'entity_id', d.id, 'property_id', d.property_id,
        'title', (select l.title from public.listings l
                   where l.property_id = d.property_id order by l.created_at desc limit 1),
        'city', (select p.city from public.properties p where p.id = d.property_id),
        'document_title', d.title, 'document_type', d.type, 'quality', v_quality),
      '/vendeur/biens/' || d.property_id || '/documents',
      'document-quality:' || d.property_id, now());
  end if;
  return true;
end;
$$;

-- No analysis this time: why. A quick read whose full analysis failed keeps
-- its quick read (the error is not shown while it is there).
create or replace function public.document_analysis_fail(p_document uuid, p_error text, p_final boolean)
returns void
language sql volatile security definer set search_path = '' as $$
  update public.documents
     set analysis_error = p_error,
         analysis_started_at = case when p_final then null else now() end,
         analysis_attempts = case when p_final then 3 else analysis_attempts end
   where id = p_document and (analyzed_at is null or analysis_level = 'quick');
$$;

-- The model could not be asked at all: the attempt is given back.
create or replace function public.document_analysis_release(p_document uuid) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.document_analysis_attempts a
   where a.id = (select max(b.id) from public.document_analysis_attempts b
                  where b.document_id = p_document);
  update public.documents
     set analysis_attempts = greatest(0, analysis_attempts - 1), analysis_started_at = now()
   where id = p_document and (analyzed_at is null or analysis_level = 'quick')
     and analysis_started_at is not null;
$$;

-- The seller: the analyses of a property of theirs, with their level, and
-- whether a quick read is waiting for its full analysis (an upgrade).
drop function public.seller_document_analyses(uuid[]);
drop function public.document_analyses(uuid);
create function public.document_analyses(p_property uuid)
returns table (document_id uuid, status text, error text, analyzed_at timestamptz, analysis jsonb,
               public_facts_approved_at timestamptz, retries_left int, waiting_since timestamptz,
               level text, upgrading boolean)
language sql stable security definer set search_path = '' as $$
  select d.id,
         case when d.analyzed_at is not null then 'done'
              when d.analysis_attempts >= 3 then 'failed'
              else 'pending' end,
         case when d.analyzed_at is null and d.analysis_attempts >= 3
              then coalesce(d.analysis_error, 'unavailable') end,
         d.analyzed_at, d.analysis, d.public_facts_approved_at,
         case when d.analysis_error in ('too_long', 'too_heavy', 'limit') then 0
              else greatest(0, 3 - (select count(*) from unnest(d.analysis_retried_at) r
                                     where r > now() - interval '24 hours'))::int end,
         coalesce((select max(r) from unnest(d.analysis_retried_at) r), d.created_at),
         case when d.analyzed_at is not null then coalesce(d.analysis_level, 'full')
              else d.analysis_level end,
         d.analyzed_at is not null and d.analysis_level = 'quick' and d.analysis_attempts < 3
           and public.property_has_feature(d.property_id, 'ai_extended')
    from public.documents d
   where d.property_id = p_property and d.deleted_at is null
     and (public.owns_property(p_property) or public.is_admin());
$$;

create function public.seller_document_analyses(p_properties uuid[])
returns table (property_id uuid, document_id uuid, status text, error text,
               analyzed_at timestamptz, analysis jsonb, public_facts_approved_at timestamptz,
               retries_left int, waiting_since timestamptz, level text, upgrading boolean)
language sql stable security invoker set search_path = '' as $$
  with mine as materialized (
    select distinct p.id
      from unnest(p_properties) as p(id)
     where public.owns_property(p.id)
  )
  select mine.id, a.document_id, a.status, a.error, a.analyzed_at, a.analysis,
         a.public_facts_approved_at, a.retries_left, a.waiting_since, a.level, a.upgrading
    from mine
    cross join lateral public.document_analyses(mine.id) a;
$$;

revoke execute on function public.document_analysis_claim(int) from public, anon, authenticated;
revoke execute on function public.document_analysis_record(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.document_analysis_claim(int) to service_role;
grant execute on function public.document_analysis_record(uuid, jsonb, text) to service_role;
revoke execute on function public.document_analyses(uuid) from public, anon;
grant execute on function public.document_analyses(uuid) to authenticated;
revoke execute on function public.seller_document_analyses(uuid[]) from public, anon;
grant execute on function public.seller_document_analyses(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. The buyers
-- ---------------------------------------------------------------------------
-- /acquereur/documents: the summaries of a full analysis (a quick read has
-- none), whatever the plan of the property: the analyses already written
-- stay readable.
create or replace function public.shared_document_summaries()
returns table (document_id uuid, title text, type public.document_type, type_detected text,
               document_date text, summary_buyer text, key_facts jsonb, points_of_attention jsonb)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.type, d.analysis->>'type_detected', d.analysis->>'date',
         d.analysis->>'summary_buyer', coalesce(d.analysis->'key_facts', '[]'::jsonb),
         coalesce(d.analysis->'points_of_attention', '[]'::jsonb)
    from public.document_shares s
    join public.documents d on d.id = s.document_id and d.deleted_at is null
    join public.properties p on p.id = d.property_id and p.deleted_at is null
   where s.buyer_id = auth.uid() and d.analyzed_at is not null and d.analysis is not null
     and coalesce(d.analysis_level, 'full') = 'full'
     and d.analysis->>'quality' = 'ok';
$$;

-- The assistant of a buyer (L3-07): the full analyses of the documents
-- shared with them, of a property that has `ai_extended` only.
create or replace function public.shared_document_answers(p_listing uuid default null)
returns table (document_id uuid, property_id uuid, listing_id uuid, listing_title text, city text,
               title text, type public.document_type, type_detected text, document_date text,
               summary_buyer text, key_facts jsonb, points_of_attention jsonb,
               shared_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.property_id, case when l.status = 'published' then l.id end,
         case when l.status = 'published' then l.title end, p.city, d.title, d.type,
         d.analysis->>'type_detected', d.analysis->>'date', d.analysis->>'summary_buyer',
         coalesce(d.analysis->'key_facts', '[]'::jsonb),
         coalesce(d.analysis->'points_of_attention', '[]'::jsonb), s.shared_at
    from public.document_shares s
    join public.documents d on d.id = s.document_id and d.deleted_at is null
    join public.properties p on p.id = d.property_id and p.deleted_at is null
    left join lateral (select li.id, li.title, li.status from public.listings li
                        where li.property_id = p.id and li.deleted_at is null
                        order by li.created_at desc limit 1) l on true
   where s.buyer_id = auth.uid() and d.analyzed_at is not null and d.analysis is not null
     and coalesce(d.analysis_level, 'full') = 'full'
     and d.analysis->>'quality' = 'ok'
     and public.property_has_feature(p.id, 'ai_extended')
     and (p_listing is null
          or exists (select 1 from public.listings li
                      where li.id = p_listing and li.property_id = p.id
                        and li.deleted_at is null))
   order by s.shared_at desc, d.id;
$$;

-- How many documents shared with the caller (of one listing, or of all)
-- the assistant may not read: their property has not `ai_extended`. A
-- number, nothing of the documents themselves.
create function public.shared_document_answers_withheld(p_listing uuid default null)
returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int
    from public.document_shares s
    join public.documents d on d.id = s.document_id and d.deleted_at is null
    join public.properties p on p.id = d.property_id and p.deleted_at is null
   where s.buyer_id = auth.uid()
     and not public.property_has_feature(p.id, 'ai_extended')
     and (p_listing is null
          or exists (select 1 from public.listings li
                      where li.id = p_listing and li.property_id = p.id
                        and li.deleted_at is null));
$$;
revoke execute on function public.shared_document_answers_withheld(uuid) from public, anon;
grant execute on function public.shared_document_answers_withheld(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The monthly budget of the model
-- ---------------------------------------------------------------------------
-- The tokens of a month (Europe/Paris) by model: every answer of the model
-- logged (conversations, suggestions, analyses of documents, summaries,
-- assistant of the site), with the tokens read from the prompt cache and
-- written to it. The daily task (service role) and the team.
create function public.ai_month_usage(p_month date default null)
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
           coalesce(sum(m.input_tokens), 0)::bigint,
           coalesce(sum(m.output_tokens), 0)::bigint,
           coalesce(sum((m.content -> 'usage' ->> 'cacheReadInputTokens')::bigint), 0)::bigint,
           coalesce(sum((m.content -> 'usage' ->> 'cacheCreationInputTokens')::bigint), 0)::bigint
      from public.ai_messages m
     where m.role = 'assistant'
       and m.created_at >= v_month::timestamp at time zone 'Europe/Paris'
       and m.created_at < (v_month + interval '1 month')::timestamp at time zone 'Europe/Paris'
     group by 1
     order by 1;
end;
$$;
revoke execute on function public.ai_month_usage(date) from public, anon;
grant execute on function public.ai_month_usage(date) to authenticated, service_role;

-- Each alert of the budget, once a month and per threshold (in dollars): a
-- row claimed before the email leaves (unique), its sending dated after;
-- a claim without sending for an hour is given back by the next run.
-- Written by the daily task (service role), read by the team.
create table public.ai_budget_alerts (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  threshold_usd int not null check (threshold_usd > 0),
  estimated_usd numeric(10, 2) not null check (estimated_usd >= 0),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint ai_budget_alerts_once unique (month, threshold_usd)
);
create trigger ai_budget_alerts_set_updated_at
  before update on public.ai_budget_alerts
  for each row execute function public.set_updated_at();

alter table public.ai_budget_alerts enable row level security;

create policy ai_budget_alerts_select_admin on public.ai_budget_alerts
  for select to authenticated
  using (public.is_admin());

revoke all on public.ai_budget_alerts from anon, authenticated;
grant select on public.ai_budget_alerts to authenticated;
grant select, insert, update, delete on public.ai_budget_alerts to service_role;

-- Every day at 7:47 in Paris in winter, 8:47 in summer (pg_cron, UTC).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ai-budget';
    perform cron.schedule('ai-budget', '47 6 * * *',
                          $job$select public.cron_call('/api/cron/ai-budget')$job$);
  end if;
end;
$$;
