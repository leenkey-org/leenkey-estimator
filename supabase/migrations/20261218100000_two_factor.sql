-- Two-factor authentication (decision of Younes, DECISIONS.md 2026-12-18):
-- a code of an authenticator app (TOTP, Supabase Auth MFA), optional for a
-- seller or a buyer, mandatory for the team. The site asks for the code
-- (core/auth/session.ts, middleware.ts); this migration makes the database
-- refuse a session opened with the password alone (aal1) once the account
-- has a verified factor, whatever the client: a token taken with the
-- password and the public key of the API reads and writes nothing.
--
-- !! An existing function used by the policies changes: is_admin() (see 2). !!
--
-- 1. mfa_satisfied(): true without a signed-in user (visitor, service role,
--    scheduled tasks), with a session at aal2, or when the account has no
--    verified factor. mfa_enrolled(uuid), its helper, is not callable by a
--    client.
-- 2. is_admin() additionally requires mfa_satisfied(): an admin who has a
--    verified factor is an admin for the database at aal2 only. The rest of
--    the function is the one of 20261008120000_profiles.sql. An admin
--    without a factor stays an admin here: the site sends them to the
--    mandatory enrollment before the back office (core/auth/session.ts).
-- 3. mfa_pre_request(): run by PostgREST before every request of the API
--    (role setting pgrst.db_pre_request of the role authenticator, read by
--    PostgREST when it starts and on « reload config »). Raises 42501 for a
--    request of the role authenticated when mfa_satisfied() is false. One
--    request passes: /rpc/push_device_unregister, so that a phone signed
--    out of at the verification step stops receiving the notifications of
--    the account (the function only removes the device of the caller).
--    Realtime does not go through PostgREST: not covered (DECISIONS.md).
-- 4. storage.objects: one restrictive policy more for authenticated, with
--    mfa_satisfied(): the Storage API does not go through PostgREST either.
-- 5. The back office: admin_mfa_enrolled(profile) for the sheet of an
--    account, admin_mfa_removed(profile, factors) writes audit_log once the
--    site has removed the factors of an account (leenkey/admin/actions.ts,
--    service role); never one's own account.
-- 6. rate_limit_hit learns the bucket « mfa »: 10 wrong codes per quarter of
--    an hour per account.
--
-- RLS: is_admin() changed as said above; one restrictive policy added on
-- storage.objects; no other policy changed; no table created; no enum value
-- added.

-- 1. ---------------------------------------------------------------------------
-- plpgsql, and the table looked up first: auth.mfa_factors is created by
-- Supabase Auth, the bare supabase/postgres image of the permission tests of
-- the CI does not have it (nobody is enrolled there). The owner of the
-- function (postgres) reads the table whatever its RLS.
create function public.mfa_enrolled(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_user is null or to_regclass('auth.mfa_factors') is null then
    return false;
  end if;
  return exists (
    select 1 from auth.mfa_factors f
     where f.user_id = p_user and f.status = 'verified'
  );
end;
$$;

-- The claims are read as PostgREST, Storage and Realtime set them
-- (request.jwt.claims): « aal » is written by Supabase Auth in the token.
create function public.mfa_satisfied() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return true;
  end if;
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2' then
    return true;
  end if;
  return not public.mfa_enrolled(v_uid);
end;
$$;
comment on function public.mfa_satisfied() is
  'Two-factor authentication (DECISIONS.md 2026-12-18): false for a session at aal1 of an account that has a verified factor.';

-- 2. ---------------------------------------------------------------------------
-- is_admin() of 20261008120000_profiles.sql, and mfa_satisfied().
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and 'admin' = any(roles) and deleted_at is null
  ) and public.mfa_satisfied();
$$;

-- 3. ---------------------------------------------------------------------------
create function public.mfa_pre_request() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated'
     and not public.mfa_satisfied()
     and coalesce(current_setting('request.path', true), '') <> '/rpc/push_device_unregister' then
    raise exception 'two-factor verification required'
      using errcode = '42501',
            hint = 'This account has two-factor authentication: verify a code to raise the session to aal2.';
  end if;
end;
$$;
comment on function public.mfa_pre_request() is
  'PostgREST db-pre-request (DECISIONS.md 2026-12-18): refuses the API to a session at aal1 of an account with two-factor authentication.';

alter role authenticator set pgrst.db_pre_request = 'public.mfa_pre_request';
notify pgrst, 'reload config';

-- 4. ---------------------------------------------------------------------------
create policy mfa_satisfied_all on storage.objects
  as restrictive for all to authenticated
  using (public.mfa_satisfied())
  with check (public.mfa_satisfied());

-- 5. ---------------------------------------------------------------------------
create function public.admin_mfa_enrolled(p_profile_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return public.mfa_enrolled(p_profile_id);
end;
$$;

-- Called by the site once the factors are removed (the removal itself is an
-- administration call of Supabase Auth, with the service role). Refuses
-- one's own account: an admin does not lift their own protection this way.
create function public.admin_mfa_removed(p_profile_id uuid, p_factors int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_profile_id is null or p_profile_id = auth.uid() then
    raise exception 'admin_mfa_removed: not on one''s own account' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_profile_id) then
    raise exception 'account not found' using errcode = '42501';
  end if;
  perform public.audit('user.two_factor_removed', 'profile', p_profile_id,
                       jsonb_build_object('factors', coalesce(p_factors, 0)));
end;
$$;

-- 6. ---------------------------------------------------------------------------
-- rate_limit_hit (20261212110000_notary_transmissions.sql), the same with one
-- more bucket: « mfa », 10 wrong codes per quarter of an hour per account
-- (the code asked at sign-in, to switch the protection on or off). Grants
-- unchanged.
alter table public.rate_limits drop constraint rate_limits_bucket_check;
alter table public.rate_limits add constraint rate_limits_bucket_check
  check (bucket in ('signup', 'signin', 'reset', 'contact', 'report', 'estimate', 'document',
                    'notary', 'mfa'));

create or replace function public.rate_limit_hit(
  p_server text,
  p_bucket text,
  p_key text,
  p_count boolean default true
)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_limit int;
  v_seconds int;
  v_start timestamptz;
  v_hits int;
begin
  perform public.rate_limit_server(p_server);
  case p_bucket
    when 'signup' then v_limit := 5; v_seconds := 3600;
    when 'signin' then v_limit := 20; v_seconds := 900;
    when 'reset' then v_limit := 5; v_seconds := 3600;
    when 'contact' then v_limit := 5; v_seconds := 3600;
    when 'report' then v_limit := 5; v_seconds := 3600;
    when 'estimate' then v_limit := 20; v_seconds := 3600;
    when 'document' then v_limit := 30; v_seconds := 900;
    when 'notary' then v_limit := 60; v_seconds := 900;
    when 'mfa' then v_limit := 10; v_seconds := 900;
    else raise exception 'rate_limit_hit: unknown bucket' using errcode = '22023';
  end case;
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'rate_limit_hit: invalid key' using errcode = '22023';
  end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / v_seconds) * v_seconds);
  if not coalesce(p_count, true) then
    select coalesce(max(r.hits), 0) into v_hits
      from public.rate_limits r
     where r.bucket = p_bucket and r.key = p_key and r.window_start = v_start;
    return v_hits < v_limit;
  end if;
  insert into public.rate_limits (bucket, key, window_start, hits)
  values (p_bucket, p_key, v_start, 1)
  on conflict (bucket, key, window_start)
    do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  return v_hits <= v_limit;
end;
$$;

-- Grants ------------------------------------------------------------------------
revoke execute on function public.mfa_enrolled(uuid) from public, anon, authenticated;
-- Evaluated by the storage policy under the role authenticated; a visitor
-- has no use of it (the functions that call it run as their owner).
revoke execute on function public.mfa_satisfied() from public, anon;
grant execute on function public.mfa_satisfied() to authenticated, service_role;
-- Run by PostgREST under the role of each request, a visitor's included.
revoke execute on function public.mfa_pre_request() from public;
grant execute on function public.mfa_pre_request() to anon, authenticated, service_role;
revoke execute on function public.admin_mfa_enrolled(uuid) from public, anon;
grant execute on function public.admin_mfa_enrolled(uuid) to authenticated;
revoke execute on function public.admin_mfa_removed(uuid, int) from public, anon;
grant execute on function public.admin_mfa_removed(uuid, int) to authenticated;
