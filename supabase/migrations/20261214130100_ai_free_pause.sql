-- The free assistant paused before the cap of Anthropic (Younes,
-- DECISIONS.md 2026-12-13). The cap of 100 $ a month set in the console of
-- Anthropic stops the model for everyone once reached: when the estimate of
-- the month (ai_month_usage at the prices of core/ai/models.ts, the task
-- /api/cron/ai-budget) reaches 85 $, the conversation assistant is paused
-- for the free usage only, until the 1st of the next month: the assistant of
-- the public site, and the accounts without a property under a paid plan
-- (the limit of the day of core/ai/quotas.ts, `hasPaidProperty`). A seller
-- with a paid property, the team, the analyses of the documents and their
-- quick reads keep running.
--
-- 1. ai_free_pauses: one row per month (Europe/Paris) once the breaker
--    trips, written by the task (service role): the estimate then, the
--    email to the team (notified_at), the team lifting it for the month
--    (lifted_at, lifted_by: not tripped again that month). Read by the team.
-- 2. ai_free_paused(): whether the free assistant is paused now, for the
--    request path (any caller: a boolean, nothing of the row). Security
--    definer, so the request path reads it with the session of the person
--    or of the visitor, never with the service role.
-- 3. admin_ai_free_pause_lift(): « Rétablir pour ce mois », the team only,
--    written in audit_log (ai.free_pause_lifted).
-- 4. The task /api/cron/ai-budget runs every hour instead of once a day, so
--    that the breaker trips before the cap (idempotent: each alert and the
--    pause are kept once a month).
--
-- RLS: one new table with its policies; no existing policy changed; no enum
-- value added.

-- 1. ---------------------------------------------------------------------------
create table public.ai_free_pauses (
  id uuid primary key default gen_random_uuid(),
  month date not null unique check (extract(day from month) = 1),
  estimated_usd numeric(10, 2) not null check (estimated_usd >= 0),
  paused_at timestamptz not null default now(),
  notified_at timestamptz,
  lifted_at timestamptz,
  lifted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint ai_free_pauses_lifted_check check (lifted_by is null or lifted_at is not null)
);
comment on table public.ai_free_pauses is
  'The free assistant paused for a month (85 $ estimated, DECISIONS.md 2026-12-13): written by /api/cron/ai-budget, lifted by the team.';
create trigger ai_free_pauses_set_updated_at
  before update on public.ai_free_pauses
  for each row execute function public.set_updated_at();

alter table public.ai_free_pauses enable row level security;

create policy ai_free_pauses_select_admin on public.ai_free_pauses
  for select to authenticated
  using (public.is_admin());

revoke all on public.ai_free_pauses from anon, authenticated;
grant select on public.ai_free_pauses to authenticated;
grant select, insert, update on public.ai_free_pauses to service_role;

-- 2. ---------------------------------------------------------------------------
-- The month of now in Paris, paused and not lifted.
create function public.ai_free_paused() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ai_free_pauses f
     where f.month = date_trunc('month', (now() at time zone 'Europe/Paris'))::date
       and f.lifted_at is null);
$$;
revoke execute on function public.ai_free_paused() from public;
grant execute on function public.ai_free_paused() to anon, authenticated, service_role;

-- 3. ---------------------------------------------------------------------------
-- « Rétablir pour ce mois »: the pause of the month in progress lifted, not
-- tripped again before the next month. False when there was none to lift.
create function public.admin_ai_free_pause_lift() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
  v_month date;
  v_estimate numeric;
begin
  if not public.is_admin() then
    raise exception 'admin_ai_free_pause_lift: admin only' using errcode = '42501';
  end if;
  update public.ai_free_pauses f
     set lifted_at = now(), lifted_by = auth.uid()
   where f.month = date_trunc('month', (now() at time zone 'Europe/Paris'))::date
     and f.lifted_at is null
  returning f.id, f.month, f.estimated_usd into v_id, v_month, v_estimate;
  if not found then
    return false;
  end if;
  perform public.audit('ai.free_pause_lifted', 'ai_free_pauses', v_id,
                       jsonb_build_object('month', v_month, 'estimated_usd', v_estimate));
  return true;
end;
$$;
revoke execute on function public.admin_ai_free_pause_lift() from public, anon;
grant execute on function public.admin_ai_free_pause_lift() to authenticated;

-- 4. ---------------------------------------------------------------------------
-- Every hour at minute 47 (was 6:47 UTC once a day).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ai-budget';
    perform cron.schedule('ai-budget', '47 * * * *',
                          $job$select public.cron_call('/api/cron/ai-budget')$job$);
  end if;
end;
$$;
