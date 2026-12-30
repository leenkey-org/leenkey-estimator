-- Security audit of 2026-12-27, S-16 (docs/SECURITE.md): the emails to the
-- notary are counted. Until now nothing bounded « Envoyer au notaire »,
-- « Renvoyer » and « Ajouter des pièces »: a free account could make emails
-- of bonjour@leenkey.fr leave in a loop to any address typed as its notary.
-- Two limits: one per account in the actions of the site
-- (leenkey/sale-file/notary-transmission-actions.ts, bucket « notary_send »),
-- and caps in the base, because notary_transmission_send, _resend and
-- _add_documents are called directly with the public key and a session.
--
-- !! An existing function is replaced: rate_limit_hit (see 3), the same !!
-- !! with one more bucket; signature and grants unchanged.               !!
--
-- 1. notary_transmission_emails: one row per email to a notary (a file sent,
--    sent again, or completed), with the property and its owner. Open to
--    nobody (RLS without a policy, no grant): written by the trigger of 2.
-- 2. A trigger on notary_transmissions, so that the three long functions of
--    20261214110000_notary_file_v2.sql stay as they are: when a row becomes
--    « sent » (inserted so by _resend, updated so by _send) or is completed
--    (its pieces changed by _add_documents), it counts the email, and refuses
--    it (LKN04, the whole call undone) beyond:
--      5 per property per hour and 10 per property per 24 hours;
--      20 per account per 24 hours, all its properties together (a property
--      costs nothing to create).
--    A sale file is sent once, completed a few times, sent again when a link
--    has expired or the notary has changed: a real seller stays far below
--    (the permission tests send 4 for one property in one transaction, the
--    E2E spec 2). The rows of an account older than two days are deleted
--    when it sends again.
-- 3. rate_limit_hit learns the bucket « notary_send »: 10 emails to a notary
--    per hour per account, counted by the actions of the site before
--    anything is written.
--
-- RLS: one table created, RLS enabled, no policy, no grant to a client; no
-- existing policy changed; no enum value added.

-- 1. ---------------------------------------------------------------------------
create table public.notary_transmission_emails (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  -- The owner of the property when the email left.
  sender_id uuid not null references public.profiles(id) on delete cascade,
  -- Kept when a transmission goes with its property (deleted): the count of
  -- the account does not restart with it.
  transmission_id uuid references public.notary_transmissions(id) on delete set null,
  kind text not null check (kind in ('sent', 'completed')),
  created_at timestamptz not null default now()
);
create index notary_transmission_emails_property_idx
  on public.notary_transmission_emails (property_id, created_at desc);
create index notary_transmission_emails_sender_idx
  on public.notary_transmission_emails (sender_id, created_at desc);

alter table public.notary_transmission_emails enable row level security;
-- No policy: read and written by notary_transmissions_email_cap only.
revoke all on table public.notary_transmission_emails from public, anon, authenticated;

-- 2. ---------------------------------------------------------------------------
create function public.notary_transmissions_email_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_owner uuid;
  v_hour int;
  v_day int;
  v_account int;
begin
  if tg_op = 'INSERT' then
    if new.status = 'sent' then
      v_kind := 'sent';
    end if;
  elsif new.status = 'sent' and old.status is distinct from 'sent' then
    v_kind := 'sent';
  elsif new.status = 'sent' and new.document_ids is distinct from old.document_ids then
    -- Only notary_transmission_add_documents changes the pieces of a file sent.
    v_kind := 'completed';
  end if;
  if v_kind is null then
    return new;
  end if;
  select p.owner_id into v_owner from public.properties p where p.id = new.property_id;
  if v_owner is null then
    return new;
  end if;
  -- One count at a time per account (the functions already hold the row of
  -- the property: two properties of one account could otherwise pass together).
  perform pg_advisory_xact_lock(hashtextextended('notary-email:' || v_owner::text, 0));
  delete from public.notary_transmission_emails e
   where e.sender_id = v_owner and e.created_at < now() - interval '2 days';
  select count(*) filter (where e.property_id = new.property_id
                            and e.created_at > now() - interval '1 hour'),
         count(*) filter (where e.property_id = new.property_id),
         count(*)
    into v_hour, v_day, v_account
    from public.notary_transmission_emails e
   where e.sender_id = v_owner and e.created_at > now() - interval '24 hours';
  if v_hour >= 5 or v_day >= 10 or v_account >= 20 then
    raise exception 'notary_transmission: too many emails to the notary'
      using errcode = 'LKN04',
            hint = '5 per property per hour, 10 per property and 20 per account per 24 hours.';
  end if;
  insert into public.notary_transmission_emails (property_id, sender_id, transmission_id, kind)
  values (new.property_id, v_owner, new.id, v_kind);
  return new;
end;
$$;
comment on function public.notary_transmissions_email_cap() is
  'S-16 (docs/SECURITE.md, 2026-12-27): caps on the emails to a notary, per property and per account; LKN04 beyond.';

create trigger notary_transmissions_email_cap
  after insert or update on public.notary_transmissions
  for each row execute function public.notary_transmissions_email_cap();

revoke execute on function public.notary_transmissions_email_cap() from public, anon, authenticated;

-- 3. ---------------------------------------------------------------------------
-- rate_limit_hit (20261218100000_two_factor.sql), the same with one more
-- bucket: « notary_send », 10 emails to a notary per hour per account
-- (allowAccount, lib/rate-limit.ts). Grants unchanged.
alter table public.rate_limits drop constraint rate_limits_bucket_check;
alter table public.rate_limits add constraint rate_limits_bucket_check
  check (bucket in ('signup', 'signin', 'reset', 'contact', 'report', 'estimate', 'document',
                    'notary', 'mfa', 'notary_send'));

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
    when 'notary_send' then v_limit := 10; v_seconds := 3600;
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
