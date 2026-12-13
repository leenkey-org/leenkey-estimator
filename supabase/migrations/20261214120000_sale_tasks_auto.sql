-- Tasks of the sale ticked from what Leenkey already holds (Cédric's
-- feedback of 2026-12-13, go of Younes; DECISIONS.md 2026-12-13), no more
-- « Fait » by hand:
-- - « Définir mon prix de mise en vente » (price_strategy, Accompagné and
--   Sérénité): the seller's task now (it was the adviser's), done once the
--   seller sent the listing with its price (listing.price_confirmed: a
--   listing with a price sent for review or further, listing_submit; the
--   price is a field the seller confirms by sending the listing, never a
--   draft being typed);
-- - « Notaire choisi » (notary_chosen): done while the property has its
--   notary (property_notaries), to do again when it is removed
--   (notary.chosen);
-- - « Dossier transmis au notaire » (notary_file_sent): done once a file
--   was sent to the notary (notary_transmissions.sent_at), even when the
--   link is cut or expired afterwards (notary.file_sent);
-- - « Avant-contrat signé » (precontract_signed): done once the seller
--   filed the avant-contrat (document type 'avant_contrat', its signature
--   confirmed in the form of the upload: lib/validations/sale-file.ts), or
--   the date of the avant-contrat recorded on the accepted offer (as
--   before: offer_record_precontract) (precontract.signed).
-- « Dossier notaire complet » (notary_file_complete) was ticked already
-- from the documents (documents.notary_ready, declared by the server of the
-- seller from the checklist: leenkey/sale-file/actions.ts): unchanged.
--
-- One function computes these tasks of a property from its data
-- (sale_sync_tasks), idempotent; the tables call it in triggers, the plan
-- of the sale too (the tasks of the new template). A task unticked by the
-- data (« Notaire choisi ») only when the data ticked it (done_by null):
-- never a task a person ticked. A seller ticks none of them by hand any more
-- (they have an event: sale_task_is_seller_manual); the team still marks
-- « Dossier transmis au notaire » and « Avant-contrat signé » from a case
-- (admin_case_task_set). « Notaire choisi », « Dossier transmis au
-- notaire » and the price never move the sale to their step (a notary is
-- known early): sale_refresh_progress leaves them out of the step reached.
--
-- Reference data changed here for every base (supabase/seed/02_sale_steps.sql
-- says the same for a new one). No table created. RLS: no policy changed;
-- admin_case_task_set accepts two tasks with an event. The current state
-- computed once for every property, without notification.

-- ---------------------------------------------------------------------------
-- 1. The tasks and their events
-- ---------------------------------------------------------------------------
update public.sale_step_tasks
   set owner = 'seller', required = true, auto_trigger = 'listing.price_confirmed'
 where code = 'price_strategy';
update public.sale_step_tasks set auto_trigger = 'notary.chosen' where code = 'notary_chosen';
update public.sale_step_tasks set auto_trigger = 'notary.file_sent' where code = 'notary_file_sent';
update public.sale_step_tasks set auto_trigger = 'precontract.signed' where code = 'precontract_signed';

-- The owner of a step: 'both' when Leenkey acts in it (as the seed says).
update public.sale_steps s
   set owner = case when exists (select 1 from public.sale_step_tasks t
                                  where t.step_id = s.id and t.owner in ('leenkey', 'both'))
                    then 'both' else 'seller' end
 where exists (select 1 from public.sale_step_tasks t where t.step_id = s.id);

-- ---------------------------------------------------------------------------
-- 2. A task of an event ticked or unticked from the data
-- ---------------------------------------------------------------------------
-- Ticked: the tasks of the event in the plan of the sale (as
-- sale_emit_event). Unticked: those the data ticked (done_by null), every
-- template, never one a person ticked.
create function public.sale_task_set(p_property_id uuid, p_event text, p_done boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_done then
    perform public.sale_emit_event(p_property_id, p_event);
    return;
  end if;
  update public.sale_task_status st
     set done_at = null
    from public.sale_step_tasks t
   where st.property_id = p_property_id and st.task_id = t.id
     and t.auto_trigger = p_event and st.done_at is not null and st.done_by is null;
end;
$$;

-- The tasks of a property the data ticks (DECISIONS.md 2026-12-13): the
-- price sent, the notary known, the file sent to the notary, the
-- avant-contrat signed. Idempotent.
create function public.sale_sync_tasks(p_property_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_property_id is null
     or not exists (select 1 from public.sale_progress where property_id = p_property_id) then
    return;
  end if;
  if exists (select 1 from public.listings l
              where l.property_id = p_property_id and l.price_cents is not null
                and (l.submitted_at is not null
                     or l.status in ('pending', 'published', 'paused', 'sold'))) then
    perform public.sale_task_set(p_property_id, 'listing.price_confirmed', true);
  end if;
  perform public.sale_task_set(
    p_property_id, 'notary.chosen',
    exists (select 1 from public.property_notaries n where n.property_id = p_property_id));
  if exists (select 1 from public.notary_transmissions nt
              where nt.property_id = p_property_id and nt.sent_at is not null) then
    perform public.sale_task_set(p_property_id, 'notary.file_sent', true);
  end if;
  if exists (select 1 from public.documents d
              where d.property_id = p_property_id and d.type = 'avant_contrat'
                and d.deleted_at is null)
     or exists (select 1 from public.offers o join public.listings l on l.id = o.listing_id
                 where l.property_id = p_property_id and o.precontract_signed_at is not null) then
    perform public.sale_task_set(p_property_id, 'precontract.signed', true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. The tables that hold the data
-- ---------------------------------------------------------------------------
create function public.sale_tasks_auto_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.sale_sync_tasks(old.property_id);
  else
    perform public.sale_sync_tasks(new.property_id);
  end if;
  return null;
end;
$$;

-- After listings_sale_events (triggers fire in the order of their names).
create trigger listings_sale_tasks_auto
  after insert or update of status, price_cents, submitted_at on public.listings
  for each row execute function public.sale_tasks_auto_row();
create trigger property_notaries_sale_tasks_auto
  after insert or delete on public.property_notaries
  for each row execute function public.sale_tasks_auto_row();
-- On its status only (sent: sent_at set with it; DECISIONS.md 2026-12-10).
create trigger notary_transmissions_sale_tasks_auto
  after insert or update of status on public.notary_transmissions
  for each row execute function public.sale_tasks_auto_row();
create trigger documents_sale_tasks_auto
  after insert or update of type, deleted_at on public.documents
  for each row execute function public.sale_tasks_auto_row();

-- Another plan: the tasks of its template from the data (after
-- sale_progress_plan_changed, which keeps the tasks done by their code).
create function public.sale_progress_tasks_auto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.plan is distinct from old.plan then
    perform public.sale_sync_tasks(new.property_id);
  end if;
  return null;
end;
$$;
create trigger sale_progress_tasks_auto
  after update of plan on public.sale_progress
  for each row execute function public.sale_progress_tasks_auto();

-- ---------------------------------------------------------------------------
-- 4. The step of the sale: as in 20261026100000_sale_engine.sql, a task the
-- data ticks early (a notary known, a file sent, the price) never brings the
-- sale to its step. The only change: the list left out of « reached ».
-- ---------------------------------------------------------------------------
create or replace function public.sale_refresh_progress(p_property_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sp public.sale_progress;
  first_open int;
  reached int;
  first_position int;
  last_position int;
  target public.sale_steps;
  previous public.sale_steps;
  prop public.properties;
begin
  select * into sp from public.sale_progress where property_id = p_property_id for update;
  if not found then
    return;
  end if;
  select min(position), max(position) into first_position, last_position
    from public.sale_steps where plan = sp.plan;
  if last_position is null then
    return;  -- no template for this plan (empty database)
  end if;
  select min(s.position) into first_open
    from public.sale_steps s
    join public.sale_step_tasks t on t.step_id = s.id and t.required
   where s.plan = sp.plan
     and not exists (select 1 from public.sale_task_status st
                      where st.property_id = p_property_id and st.task_id = t.id
                        and st.done_at is not null);
  select max(s.position) into reached
    from public.sale_task_status st
    join public.sale_step_tasks t on t.id = st.task_id and t.auto_trigger is not null
         and t.auto_trigger not in ('notary.chosen', 'notary.file_sent', 'listing.price_confirmed')
    join public.sale_steps s on s.id = t.step_id and s.plan = sp.plan
   where st.property_id = p_property_id and st.done_at is not null;
  if reached is not null and not exists (
       select 1 from public.sale_steps s
         join public.sale_step_tasks t on t.step_id = s.id and t.required
        where s.plan = sp.plan and s.position = reached
          and not exists (select 1 from public.sale_task_status st
                           where st.property_id = p_property_id and st.task_id = t.id
                             and st.done_at is not null)) then
    -- The next step, whatever the gap between positions.
    reached := coalesce((select min(position) from public.sale_steps
                          where plan = sp.plan and position > reached), reached);
  end if;
  select * into target from public.sale_steps
   where plan = sp.plan
     and position = greatest(coalesce(first_open, last_position), coalesce(reached, first_position));
  if target.id is null or target.code = sp.current_step_code then
    return;
  end if;
  select * into previous from public.sale_steps where plan = sp.plan and code = sp.current_step_code;
  update public.sale_progress set current_step_code = target.code where property_id = p_property_id;
  -- A step reached, never one left behind: the seller is told, except while
  -- the seed or a migration replays the past (leenkey.sale_quiet), and once
  -- sold: the seller marked it, the sale is over.
  if target.position > coalesce(previous.position, 0)
     and coalesce(current_setting('leenkey.sale_quiet', true), '') <> 'on'
     and not exists (select 1 from public.listings l
                      where l.property_id = p_property_id and l.status = 'sold') then
    select * into prop from public.properties where id = p_property_id;
    perform public.notification_add(
      prop.owner_id, 'step.advanced',
      jsonb_build_object(
        'entity_id', p_property_id,
        'property_id', p_property_id,
        'step_code', target.code,
        'step_title', target.title,
        'step_position', target.position,
        'steps_total', last_position,
        'title', (select l.title from public.listings l where l.property_id = p_property_id),
        'city', prop.city),
      -- The dashboard of this property (L1-24).
      '/vendeur?bien=' || p_property_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. The team marks from a case (20261104100000_admin_cases_reports.sql) a
-- task of Leenkey without event, and now also the two the data ticks that
-- Leenkey may do (« Dossier transmis au notaire » in Sérénité,
-- « Avant-contrat signé »): the only change. leenkey/admin/cases/queries.ts
-- lists the same (TEAM_MARKED_EVENTS of leenkey/properties/task-buttons.ts).
-- ---------------------------------------------------------------------------
create or replace function public.admin_case_task_set(p_case uuid, p_task uuid, p_done boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_case public.cases := public.admin_case_lock(p_case);
  v_code text;
  v_title text;
  v_done_at timestamptz;
begin
  if p_done is null then
    raise exception 'done or not' using errcode = '22023';
  end if;
  if v_case.property_id is null or not exists (
    select 1 from public.properties p where p.id = v_case.property_id and p.deleted_at is null) then
    raise exception 'the case has no property' using errcode = '22023';
  end if;
  select t.code, t.title into v_code, v_title
    from public.sale_step_tasks t
    join public.sale_steps s on s.id = t.step_id
    join public.sale_progress sp on sp.property_id = v_case.property_id and sp.plan = s.plan
   where t.id = p_task
     and (t.auto_trigger is null or t.auto_trigger in ('notary.file_sent', 'precontract.signed'))
     and coalesce(t.owner, s.owner) in ('leenkey', 'both');
  if v_code is null then
    raise exception 'not a task of Leenkey of this sale' using errcode = '22023';
  end if;
  select st.done_at into v_done_at
    from public.sale_task_status st
   where st.property_id = v_case.property_id and st.task_id = p_task
     for update;
  if (v_done_at is not null) = p_done then
    raise exception 'already in that state' using errcode = '22023';
  end if;
  if p_done then
    insert into public.sale_task_status (property_id, task_id, done_at, done_by)
    values (v_case.property_id, p_task, now(), auth.uid())
    on conflict (property_id, task_id) do update
      set done_at = excluded.done_at, done_by = excluded.done_by;
  else
    update public.sale_task_status set done_at = null, done_by = null
     where property_id = v_case.property_id and task_id = p_task;
  end if;
  perform public.audit('case.task', 'case', v_case.id,
                       jsonb_build_object('task', v_code, 'title', v_title, 'done', p_done));
  return p_done;
end;
$$;

revoke execute on function public.sale_task_set(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.sale_sync_tasks(uuid) from public, anon, authenticated;
revoke execute on function public.sale_tasks_auto_row() from public, anon, authenticated;
revoke execute on function public.sale_progress_tasks_auto() from public, anon, authenticated;
revoke execute on function public.sale_refresh_progress(uuid) from public, anon, authenticated;
revoke execute on function public.admin_case_task_set(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_case_task_set(uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. The sales already there: their tasks from their data, without
-- notification, then their step (the price task, now required, may hold
-- « Préparer ma vente » open: the step is computed again for all).
-- ---------------------------------------------------------------------------
do $$
begin
  perform set_config('leenkey.sale_quiet', 'on', true);
  perform public.sale_sync_tasks(sp.property_id) from public.sale_progress sp;
  perform public.sale_refresh_progress(sp.property_id) from public.sale_progress sp;
end;
$$;
