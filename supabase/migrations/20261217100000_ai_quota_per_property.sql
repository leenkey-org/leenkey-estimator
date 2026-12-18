-- The daily limit of the assistant per paid property (Cédric, approved by
-- Younes, DECISIONS.md 2026-12-17). A property whose plan in force gives the
-- right `ai_extended` (Accompagné, Sérénité; property_has_feature, never the
-- name of a plan) has its own count of the day: 100 questions (the number is
-- in core/ai/quotas.ts, given by the caller as before), independent of the
-- other properties of the account, never carried over to another property
-- nor to the next day (midnight in Europe/Paris, as the count of the
-- account). Everything else keeps the count of the account
-- (profiles.ai_messages_today): the Autonomie properties, the conversations
-- of a buyer, a conversation about no property when the account has no paid
-- property. Which count a message uses is decided by the server of the site
-- (leenkey/ai/quota-counter.ts) and checked here: the property given must be
-- the caller's, not deleted, with the right.
--
-- 1. ai_property_quotas: the count of the day of a paid property, one row
--    per property, written by ai_quota_consume only (security definer).
--    Read by the owner of the property and by the team.
-- 2. ai_quota_consume(p_limit, p_property default null): a new version (the
--    old one, with p_limit only, dropped: one function, so that the API
--    never has two to choose from). Without a property, the count of the
--    account as before (same results, same errors); with one, its count.
-- 3. ai_paid_property_quotas(): the paid properties of the caller and their
--    count of today, for « Messages restants » and to choose the count of a
--    message (property_has_feature is not granted to a client).
-- 4. The text of the plan Accompagné says the limit is per property, as
--    supabase/seed/01_plans.sql (as 20261214100000_plans_texts_2026_12.sql).
--
-- RLS: one new table with its policies; no existing policy changed; no enum
-- value added.

-- 1. ---------------------------------------------------------------------------
create table public.ai_property_quotas (
  property_id uuid primary key references public.properties(id) on delete cascade,
  used integer not null check (used >= 0),
  day date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
comment on table public.ai_property_quotas is
  'The count of the day of the assistant for a property under a paid plan (DECISIONS.md 2026-12-17): written by ai_quota_consume only.';
create trigger ai_property_quotas_set_updated_at
  before update on public.ai_property_quotas
  for each row execute function public.set_updated_at();

alter table public.ai_property_quotas enable row level security;

create policy ai_property_quotas_select on public.ai_property_quotas
  for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.properties p
                where p.id = ai_property_quotas.property_id
                  and p.owner_id = (select auth.uid()))
  );

revoke all on public.ai_property_quotas from anon, authenticated;
grant select on public.ai_property_quotas to authenticated;
grant select on public.ai_property_quotas to service_role;

-- 2. ---------------------------------------------------------------------------
drop function public.ai_quota_consume(integer);

create function public.ai_quota_consume(p_limit integer, p_property uuid default null)
returns table (allowed boolean, used integer)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_used integer;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'ai_quota_consume: signed-in active account required' using errcode = '42501';
  end if;
  if p_limit is not null and p_limit < 0 then
    raise exception 'ai_quota_consume: the limit is a positive number' using errcode = '22023';
  end if;

  if p_property is null then
    -- The count of the account (unchanged): one update, two messages sent at
    -- the same moment never both take the last place.
    update public.profiles p
       set ai_messages_today = case when p.ai_messages_date = v_today then p.ai_messages_today + 1 else 1 end,
           ai_messages_date = v_today
     where p.id = auth.uid()
       and (p_limit is null
            or (case when p.ai_messages_date = v_today then p.ai_messages_today else 0 end) < p_limit)
    returning p.ai_messages_today into v_used;
    if found then
      return query select true, v_used;
      return;
    end if;
    -- The limit is reached: nothing counted.
    return query
      select false, case when p.ai_messages_date = v_today then p.ai_messages_today else 0 end
        from public.profiles p where p.id = auth.uid();
    return;
  end if;

  -- The count of a property: the caller's, not deleted, under a plan with
  -- the right (never the name of the plan).
  if not exists (select 1 from public.properties p
                  where p.id = p_property and p.owner_id = auth.uid() and p.deleted_at is null)
     or not public.property_has_feature(p_property, 'ai_extended') then
    raise exception 'ai_quota_consume: a property of the account under a paid plan required'
      using errcode = '42501';
  end if;

  if p_limit is null or p_limit > 0 then
    -- One statement: two messages at the same moment never both take the last place.
    insert into public.ai_property_quotas as q (property_id, used, day)
    values (p_property, 1, v_today)
    on conflict (property_id) do update
       set used = case when q.day = v_today then q.used + 1 else 1 end,
           day = v_today
     where q.day <> v_today or p_limit is null or q.used < p_limit
    returning q.used into v_used;
    if found then
      return query select true, v_used;
      return;
    end if;
  end if;
  -- The limit is reached: nothing counted.
  return query
    select false, coalesce((select case when q.day = v_today then q.used else 0 end
                              from public.ai_property_quotas q
                             where q.property_id = p_property), 0);
end;
$$;

revoke execute on function public.ai_quota_consume(integer, uuid) from public, anon;
grant execute on function public.ai_quota_consume(integer, uuid) to authenticated;

-- 3. ---------------------------------------------------------------------------
-- The properties of the caller under a plan with `ai_extended`, the most
-- recent first, and what each has counted today (0 on another day).
create function public.ai_paid_property_quotas()
returns table (property_id uuid, used integer)
language sql stable security definer set search_path = '' as $$
  select p.id,
         coalesce((select q.used from public.ai_property_quotas q
                    where q.property_id = p.id
                      and q.day = (now() at time zone 'Europe/Paris')::date), 0)
    from public.properties p
   where p.owner_id = (select auth.uid())
     and p.deleted_at is null
     and public.property_has_feature(p.id, 'ai_extended')
   order by p.created_at desc, p.id;
$$;

revoke execute on function public.ai_paid_property_quotas() from public, anon;
grant execute on function public.ai_paid_property_quotas() to authenticated;

-- 4. ---------------------------------------------------------------------------
update public.plans
   set features = array_replace(features, 'Assistant IA : 100 questions par jour',
                                'Assistant IA : 100 questions par jour pour ce bien')
 where 'Assistant IA : 100 questions par jour' = any(features);
