-- Security audit of 2026-12-27, S-17 and S-19 (docs/SECURITE.md): the team
-- is an admin for the database with a verified code only, and the removal of
-- the two-factor authentication of an account by the team is written before
-- it is done.
--
-- Until now (20261218100000_two_factor.sql) is_admin() stayed true for an
-- admin without a verified factor: the obligation to set the authenticator
-- app up lived in the site only. With the password alone of such an account
-- (a new admin, an admin who switched theirs off, or whose factor another
-- admin removed), the API read and wrote as an admin.
--
-- !! An existing function used by the policies changes: is_admin() (see 2). !!
-- !! An existing function is replaced: admin_mfa_removed(uuid, int) (see 3), !!
-- !! same signature and grants.                                              !!
--
-- 1. staff_mfa_settings: one row, « required » (true by default). Open to no
--    client and not to the service role either (RLS without a policy, every
--    grant revoked): only the owner of the database changes it, by hand.
--    It is set to false on the local stack and on the database of the CI
--    only (scripts/db-seed.sh local, scripts/db-rls-test.sh), where the
--    admin of the seed has no authenticator app; never on the preprod nor in
--    production. staff_mfa_required(), its reader, is not callable by a
--    client. Not a session setting: no function can be led to change it.
-- 2. is_admin(): the profile is an admin, mfa_satisfied() as before, and the
--    session is at aal2 (the claim « aal » of the token, read as
--    mfa_satisfied() reads it) unless staff_mfa_required() is false. An
--    admin without a factor, or with one at aal1, is an ordinary account for
--    every policy and every function of the team: they still sign in, read
--    their own profile, enroll and verify a first code (Supabase Auth and
--    their own rows only), after which their session is at aal2 and they are
--    an admin again.
-- 3. The removal by the team (leenkey/admin/actions.ts, removeTwoFactor):
--    admin_mfa_removal_begin(profile) is called BEFORE the factors are
--    removed: it refuses one's own account, an account of the team (LKM01:
--    the factor of a member of the team is removed from the Supabase
--    dashboard), an account without a verified factor (LKM02), and writes
--    « user.two_factor_removal_started » in audit_log with the number of
--    verified factors, counted by the base. The site removes nothing when it
--    fails. admin_mfa_removed(profile, factors) then confirms: it asks for a
--    request of the same admin for this account in the last 15 minutes, not
--    confirmed yet, and for an account that has no verified factor any more
--    (the removal did happen); the number written is the one of the request,
--    never the one the caller gives. It closes the sessions of the account
--    (auth.sessions) when the base lets it, and says so in audit_log.
--
-- RLS: is_admin() changed as said above (every policy of the team follows);
-- one table created, RLS enabled, no policy, no grant; no other policy
-- changed; no enum value added.

-- 1. ---------------------------------------------------------------------------
create table public.staff_mfa_settings (
  id boolean primary key default true check (id),
  required boolean not null default true,
  updated_at timestamptz not null default now()
);
comment on table public.staff_mfa_settings is
  'S-17 (docs/SECURITE.md, 2026-12-27): whether is_admin() asks for a session at aal2. Always true on the preprod and in production; false on the local stack and the CI only.';
insert into public.staff_mfa_settings (id, required) values (true, true);

alter table public.staff_mfa_settings enable row level security;
-- No policy: read by staff_mfa_required only, changed by the owner of the base.
revoke all on table public.staff_mfa_settings from public, anon, authenticated, service_role;

-- Required unless the row says otherwise (a missing row asks for it).
create function public.staff_mfa_required() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.required from public.staff_mfa_settings s where s.id), true);
$$;
revoke execute on function public.staff_mfa_required() from public, anon, authenticated;

-- 2. ---------------------------------------------------------------------------
-- is_admin() of 20261218100000_two_factor.sql, and a session at aal2.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and 'admin' = any(roles) and deleted_at is null
  ) and public.mfa_satisfied()
    and (coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2'
         or not public.staff_mfa_required());
$$;

-- 3. ---------------------------------------------------------------------------
create function public.admin_mfa_removal_begin(p_profile_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_factors int := 0;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_profile_id is null or p_profile_id = auth.uid() then
    raise exception 'admin_mfa_removal_begin: not on one''s own account' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_profile_id) then
    raise exception 'account not found' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p
              where p.id = p_profile_id and 'admin' = any(p.roles)) then
    raise exception 'admin_mfa_removal_begin: an account of the team' using errcode = 'LKM01';
  end if;
  if to_regclass('auth.mfa_factors') is not null then
    select count(*)::int into v_factors
      from auth.mfa_factors f
     where f.user_id = p_profile_id and f.status = 'verified';
  end if;
  if v_factors = 0 then
    raise exception 'admin_mfa_removal_begin: no verified factor' using errcode = 'LKM02';
  end if;
  perform public.audit('user.two_factor_removal_started', 'profile', p_profile_id,
                       jsonb_build_object('factors', v_factors));
  return v_factors;
end;
$$;
comment on function public.admin_mfa_removal_begin(uuid) is
  'S-19 (docs/SECURITE.md, 2026-12-27): the removal of the two-factor authentication of an account, written in audit_log before the site removes the factors.';

-- admin_mfa_removed of 20261218100000_two_factor.sql: it confirms a request
-- (admin_mfa_removal_begin) once the factors are gone, and nothing else.
-- p_factors is kept for the signature and no longer read.
create or replace function public.admin_mfa_removed(p_profile_id uuid, p_factors int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_started int;
  v_confirmed int;
  v_factors int;
  v_sessions int;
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
  if exists (select 1 from public.profiles p
              where p.id = p_profile_id and 'admin' = any(p.roles)) then
    raise exception 'admin_mfa_removed: an account of the team' using errcode = 'LKM01';
  end if;
  -- One request at a time per account: two confirmations never share one.
  perform pg_advisory_xact_lock(hashtextextended('mfa-removal:' || p_profile_id::text, 0));
  select count(*) filter (where a.action = 'user.two_factor_removal_started'),
         count(*) filter (where a.action = 'user.two_factor_removed'),
         max((a.meta ->> 'factors')::int) filter (where a.action = 'user.two_factor_removal_started')
    into v_started, v_confirmed, v_factors
    from public.audit_log a
   where a.entity = 'profile' and a.entity_id = p_profile_id and a.actor_id = auth.uid()
     and a.action in ('user.two_factor_removal_started', 'user.two_factor_removed')
     and a.created_at > now() - interval '15 minutes';
  if v_started <= v_confirmed then
    raise exception 'admin_mfa_removed: no removal requested' using errcode = '22023';
  end if;
  if public.mfa_enrolled(p_profile_id) then
    raise exception 'admin_mfa_removed: the account still has a verified factor' using errcode = '22023';
  end if;
  -- The sessions opened with the factor removed: closed (their refresh
  -- tokens go with them; an access token already issued lives to its end,
  -- an hour at most). auth.sessions belongs to Supabase Auth: absent from the
  -- bare database of the CI, and left alone if the base does not let its
  -- owner delete there (audit_log then says « sessions_closed »: null).
  if to_regclass('auth.sessions') is not null then
    begin
      delete from auth.sessions s where s.user_id = p_profile_id;
      get diagnostics v_sessions = row_count;
    exception when insufficient_privilege then
      v_sessions := null;
    end;
  end if;
  perform public.audit('user.two_factor_removed', 'profile', p_profile_id,
                       jsonb_build_object('factors', coalesce(v_factors, 0),
                                          'sessions_closed', v_sessions));
end;
$$;

revoke execute on function public.admin_mfa_removal_begin(uuid) from public, anon;
grant execute on function public.admin_mfa_removal_begin(uuid) to authenticated;
