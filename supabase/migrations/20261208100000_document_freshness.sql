-- « Documents périmés ou incomplets : signalement au vendeur du document
-- concerné et de la pièce à actualiser » (avenant n° 2, DECISIONS.md
-- 2026-12-08). The rules (the end of a document from the date read and its
-- validity, « bientôt » within 30 days, the property tax notice, the call of
-- charges, the minutes of the general meetings) are in the code
-- (leenkey/sale-file/freshness.ts); the base keeps what was told to the
-- seller, so that it is told once.
--
-- 1. document_freshness_notices: what was told, once per document and per
--    event (`expiring`: 30 days before its end; `expired`: its end passed),
--    once per property and per type for a file `incomplete` (forgotten when
--    it no longer is, told again if it becomes so again). Written by the
--    daily task alone (service role, through document_freshness_notify);
--    read by the team (back office, read only); nothing for anyone else, the
--    seller included (they read the notification).
-- 2. document_freshness_candidates(p_types): what the task reads (service
--    role only): the documents not deleted of the properties not deleted,
--    not sold, of an active account, whose type ages (a validity in the
--    rules of the team, diagnostic_requirements_of) or is one of `p_types`
--    (the rules of the code), with the date the analysis read (quality « ok »
--    only) and what the rules ask of the type.
-- 3. document_freshness_notify: records a notice and, the first time only,
--    tells the seller (notification « document.to_refresh », in the app and
--    by email through send-notification-emails, one email per property for
--    those found together). Idempotent: a unique key per notice.
-- 4. pg_cron: /api/cron/document-freshness at 5:20 and 6:20 UTC; the route
--    works at 7 h in Paris only (07:20 whatever the season).
--
-- No existing policy nor grant changes.

-- 1. ---------------------------------------------------------------------------
create table public.document_freshness_notices (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  -- The document told about (expiring, expired); null for a file incomplete.
  document_id uuid references public.documents(id) on delete cascade,
  document_type public.document_type not null,
  event text not null check (event in ('expiring', 'expired', 'incomplete')),
  notified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint document_freshness_notices_subject
    check ((event = 'incomplete') = (document_id is null))
);
create unique index document_freshness_notices_document
  on public.document_freshness_notices (document_id, event) where document_id is not null;
create unique index document_freshness_notices_file
  on public.document_freshness_notices (property_id, document_type, event) where document_id is null;
create index document_freshness_notices_property
  on public.document_freshness_notices (property_id);
create trigger document_freshness_notices_set_updated_at
  before update on public.document_freshness_notices
  for each row execute function public.set_updated_at();

alter table public.document_freshness_notices enable row level security;

-- The team reads them (never writes them); nobody else, the seller included.
create policy document_freshness_notices_select_admin on public.document_freshness_notices
  for select to authenticated
  using (public.is_admin());

revoke all on public.document_freshness_notices from anon, authenticated;
grant select on public.document_freshness_notices to authenticated;
grant select, insert, delete on public.document_freshness_notices to service_role;

-- 2. ---------------------------------------------------------------------------
create function public.document_freshness_candidates(p_types public.document_type[])
returns table (property_id uuid, property_type public.property_type, occupancy text,
               document_id uuid, document_type public.document_type, title text,
               created_at timestamptz, document_date text,
               requirement public.diagnostic_requirement, validity_months smallint)
language sql stable security definer set search_path = '' as $$
  with props as (
    select p.id, p.type, p.occupancy
      from public.properties p
      join public.profiles o on o.id = p.owner_id
     where p.deleted_at is null and o.deleted_at is null and o.suspended_at is null
       and not exists (select 1 from public.listings l
                        where l.property_id = p.id and l.status = 'sold')
       and exists (select 1 from public.documents d
                    where d.property_id = p.id and d.deleted_at is null)),
  rules as (
    select props.id as property_id, r.diagnostic, r.requirement, r.validity_months
      from props
      cross join lateral public.diagnostic_requirements_of(props.id, now()) r)
  select props.id, props.type, props.occupancy, d.id, d.type, d.title, d.created_at,
         case when d.analyzed_at is not null and d.analysis ->> 'quality' = 'ok'
                   and coalesce(d.analysis ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
              then d.analysis ->> 'date' end,
         rules.requirement, rules.validity_months
    from props
    join public.documents d on d.property_id = props.id and d.deleted_at is null
    left join rules on rules.property_id = props.id and rules.diagnostic = d.type
   where d.type = any (coalesce(p_types, '{}')) or rules.validity_months is not null
   order by props.id, d.id;
$$;

-- 3. ---------------------------------------------------------------------------
create function public.document_freshness_notify(
  p_property uuid,
  p_type public.document_type,
  p_event text,
  p_document uuid default null,
  p_facts jsonb default '{}'::jsonb
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_city text;
  v_title text;
  v_document_title text;
  v_id uuid;
begin
  if p_event is null or p_event not in ('expiring', 'expired', 'incomplete')
     or (p_event = 'incomplete') <> (p_document is null)
     or p_type is null
     or jsonb_typeof(coalesce(p_facts, '{}'::jsonb)) <> 'object' then
    raise exception 'not a notice' using errcode = '22023';
  end if;
  select p.owner_id, p.city into v_owner, v_city
    from public.properties p where p.id = p_property and p.deleted_at is null;
  if not found then
    return false;
  end if;
  if p_document is not null then
    select d.title into v_document_title from public.documents d
     where d.id = p_document and d.property_id = p_property and d.type = p_type
       and d.deleted_at is null;
    if not found then
      return false;
    end if;
  end if;
  insert into public.document_freshness_notices (property_id, document_id, document_type, event)
  values (p_property, p_document, p_type, p_event)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  select l.title into v_title from public.listings l
   where l.property_id = p_property order by l.created_at desc limit 1;
  -- The facts of the task (dates, why), then those of the base, which win.
  perform public.notification_add(
    v_owner,
    'document.to_refresh',
    coalesce(p_facts, '{}'::jsonb) || jsonb_build_object(
      'entity_id', coalesce(p_document, p_property), 'property_id', p_property,
      'document_id', p_document, 'document_type', p_type, 'document_title', v_document_title,
      'event', p_event, 'title', v_title, 'city', v_city),
    '/vendeur/biens/' || p_property || '/documents',
    'document-refresh:' || p_property,
    now());
  return true;
end;
$$;

revoke execute on function public.document_freshness_candidates(public.document_type[])
  from public, anon, authenticated;
revoke execute on function public.document_freshness_notify(uuid, public.document_type, text, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.document_freshness_candidates(public.document_type[]) to service_role;
grant execute on function public.document_freshness_notify(uuid, public.document_type, text, uuid, jsonb)
  to service_role;

-- 4. ---------------------------------------------------------------------------
-- pg_cron and pg_net (SPEC 19, DECISIONS.md 2026-10-08), as the other routes:
-- at 5:20 and 6:20 UTC; the route works at 7 h in Paris only.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'document-freshness';
    perform cron.schedule('document-freshness', '20 5,6 * * *',
                          $job$select public.cron_call('/api/cron/document-freshness')$job$);
  end if;
end;
$$;
