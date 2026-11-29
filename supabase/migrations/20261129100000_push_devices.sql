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
-- 4. An account closed (profiles.deleted_at): its devices are deleted.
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
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function public.push_device_register(text, text) from public, anon;
revoke execute on function public.push_device_unregister(text) from public, anon;
grant execute on function public.push_device_register(text, text) to authenticated;
grant execute on function public.push_device_unregister(text) to authenticated;
revoke execute on function public.push_call(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.notifications_push() from public, anon, authenticated;
revoke execute on function public.profiles_push_devices_clear() from public, anon, authenticated;
