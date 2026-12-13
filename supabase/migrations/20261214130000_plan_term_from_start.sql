-- The 12 months of a paid plan run from the start of the adviser's
-- accompaniment (Younes, DECISIONS.md 2026-12-13; CGV article 4). The
-- automated tools of the plan start at the payment, as before
-- (property_current_plan reads the plan from activated_at); only its term
-- (subscriptions.ends_at) moves:
-- - an immediate start asked at the order (early_start_requested_at): the
--   accompaniment starts at the payment, ends_at = activated_at + 12 months
--   (as before);
-- - otherwise: it starts the day after the last day of the legal withdrawal
--   period (withdrawal_last_day: 14 days from the day after the order, in
--   Paris, to the next working day), at the time of day of the payment in
--   Paris: ends_at = that moment + 12 months. The date shown (« jusqu'au … »,
--   the notice 30 days before, the end of the plan) is read from ends_at.
-- An upgrade (Accompagné, then Sérénité) is an order of its own: its own
-- withdrawal period and its own immediate start choice, the 12 months
-- starting again from its start (CGV article 4).
-- New orders only: stripe_checkout_complete sets ends_at itself from now
-- on; the subscriptions already recorded keep their ends_at, and the trigger
-- subscriptions_set_term (activated_at + 12 months, when no ends_at is
-- given) is unchanged.
-- No policy changes; no enum value added.

-- When the adviser's accompaniment of an order starts (see above). Mirrored
-- by planTermStartDay in leenkey/billing/orders.ts.
create function public.plan_term_start(p_ordered_at timestamptz, p_immediate boolean)
returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when coalesce(p_immediate, false) then p_ordered_at
    else ((p_ordered_at at time zone 'Europe/Paris')
          + ((public.withdrawal_last_day(p_ordered_at) + 1)
             - (p_ordered_at at time zone 'Europe/Paris')::date) * interval '1 day')
         at time zone 'Europe/Paris'
  end;
$$;
revoke execute on function public.plan_term_start(timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.plan_term_start(timestamptz, boolean) to service_role;

-- As 20261126160000_withdrawal_choice.sql, with one change: the new
-- subscription is inserted with its ends_at, 12 months from the start of the
-- accompaniment (plan_term_start), instead of the default of the trigger.
create or replace function public.stripe_checkout_complete(
  p_event_id text,
  p_session_id text,
  p_payment_intent_id text,
  p_property_id uuid,
  p_owner_id uuid,
  p_plan public.plan_code,
  p_upgrade boolean,
  p_amount_paid_cents int,
  p_discount_cents int,
  p_early_start boolean,
  p_accepted_at timestamptz,
  p_cgu_version text,
  p_cgv_version text,
  p_promotion_code text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_upgrade boolean := coalesce(p_upgrade, false);
  v_amount int := greatest(coalesce(p_amount_paid_cents, 0), 0);
  v_discount int := greatest(coalesce(p_discount_cents, 0), 0);
  v_payment text := nullif(p_payment_intent_id, '');
  v_owner uuid;
  v_reference text;
  v_place text;
  v_plan public.plans;
  v_previous public.subscriptions;
  v_previous_price int := 0;
  v_expected int;
  v_refunded boolean;
  v_hold boolean := false;
  v_check text[] := '{}';
  v_subscription uuid;
  v_case uuid;
  v_subject text;
  v_admin uuid;
begin
  insert into public.stripe_events (id, type, payment_intent_id)
  values (p_event_id, 'checkout.session.completed', v_payment)
  on conflict (id) do nothing;
  if not found then
    return jsonb_build_object('status', 'duplicate');
  end if;
  -- One subscription per session, whatever the event that brings it.
  if exists (select 1 from public.subscriptions s where s.stripe_checkout_session_id = p_session_id) then
    return jsonb_build_object('status', 'duplicate');
  end if;

  select p.owner_id, p.city into v_owner, v_place
    from public.properties p
   where p.id = p_property_id
     for update;
  if v_owner is null or v_owner <> p_owner_id then
    raise exception 'stripe_checkout_complete: the property is not this owner''s' using errcode = '22023';
  end if;
  select l.reference into v_reference from public.listings l where l.property_id = p_property_id;
  select * into v_plan from public.plans pl where pl.code = p_plan;
  if v_plan.code is null or v_plan.price_cents <= 0 then
    raise exception 'stripe_checkout_complete: not a paid plan' using errcode = '22023';
  end if;

  select * into v_previous from public.subscriptions s
   where s.property_id = p_property_id and s.replaced_by is null and s.refunded_at is null
     and s.withdrawal_requested_at is null
     and s.ends_at > now()
   order by s.activated_at desc
   limit 1;
  if v_previous.id is not null then
    select pl.price_cents into v_previous_price from public.plans pl where pl.code = v_previous.plan;
  end if;

  -- The order checked again against the plan in force now.
  if v_upgrade and (v_previous.id is null or coalesce(v_previous_price, 0) <= 0
                    or v_previous_price >= v_plan.price_cents) then
    v_hold := true;
    v_check := v_check || 'passage payé sans la formule inférieure en vigueur'::text;
  elsif not v_upgrade and v_previous.id is not null then
    if coalesce(v_previous_price, 0) >= v_plan.price_cents then
      v_hold := true;
      v_check := v_check || 'une formule égale ou supérieure était déjà active'::text;
    else
      v_check := v_check || 'une formule payante était déjà active : la différence est à rembourser'::text;
    end if;
  end if;
  -- An upgrade is the difference with the plan in force; else the price of the plan.
  v_expected := case when v_upgrade and v_previous.id is not null and coalesce(v_previous_price, 0) > 0
                     then v_plan.price_cents - v_previous_price
                     else v_plan.price_cents end;
  if v_amount + v_discount <> v_expected then
    if v_amount + v_discount < v_expected then
      v_hold := true;
    end if;
    v_check := v_check || format('%s € reçus au lieu de %s €', public.euros(v_amount + v_discount),
                                 public.euros(v_expected));
  end if;
  if v_hold then
    v_check := v_check || 'paiement gardé, formule non activée'::text;
  end if;
  v_refunded := v_payment is not null and exists (
    select 1 from public.stripe_events e
     where e.type = 'charge.refunded' and e.payment_intent_id = v_payment and e.fully_refunded);
  if v_refunded then
    v_check := v_check || 'remboursé avant d''être enregistré'::text;
  end if;

  insert into public.subscriptions (
    property_id, owner_id, plan, amount_paid_cents, discount_cents,
    stripe_checkout_session_id, stripe_payment_intent_id, stripe_promotion_code,
    plan_snapshot, early_start_requested_at, refunded_at, activated_at, ends_at
  ) values (
    p_property_id, p_owner_id, p_plan, v_amount, v_discount,
    p_session_id, v_payment, nullif(btrim(coalesce(p_promotion_code, '')), ''),
    -- The plan sheet as it stood when it was paid (SPEC 4, L1-40).
    jsonb_build_object(
      'code', v_plan.code, 'name', v_plan.name, 'price_cents', v_plan.price_cents,
      'description', v_plan.description, 'features', to_jsonb(v_plan.features),
      'upgrade', v_upgrade, 'cgu_version', p_cgu_version, 'cgv_version', p_cgv_version),
    case when p_early_start then coalesce(p_accepted_at, now()) end,
    case when v_refunded then now() end,
    -- The 12 months run from the start of the accompaniment (2026-12-13).
    now(), public.plan_term_start(now(), coalesce(p_early_start, false)) + interval '12 months'
  ) returning id into v_subscription;
  if v_hold and not v_refunded then
    -- Recorded, never in force (property_current_plan reads ends_at > now()).
    update public.subscriptions set ends_at = activated_at where id = v_subscription;
  end if;
  if v_previous.id is not null and not v_refunded and not v_hold then
    update public.subscriptions set replaced_by = v_subscription where id = v_previous.id;
  end if;

  insert into public.legal_acceptances (profile_id, document, version, context, subscription_id, accepted_at)
  values (p_owner_id, 'cgu', p_cgu_version, 'checkout', v_subscription, coalesce(p_accepted_at, now())),
         (p_owner_id, 'cgv', p_cgv_version, 'checkout', v_subscription, coalesce(p_accepted_at, now()));

  -- The case of the team: an upgrade goes to the open case of the property.
  if v_upgrade then
    select c.id into v_case from public.cases c
     where c.property_id = p_property_id and c.source = 'plan_purchase' and c.status <> 'closed'
     order by c.created_at desc
     limit 1;
  end if;
  if v_case is not null then
    -- Its subject follows the passage (2026-11-26): never a held or a refunded one.
    update public.cases c
       set plan = public.property_current_plan(p_property_id),
           subject = case
             when not v_hold and not v_refunded and public.plan_case_subject_follows(c.subject)
               then public.plan_case_subject(false, v_plan.name, coalesce(v_reference, v_place))
             else c.subject end
     where c.id = v_case;
    insert into public.case_notes (case_id, author_id, body)
    values (v_case, null, format('Passage à %s payé (%s €).', v_plan.name, public.euros(v_amount)));
  else
    -- Its subject is read by the seller too (cases_select_own_or_admin): the flags go to a note.
    v_subject := case when v_hold or v_refunded then 'Paiement de la formule ' || v_plan.name || ' à vérifier'
                      when v_upgrade then 'Passage à ' || v_plan.name
                      else 'Formule ' || v_plan.name || ' souscrite' end
                 || ' · ' || coalesce(v_reference, v_place);
    insert into public.cases (property_id, profile_id, source, plan, subject)
    values (p_property_id, p_owner_id, 'plan_purchase', public.property_current_plan(p_property_id),
            left(v_subject, 200))
    returning id into v_case;
  end if;
  if cardinality(v_check) > 0 then
    insert into public.case_notes (case_id, author_id, body)
    values (v_case, null, left('À vérifier : ' || array_to_string(v_check, ' ; ') || '.', 4000));
  end if;

  if not v_refunded and not v_hold then
    perform public.notification_add(
      p_owner_id, 'plan.activated',
      jsonb_build_object('plan', p_plan, 'plan_name', v_plan.name,
                         'reference', coalesce(v_reference, v_place),
                         'early_start', coalesce(p_early_start, false)),
      '/vendeur/formule?bien=' || p_property_id);
  end if;
  for v_admin in
    select p.id from public.profiles p where 'admin' = any(p.roles) and p.deleted_at is null
  loop
    perform public.notification_add(
      v_admin, 'case.created',
      jsonb_build_object('plan', p_plan, 'plan_name', v_plan.name,
                         'reference', coalesce(v_reference, v_place),
                         'upgrade', v_upgrade, 'case_id', v_case,
                         'check', cardinality(v_check) > 0, 'held', v_hold),
      '/admin/dossiers');
  end loop;

  return jsonb_build_object(
    'status', case when v_refunded then 'refunded' when v_hold then 'held' else 'processed' end,
    'subscription_id', v_subscription, 'case_id', v_case,
    'plan_name', v_plan.name, 'reference', coalesce(v_reference, v_place),
    'replaced_plan', v_previous.plan, 'check', to_jsonb(v_check));
end;
$$;
