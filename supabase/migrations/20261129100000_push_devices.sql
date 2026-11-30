-- APP-01 (DECISIONS.md 2026-11-29, « Application mobile : forme et
-- notifications ») : the push notifications of the mobile application.
--
-- 1. push_devices: the devices of an account that receive its notifications
--    on the lock screen, one row per token given by the phone (Firebase Cloud
--    Messaging, iOS and Android). Read and deleted by their owner alone; never
--    written by a client: push_device_register and push_device_unregister
--    (security definer, auth.uid()) write them. A token given again by another
--    account (one phone, two accounts in turn) moves to it. 10 devices per
--    account at most: the least recently seen go. The route of the server
--    (service role) disables a token Firebase refuses (disabled_at).
-- 2. notifications.pushed_at: the push of a notification is handled (sent, or
--    nothing to send), claimed once by /api/cron/send-push: idempotent.
-- 3. A trigger after insert on notifications calls that route through pg_net,
--    its address and CRON_SECRET read from the Vault (« site_url »,
--    « cron_secret »), as public.cron_call does (20261024100000_notifications):
--    only for an unread, recent notification whose recipient has a device.
--    Never makes the insert fail.
-- 4. account_export gives the devices (platform and dates, never the token).
-- 5. An account closed (profiles.deleted_at): its devices are deleted. The
--    other sessions closed (password changed or reset): the devices of the
--    other phones are deleted (push_devices_forget_others).
--
-- platform is a text with a check ('ios', 'android'), not an enum (CLAUDE.md
-- section 6: no new enum).

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique
    check (char_length(token) between 16 and 4096 and token ~ '^[A-Za-z0-9_:.-]+$'),
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  last_seen_at timestamptz not null default now(),
  disabled_at timestamptz
);
comment on table public.push_devices is
  'Devices of an account that receive its push notifications (APP-01): one row per FCM token';
comment on column public.push_devices.last_seen_at is
  'Last time the application gave this token (each sign-in, each opening of the signed-in space)';
comment on column public.push_devices.disabled_at is
  'Firebase refused the token (application removed, token expired): nothing is sent to it';

create index push_devices_profile_idx on public.push_devices (profile_id) where disabled_at is null;
create trigger push_devices_set_updated_at before update on public.push_devices
  for each row execute function public.set_updated_at();

alter table public.push_devices enable row level security;

create policy push_devices_select_own on public.push_devices
  for select to authenticated
  using (profile_id = auth.uid());

create policy push_devices_delete_own on public.push_devices
  for delete to authenticated
  using (profile_id = auth.uid());

revoke all on public.push_devices from anon, authenticated;
grant select, delete on public.push_devices to authenticated;

-- ---------------------------------------------------------------------------
-- Writing: register and unregister, with the session of the account
-- ---------------------------------------------------------------------------
create function public.push_device_register(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'push_device_register: not signed in' using errcode = '42501';
  end if;
  if p_token is null or char_length(p_token) not between 16 and 4096
     or p_token !~ '^[A-Za-z0-9_:.-]+$' then
    raise exception 'push_device_register: invalid token' using errcode = '22023';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    raise exception 'push_device_register: invalid platform' using errcode = '22023';
  end if;
  -- Two registrations of the same account wait for each other (the limit below).
  perform pg_advisory_xact_lock(hashtextextended('push_devices:' || v_uid::text, 0));
  insert into public.push_devices (profile_id, token, platform, last_seen_at)
  values (v_uid, p_token, p_platform, now())
  on conflict (token) do update
    set profile_id = excluded.profile_id,
        platform = excluded.platform,
        last_seen_at = now(),
        disabled_at = null;
  delete from public.push_devices d
   where d.id in (select x.id from public.push_devices x
                   where x.profile_id = v_uid
                   order by x.last_seen_at desc, x.created_at desc, x.id
                  offset 10);
end;
$$;

-- True when the token was the account's (sign-out on this phone).
create function public.push_device_unregister(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'push_device_unregister: not signed in' using errcode = '42501';
  end if;
  delete from public.push_devices where token = p_token and profile_id = v_uid;
  return found;
end;
$$;

-- The other phones of the account signed out (password changed or reset:
-- signOut({ scope: "others" })): their devices go, so that a lost phone no
-- longer shows the titles of the notifications. The device of the phone
-- that makes the change (its token, from the cookie of the application)
-- stays; none given: every device of the account goes. The number deleted.
create function public.push_devices_forget_others(p_keep_token text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'push_devices_forget_others: not signed in' using errcode = '42501';
  end if;
  delete from public.push_devices
   where profile_id = v_uid and (p_keep_token is null or token <> p_keep_token);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- notifications.pushed_at, and the call of the route at each new notification
-- ---------------------------------------------------------------------------
alter table public.notifications add column if not exists pushed_at timestamptz;
comment on column public.notifications.pushed_at is
  'The push of this notification is handled (sent or nothing to send): claimed once by /api/cron/send-push';

-- The route of the site that sends the push of one notification, called by
-- pg_net with « Authorization: Bearer <CRON_SECRET> », as cron_call does.
-- Until the Vault has both secrets (local, CI, a new project), nothing.
create function public.push_call(p_notification uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  base text;
  secret text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'site_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
  if base is null or secret is null or p_notification is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(base, '/') || '/api/cron/send-push',
    body := jsonb_build_object('notification_id', p_notification),
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret,
                                  'Content-Type', 'application/json'),
    timeout_milliseconds := 15000);
end;
$$;

-- An unread notification of the last hour (not one imported, nor one written
-- read), to an account with an active device. Any error is only a warning:
-- the notification stays, in the bell and by email.
create function public.notifications_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.read_at is not null or new.pushed_at is not null
     or new.created_at < now() - interval '1 hour' then
    return new;
  end if;
  if not exists (select 1 from public.push_devices d
                  where d.profile_id = new.profile_id and d.disabled_at is null) then
    return new;
  end if;
  begin
    perform public.push_call(new.id);
  exception when others then
    raise warning 'notifications_push: % (%)', sqlerrm, sqlstate;
  end;
  return new;
end;
$$;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.notifications_push();

-- ---------------------------------------------------------------------------
-- An account closed: its devices go (account_anonymize keeps the profile row,
-- the cascade does not run).
-- ---------------------------------------------------------------------------
create function public.profiles_push_devices_clear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_devices where profile_id = new.id;
  return new;
end;
$$;
create trigger profiles_push_devices_clear
  after update of deleted_at on public.profiles
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.profiles_push_devices_clear();

-- ---------------------------------------------------------------------------
-- Account: export (account_export of 20261126120000_favorite_lists.sql, with
-- the devices of the account, without their token: the only change)
-- ---------------------------------------------------------------------------
create or replace function public.account_export() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with me as (select auth.uid() as id),
  my_properties as (select p.* from public.properties p, me where p.owner_id = me.id),
  my_conversations as (
    select c.* from public.conversations c, me where me.id in (c.buyer_id, c.seller_id)),
  my_offers as (select o.* from public.offers o, me where o.buyer_id = me.id),
  received as (select o.* from public.offer_for_seller o, me where o.seller_id = me.id),
  my_ai as (select a.* from public.ai_conversations a, me where a.profile_id = me.id)
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p, me where p.id = me.id),
    'buyer_profile', (select to_jsonb(b) from public.buyer_profiles b, me where b.profile_id = me.id),
    'legal_acceptances', (select coalesce(jsonb_agg(to_jsonb(a) order by a.accepted_at), '[]')
                            from public.legal_acceptances a, me where a.profile_id = me.id),
    'properties', (select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at), '[]') from my_properties p),
    'listings', (select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at), '[]')
                   from public.listings l where l.property_id in (select id from my_properties)),
    'photos', (select coalesce(jsonb_agg(to_jsonb(ph) order by ph.property_id, ph.position), '[]')
                 from public.photos ph where ph.property_id in (select id from my_properties)),
    'subscriptions', (select coalesce(jsonb_agg(to_jsonb(s) order by s.activated_at), '[]')
                        from public.subscriptions s, me where s.owner_id = me.id),
    'conversations', (select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at), '[]') from my_conversations c),
    'messages', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at), '[]')
                   from public.messages m where m.conversation_id in (select id from my_conversations)),
    'offers_sent', (select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at), '[]') from my_offers o),
    'offers_received', (select coalesce(jsonb_agg(to_jsonb(o) order by o.submitted_at), '[]') from received o),
    'offer_events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at), '[]')
                       from public.offer_events e
                      where e.offer_id in (select id from my_offers union select id from received)),
    -- The columns the person reads (not the note nor the author of the check).
    'financing_documents', (select coalesce(jsonb_agg(jsonb_build_object(
                                'id', f.id, 'type', f.type, 'document_date', f.document_date,
                                'mime_type', f.mime_type, 'size_bytes', f.size_bytes,
                                'created_at', f.created_at, 'checked_at', f.checked_at,
                                'deleted_at', f.deleted_at) order by f.created_at), '[]')
                              from public.financing_documents f, me where f.buyer_id = me.id),
    -- The identity documents: what the person reads of them (never a file,
    -- never the note of the team nor who decided).
    'identity_documents', (select coalesce(jsonb_agg(jsonb_build_object(
                               'id', i.id, 'type', i.type, 'mime_type', i.mime_type,
                               'size_bytes', i.size_bytes, 'created_at', i.created_at,
                               'checked_at', i.checked_at, 'refused_at', i.refused_at,
                               'refusal_reason', i.refusal_reason, 'withdrawn_at', i.withdrawn_at,
                               'file_deleted_at', i.file_deleted_at) order by i.created_at), '[]')
                             from public.identity_documents i, me where i.buyer_id = me.id),
    'favorites', (select coalesce(jsonb_agg(to_jsonb(f) order by f.created_at), '[]')
                    from public.favorites f, me where f.buyer_id = me.id),
    'favorite_lists', (select coalesce(jsonb_agg(to_jsonb(fl) order by fl.created_at), '[]')
                         from public.favorite_lists fl, me where fl.owner_id = me.id),
    -- APP-01: the phones that receive its push notifications, without their
    -- token (an address to send to, of no use to the person: as the claim
    -- token of a valuation below, it stays out of the file).
    'push_devices', (select coalesce(jsonb_agg(jsonb_build_object(
                         'platform', pd.platform, 'created_at', pd.created_at,
                         'last_seen_at', pd.last_seen_at, 'disabled_at', pd.disabled_at)
                       order by pd.created_at), '[]')
                       from public.push_devices pd, me where pd.profile_id = me.id),
    'assistant_conversations', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at), '[]') from my_ai a),
    'assistant_messages', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at), '[]')
                             from public.ai_messages m where m.conversation_id in (select id from my_ai)),
    -- Without the claim token of an anonymous valuation.
    'valuations', (select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at), '[]')
                     from (select v.id, v.created_at, v.input, v.result, v.low_cents, v.value_cents,
                                  v.high_cents, v.email
                             from public.estimations v, me where v.profile_id = me.id) e),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]')
                        from public.notifications n, me where n.profile_id = me.id),
    -- Lot 3: visits, the sale file (the columns the person reads), alerts.
    -- L3-03: the note of the seller of a visit, for the seller only (not
    -- for an admin who was the buyer of the visit).
    'visits', (select coalesce(jsonb_agg(jsonb_build_object(
                   'id', v.id, 'slot_id', v.slot_id, 'property_id', v.property_id,
                   'buyer_id', v.buyer_id, 'status', v.status,
                   'buyer_interest', v.buyer_interest, 'buyer_feedback', v.buyer_feedback,
                   'seller_feedback', case when public.owns_property(v.property_id)
                                           then public.visit_seller_note(v.id) end,
                   'cancelled_at', v.cancelled_at, 'cancelled_by', v.cancelled_by,
                   'reminder_sent_at', v.reminder_sent_at,
                   'feedback_requested_at', v.feedback_requested_at,
                   'created_at', v.created_at, 'updated_at', v.updated_at) order by v.created_at), '[]')
                 from public.visits v, me
                where v.buyer_id = me.id or v.property_id in (select id from my_properties)),
    'visit_slots', (select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_at), '[]')
                      from public.visit_slots s where s.property_id in (select id from my_properties)),
    'visit_invitations', (select coalesce(jsonb_agg(jsonb_build_object(
                              'property_id', i.property_id, 'buyer_id', i.buyer_id,
                              'expires_at', i.expires_at, 'created_at', i.created_at) order by i.created_at), '[]')
                            from public.visit_invitations i, me
                           where i.buyer_id = me.id or i.property_id in (select id from my_properties)),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object(
                      'id', d.id, 'property_id', d.property_id, 'type', d.type, 'title', d.title,
                      'mime_type', d.mime_type, 'size_bytes', d.size_bytes, 'created_at', d.created_at,
                      'deleted_at', d.deleted_at, 'covers', d.covers) order by d.created_at), '[]')
                    from public.documents d where d.property_id in (select id from my_properties)),
    'documents_shared_with_me', (select coalesce(jsonb_agg(to_jsonb(s) order by s.shared_at), '[]')
                                   from public.document_shares s, me where s.buyer_id = me.id),
    'document_access_requests', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
                                   from public.document_access_requests r, me where r.buyer_id = me.id),
    'alerts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at), '[]')
                 from public.alerts a, me where a.buyer_id = me.id),
    'requests_to_the_team', (select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at), '[]')
                               from public.cases c, me where c.profile_id = me.id),
    -- The interventions asked of the adviser, the columns the seller reads
    -- (not the note of the team).
    'advisor_interventions', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'id', a.id, 'property_id', a.property_id, 'reason', a.reason,
                                  'message', a.message, 'status', a.status,
                                  'requested_at', a.requested_at, 'done_at', a.done_at)
                                order by a.requested_at), '[]')
                                from public.advisor_interventions a
                               where a.property_id in (select id from my_properties)))
  from me where me.id is not null;
$$;


-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function public.push_device_register(text, text) from public, anon;
revoke execute on function public.push_device_unregister(text) from public, anon;
grant execute on function public.push_device_register(text, text) to authenticated;
grant execute on function public.push_device_unregister(text) to authenticated;
revoke execute on function public.push_devices_forget_others(text) from public, anon;
grant execute on function public.push_devices_forget_others(text) to authenticated;
revoke execute on function public.push_call(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.notifications_push() from public, anon, authenticated;
revoke execute on function public.profiles_push_devices_clear() from public, anon, authenticated;
