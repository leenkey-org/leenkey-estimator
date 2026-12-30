-- Security audit of 2026-12-27, S-18 (docs/SECURITE.md): the limit on the
-- wrong codes of the two-factor authentication holds in Supabase Auth
-- itself. Until now it lived in the actions of the site only (bucket « mfa »
-- of rate_limit_hit): with the password of an account, the codes could be
-- presented straight to Supabase Auth, where only its own limit per address
-- applied; and the site checked before it counted, so that requests sent
-- together all passed.
--
-- 1. hook_mfa_verification_attempt(event jsonb): the « MFA verification
--    attempt » hook of Supabase Auth, which calls it after it has compared a
--    code and before it answers, whatever sent the code (the site, a script
--    with the public key). The event: { factor_id, factor_type, user_id,
--    valid }. The answer: { "decision": "continue" }, or { "decision":
--    "reject", "message": … }, on which Supabase Auth refuses the attempt
--    (403 mfa_verification_rejected), even with the right code, and signs
--    the account out of every session.
--    The rule: 10 wrong codes for a factor in 15 minutes (the numbers of the
--    site, lib/rate-limit.ts), counted from the first one; from then on
--    every attempt is rejected until the 15 minutes are over. A right code
--    before that forgets the wrong ones. The attempts for one factor are
--    taken one at a time (advisory lock): requests sent together are counted
--    one after the other.
--    THE HOOK MUST BE SWITCHED ON in each project (dashboard, Authentication
--    > Hooks; docs/SECURITE.md « Actions de Younes »): this migration only
--    installs it. scripts/local-stack.sh switches it on for the local stack.
-- 2. mfa_verification_failures: the wrong codes of a factor in the current
--    window. Open to nobody (RLS without a policy, no grant): the hook runs
--    as its owner. Not callable by anon, authenticated nor the service role:
--    by supabase_auth_admin only (the role of Supabase Auth; looked up first,
--    for a database that would not have it).
-- 3. rate_limit_refund(server key, bucket, key): takes back one count of the
--    current window, for the bucket « mfa » only. The site now counts an
--    attempt BEFORE it verifies the code (one statement: no two requests
--    pass the same count), and takes the count back when the code was right,
--    so that the limit stays « 10 wrong codes ». Called with the key of the
--    server and the session of the account, at aal2 by then: not open to a
--    visitor.
--
-- RLS: one table created, RLS enabled, no policy, no grant to a client; no
-- existing policy nor function changed; no enum value added.

-- 2. ---------------------------------------------------------------------------
create table public.mfa_verification_failures (
  -- A factor of Supabase Auth (auth.mfa_factors, a table of Supabase Auth:
  -- no foreign key; the rows of a factor removed are deleted below).
  factor_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  failures int not null default 0 check (failures >= 0),
  -- The first wrong code of the current window.
  window_start timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mfa_verification_failures_user_idx on public.mfa_verification_failures (user_id);

alter table public.mfa_verification_failures enable row level security;
-- No policy: read and written by hook_mfa_verification_attempt only.
revoke all on table public.mfa_verification_failures from public, anon, authenticated;

-- 1. ---------------------------------------------------------------------------
create function public.hook_mfa_verification_attempt(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_factor uuid := (event ->> 'factor_id')::uuid;
  v_user uuid := (event ->> 'user_id')::uuid;
  v_valid boolean := coalesce((event ->> 'valid')::boolean, false);
  v_failures int;
  v_start timestamptz;
begin
  if v_factor is null or v_user is null then
    raise exception 'hook_mfa_verification_attempt: no factor or no user in the event'
      using errcode = '22023';
  end if;
  -- One attempt at a time per factor.
  perform pg_advisory_xact_lock(hashtextextended('mfa-attempt:' || v_factor::text, 0));
  -- The counts of the factors this account no longer tries (removed, replaced).
  delete from public.mfa_verification_failures f
   where f.user_id = v_user and f.factor_id <> v_factor
     and f.window_start < now() - interval '1 day';
  select f.failures, f.window_start into v_failures, v_start
    from public.mfa_verification_failures f
   where f.factor_id = v_factor;
  if found and v_start > now() - interval '15 minutes' and v_failures >= 10 then
    return jsonb_build_object(
      'decision', 'reject',
      -- The site shows its own text (mfa_verification_rejected); this one is
      -- what a client outside the site reads.
      'message', 'Too many wrong codes. Try again in 15 minutes.');
  end if;
  if v_valid then
    delete from public.mfa_verification_failures f where f.factor_id = v_factor;
    return jsonb_build_object('decision', 'continue');
  end if;
  insert into public.mfa_verification_failures as f (factor_id, user_id, failures, window_start)
  values (v_factor, v_user, 1, now())
  on conflict (factor_id) do update
    set failures = case when f.window_start > now() - interval '15 minutes'
                        then f.failures + 1 else 1 end,
        window_start = case when f.window_start > now() - interval '15 minutes'
                            then f.window_start else now() end,
        user_id = excluded.user_id,
        updated_at = now();
  return jsonb_build_object('decision', 'continue');
end;
$$;
comment on function public.hook_mfa_verification_attempt(jsonb) is
  'S-18 (docs/SECURITE.md, 2026-12-27): MFA verification attempt hook of Supabase Auth; rejects every attempt after 10 wrong codes for a factor in 15 minutes. To switch on in Authentication > Hooks.';

revoke execute on function public.hook_mfa_verification_attempt(jsonb)
  from public, anon, authenticated, service_role;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema public to supabase_auth_admin;
    grant execute on function public.hook_mfa_verification_attempt(jsonb) to supabase_auth_admin;
  end if;
end;
$$;

-- 3. ---------------------------------------------------------------------------
create function public.rate_limit_refund(p_server text, p_bucket text, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_seconds constant int := 900;
begin
  perform public.rate_limit_server(p_server);
  -- Only the codes of the two-factor authentication are counted before they
  -- are known to be wrong: the window of « mfa » in rate_limit_hit.
  if p_bucket is distinct from 'mfa' then
    raise exception 'rate_limit_refund: unknown bucket' using errcode = '22023';
  end if;
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    raise exception 'rate_limit_refund: invalid key' using errcode = '22023';
  end if;
  update public.rate_limits r
     set hits = r.hits - 1
   where r.bucket = p_bucket and r.key = p_key and r.hits > 0
     and r.window_start = to_timestamp(floor(extract(epoch from now()) / v_seconds) * v_seconds);
end;
$$;
comment on function public.rate_limit_refund(text, text, text) is
  'S-18 (docs/SECURITE.md, 2026-12-27): takes back the count of a code of the two-factor authentication that was right (bucket « mfa », counted before it is verified).';

revoke execute on function public.rate_limit_refund(text, text, text) from public, anon;
grant execute on function public.rate_limit_refund(text, text, text) to authenticated;
