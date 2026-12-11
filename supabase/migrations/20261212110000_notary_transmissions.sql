-- The sale file sent to the notary by a secure link (Cédric and Younes,
-- DECISIONS.md 2026-12-10, « Dossier notaire »): the seller chooses documents
-- of the sale file and sends them to the notary recorded for the property
-- (property_notaries, 20261202100000_property_notaries.sql). For every plan:
-- it is part of « finaliser », never gated by plan (SPEC-V2 11 bis). A
-- property whose plan has the right « notary_coordination » (Sérénité, read
-- in plan_entitlements, never from a plan name) is checked by the team
-- first: the seller asks for the check, the team marks it « vérifié » or
-- « pièce manquante » (audit_log), then the seller sends.
--
-- 1. notary_transmissions: one sending (or its preparation) for a property:
--    the documents chosen, its status (closed set), the snapshot of the
--    notary at sending time, the hash of the token of its link (sha256; the
--    token itself is only in the email), 30 days of validity, the note of
--    the team to the seller. Read by the owner of the property (by column:
--    not the hash, not who checked) and the team; written by the functions
--    below only.
-- 2. notary_transmission_openings: each opening of the link (the page, a
--    document, the ZIP), with its time only: no address, no browser. Read by
--    the owner and the team; written by the public functions below only.
-- 3. The seller: notary_transmission_prepare (the selection: one open
--    preparation per property, back to « draft » when it changes),
--    notary_transmission_request_review (the plan with the check),
--    notary_transmission_send (returns the token of the link, once),
--    notary_transmission_revoke, notary_transmission_resend (a new link, the
--    old one cut).
-- 4. The team: notary_transmission_check, notary_transmission_missing (each
--    in audit_log), admin_notary_transmissions (the list).
-- 5. The notary, without an account: notary_transmission_by_token (the page)
--    and notary_transmission_files (the path of one document, or of all of
--    them for the ZIP), only for a link sent, neither cut nor expired. The
--    files are then read by the server (leenkey/sale-file/notary-files.ts,
--    the one use of the service role outside webhooks, crons and the admin
--    actions: CLAUDE.md section 14, DECISIONS.md 2026-12-10).
-- 6. Notifications: to every admin when a check is asked
--    (notary.review_requested) and when a file is sent (notary.sent, never a
--    copy of the email); to the seller when the team decides
--    (notary.checked, notary.missing_piece).
-- 7. rate_limit_hit learns the bucket « notary »: the page and the downloads
--    of a link, per address (lib/rate-limit.ts).
-- 8. Cleared with the property (deleted, or with the account): a trigger on
--    properties.deleted_at, as property_notaries.
--
-- No existing policy nor grant changes.

-- 1. ---------------------------------------------------------------------------
create table public.notary_transmissions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  status text not null default 'draft'
    check (status in ('draft', 'review_requested', 'checked', 'missing_piece', 'sent', 'revoked',
                      'expired')),
  -- The documents chosen (documents of the property), in the order of the file.
  document_ids uuid[] not null check (cardinality(document_ids) between 1 and 100),
  -- The notary when the file left (property_notaries may change afterwards).
  notary_name text check (char_length(notary_name) <= 120),
  notary_office text check (char_length(notary_office) <= 160),
  notary_email text check (char_length(notary_email) <= 254),
  -- sha256 of the token of the link, in hex; the token is never stored.
  token_hash text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  review_requested_at timestamptz,
  -- Written by the team for the seller (« Pièce manquante : … »).
  team_note text check (char_length(team_note) between 1 and 1000),
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz,
  sent_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  -- A link exists from its sending only, with its notary and its end.
  check ((token_hash is null) = (sent_at is null)),
  check (sent_at is null or (notary_email is not null and expires_at is not null)),
  check (status not in ('sent', 'expired') or sent_at is not null),
  check ((status = 'revoked') = (revoked_at is not null))
);
create index notary_transmissions_property_idx
  on public.notary_transmissions (property_id, created_at desc);
-- One preparation at a time per property.
create unique index notary_transmissions_open_idx on public.notary_transmissions (property_id)
  where status in ('draft', 'review_requested', 'checked', 'missing_piece');
create trigger notary_transmissions_set_updated_at before update on public.notary_transmissions
  for each row execute function public.set_updated_at();

alter table public.notary_transmissions enable row level security;
create policy notary_transmissions_select on public.notary_transmissions
  for select to authenticated
  using (public.owns_property(property_id) or public.is_admin());
revoke all on public.notary_transmissions from anon, authenticated;
-- By column: never the hash of the token, nor who checked (the team reads
-- it through admin_notary_transmissions), nor who prepared.
grant select (id, property_id, status, document_ids, notary_name, notary_office, notary_email,
              review_requested_at, team_note, checked_at, sent_at, expires_at, revoked_at,
              created_at, updated_at)
  on public.notary_transmissions to authenticated;

-- 2. ---------------------------------------------------------------------------
create table public.notary_transmission_openings (
  id uuid primary key default gen_random_uuid(),
  transmission_id uuid not null references public.notary_transmissions(id) on delete cascade,
  kind text not null check (kind in ('page', 'document', 'zip')),
  document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  check (kind = 'document' or document_id is null)
);
create index notary_transmission_openings_idx
  on public.notary_transmission_openings (transmission_id, created_at desc);
create trigger notary_transmission_openings_set_updated_at
  before update on public.notary_transmission_openings
  for each row execute function public.set_updated_at();

alter table public.notary_transmission_openings enable row level security;
create policy notary_transmission_openings_select on public.notary_transmission_openings
  for select to authenticated
  using (exists (select 1 from public.notary_transmissions t
                  where t.id = transmission_id
                    and (public.owns_property(t.property_id) or public.is_admin())));
revoke all on public.notary_transmission_openings from anon, authenticated;
grant select on public.notary_transmission_openings to authenticated;

-- 3. ---------------------------------------------------------------------------
-- The seller of a property not deleted, from an active account: the row of
-- the property locked (one change at a time); 42501 otherwise.
create function public.notary_property_lock(p_property uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform 1 from public.properties p
   where p.id = p_property and p.owner_id = auth.uid() and p.deleted_at is null
     for no key update;
  if not found then
    raise exception 'property not found' using errcode = '42501';
  end if;
end;
$$;

-- Whether the team checks the file before it leaves: the right of the plan
-- in force (plan_entitlements), never a plan name.
create function public.notary_review_required(p_property uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_entitlement(p_property, 'notary_coordination');
$$;

-- The documents kept of a selection: those of the property, not removed, in
-- the order of their filing; null when none is left.
create function public.notary_documents_kept(p_property uuid, p_document_ids uuid[])
returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array_agg(d.id order by d.created_at, d.id)
    from public.documents d
   where d.property_id = p_property and d.deleted_at is null
     and d.id = any(p_document_ids);
$$;

-- A new token: 32 random bytes in base64url (43 characters), and its hash.
create function public.notary_token_new(out token text, out token_hash text)
language plpgsql volatile set search_path = '' as $$
begin
  token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  token_hash := encode(extensions.digest(token, 'sha256'), 'hex');
end;
$$;

-- The facts of a property for a notification: its reference (or its town)
-- and its seller.
create function public.notary_notification_data(p_transmission uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'entity_id', t.id, 'transmission_id', t.id, 'property_id', t.property_id,
           'reference', coalesce(l.reference, p.city),
           'listing_id', l.id,
           'count', cardinality(t.document_ids),
           'first_name', o.first_name,
           'last_initial', nullif(upper(left(btrim(coalesce(o.last_name, '')), 1)), ''),
           'notary_office', t.notary_office)
    from public.notary_transmissions t
    join public.properties p on p.id = t.property_id
    join public.profiles o on o.id = p.owner_id
    left join public.listings l on l.property_id = p.id and l.deleted_at is null
   where t.id = p_transmission;
$$;

-- A notification to every admin (in the app and by email, grouped).
create function public.notary_notify_team(p_transmission uuid, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := public.notary_notification_data(p_transmission);
  v_admin uuid;
begin
  for v_admin in
    select p.id from public.profiles p
     where 'admin' = any(p.roles) and p.deleted_at is null and p.suspended_at is null
       and p.id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  loop
    perform public.notification_add(
      v_admin, p_type, v_data,
      case when v_data->>'listing_id' is not null
           then '/admin/annonces/' || (v_data->>'listing_id') || '#dossier-notaire'
           else '/admin' end,
      'notary:' || p_type, now());
  end loop;
end;
$$;

-- The check asked of the team is no longer to handle: its notifications read.
create function public.notary_team_requests_read(p_transmission uuid) returns void
language sql security definer set search_path = '' as $$
  update public.notifications
     set read_at = now()
   where type = 'notary.review_requested' and read_at is null
     and data->>'transmission_id' = p_transmission::text;
$$;

-- The selection of the seller: the preparation of the property, created or
-- changed. A selection that changes goes back to « draft » (a check done
-- or asked no longer holds); the same selection keeps its status.
create function public.notary_transmission_prepare(p_property uuid, p_document_ids uuid[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  t public.notary_transmissions;
begin
  perform public.notary_property_lock(p_property);
  if p_document_ids is null or cardinality(p_document_ids) = 0
     or cardinality(p_document_ids) > 100 then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  v_ids := public.notary_documents_kept(p_property, p_document_ids);
  -- Every document chosen is of the property and filed (never a stranger).
  if v_ids is null
     or cardinality(v_ids) <> (select count(distinct x) from unnest(p_document_ids) x) then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  select * into t from public.notary_transmissions
   where property_id = p_property
     and status in ('draft', 'review_requested', 'checked', 'missing_piece')
     for update;
  if not found then
    insert into public.notary_transmissions (property_id, created_by, document_ids)
    values (p_property, auth.uid(), v_ids)
    returning * into t;
    return t.id;
  end if;
  if t.document_ids = v_ids then
    return t.id;
  end if;
  update public.notary_transmissions
     set document_ids = v_ids, status = 'draft', review_requested_at = null,
         checked_at = null, checked_by = null, team_note = null
   where id = t.id;
  perform public.notary_team_requests_read(t.id);
  return t.id;
end;
$$;

-- The seller asks the team to check the file (the plan with the check only).
create function public.notary_transmission_request_review(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
begin
  select * into t from public.notary_transmissions where id = p_id;
  if not found then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  perform public.notary_property_lock(t.property_id);
  select * into t from public.notary_transmissions where id = p_id for update;
  if not public.notary_review_required(t.property_id) then
    raise exception 'notary_transmission: no check in this plan' using errcode = '22023';
  end if;
  -- Asked already, or checked already for this very selection: nothing to ask.
  if t.status in ('review_requested', 'checked') then
    return;
  end if;
  if t.status not in ('draft', 'missing_piece') then
    raise exception 'notary_transmission: status' using errcode = '22023';
  end if;
  update public.notary_transmissions
     set status = 'review_requested', review_requested_at = now(), team_note = null,
         checked_at = null, checked_by = null
   where id = t.id;
  perform public.notary_notify_team(t.id, 'notary.review_requested');
end;
$$;

-- Sends the file: the notary of the property copied, a link of 30 days. On
-- the plan with the check, only once checked (LKN02); every other plan
-- sends directly. LKN01: no notary recorded. Returns the token of the link,
-- the only time it is known: the server puts it in the email.
create function public.notary_transmission_send(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  n public.property_notaries;
  v_ids uuid[];
  v_token text;
  v_hash text;
begin
  select * into t from public.notary_transmissions where id = p_id;
  if not found then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  perform public.notary_property_lock(t.property_id);
  select * into t from public.notary_transmissions where id = p_id for update;
  if t.status not in ('draft', 'review_requested', 'checked', 'missing_piece') then
    raise exception 'notary_transmission: status' using errcode = '22023';
  end if;
  if public.notary_review_required(t.property_id) and t.status <> 'checked' then
    raise exception 'notary_transmission: to check first' using errcode = 'LKN02';
  end if;
  select * into n from public.property_notaries where property_id = t.property_id;
  if not found then
    raise exception 'notary_transmission: no notary' using errcode = 'LKN01';
  end if;
  v_ids := public.notary_documents_kept(t.property_id, t.document_ids);
  if v_ids is null then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  select nt.token, nt.token_hash into v_token, v_hash from public.notary_token_new() nt;
  update public.notary_transmissions
     set status = 'sent', document_ids = v_ids, notary_name = n.name, notary_office = n.office,
         notary_email = n.email, token_hash = v_hash, sent_at = now(),
         expires_at = now() + interval '30 days'
   where id = t.id;
  perform public.notary_team_requests_read(t.id);
  perform public.notary_notify_team(t.id, 'notary.sent');
  return v_token;
end;
$$;

-- Cuts a link (or drops a preparation): the notary no longer opens it.
create function public.notary_transmission_revoke(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
begin
  select * into t from public.notary_transmissions where id = p_id;
  if not found then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  perform public.notary_property_lock(t.property_id);
  select * into t from public.notary_transmissions where id = p_id for update;
  if t.status = 'revoked' then
    return;
  end if;
  update public.notary_transmissions set status = 'revoked', revoked_at = now() where id = t.id;
  perform public.notary_team_requests_read(t.id);
end;
$$;

-- « Renvoyer »: the same documents (those still filed) in a new link of 30
-- days to the notary recorded now, the old link cut. What the team checked
-- stays checked: the documents are the same. Returns the new token.
create function public.notary_transmission_resend(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  n public.property_notaries;
  v_ids uuid[];
  v_token text;
  v_hash text;
  v_new uuid;
begin
  select * into t from public.notary_transmissions where id = p_id;
  if not found then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  perform public.notary_property_lock(t.property_id);
  select * into t from public.notary_transmissions where id = p_id for update;
  if t.sent_at is null then
    raise exception 'notary_transmission: never sent' using errcode = '22023';
  end if;
  select * into n from public.property_notaries where property_id = t.property_id;
  if not found then
    raise exception 'notary_transmission: no notary' using errcode = 'LKN01';
  end if;
  v_ids := public.notary_documents_kept(t.property_id, t.document_ids);
  if v_ids is null then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  if t.status <> 'revoked' then
    update public.notary_transmissions set status = 'revoked', revoked_at = now() where id = t.id;
  end if;
  select nt.token, nt.token_hash into v_token, v_hash from public.notary_token_new() nt;
  insert into public.notary_transmissions
    (property_id, created_by, status, document_ids, notary_name, notary_office, notary_email,
     token_hash, review_requested_at, team_note, checked_by, checked_at, sent_at, expires_at)
  values
    (t.property_id, auth.uid(), 'sent', v_ids, n.name, n.office, n.email, v_hash,
     t.review_requested_at, t.team_note, t.checked_by, t.checked_at, now(),
     now() + interval '30 days')
  returning id into v_new;
  perform public.notary_notify_team(v_new, 'notary.sent');
  return v_token;
end;
$$;

-- 4. ---------------------------------------------------------------------------
-- The team decides on a check asked: « Dossier vérifié » (a note to the
-- seller, facultative) or « Pièce manquante » (a note, required). Each in
-- audit_log; the seller is told (in the app and by email).
create function public.notary_transmission_decide(p_id uuid, p_checked boolean, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_owner uuid;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select * into t from public.notary_transmissions where id = p_id for update;
  if not found then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  if t.status <> 'review_requested' then
    raise exception 'notary_transmission: no check asked' using errcode = '22023';
  end if;
  if char_length(v_note) > 1000 then
    raise exception 'notary_transmission: note length' using errcode = '22023';
  end if;
  if not p_checked and (v_note is null or char_length(v_note) < 3) then
    raise exception 'notary_transmission: a missing piece is said' using errcode = '22023';
  end if;
  update public.notary_transmissions
     set status = case when p_checked then 'checked' else 'missing_piece' end,
         checked_by = auth.uid(), checked_at = now(), team_note = v_note
   where id = t.id;
  perform public.audit(case when p_checked then 'notary_transmission.check'
                            else 'notary_transmission.missing_piece' end,
                       'notary_transmission', t.id,
                       jsonb_build_object('property_id', t.property_id,
                                          'documents', cardinality(t.document_ids)));
  perform public.notary_team_requests_read(t.id);
  select p.owner_id into v_owner from public.properties p where p.id = t.property_id;
  perform public.notification_add(
    v_owner, case when p_checked then 'notary.checked' else 'notary.missing_piece' end,
    public.notary_notification_data(t.id) || jsonb_build_object('note', v_note),
    '/vendeur/biens/' || t.property_id || '/documents#dossier-notaire', null, now());
end;
$$;

create function public.notary_transmission_check(p_id uuid, p_note text default null)
returns void
language sql security definer set search_path = '' as $$
  select public.notary_transmission_decide(p_id, true, p_note);
$$;

create function public.notary_transmission_missing(p_id uuid, p_note text) returns void
language sql security definer set search_path = '' as $$
  select public.notary_transmission_decide(p_id, false, p_note);
$$;

-- The list of the team: every transmission (of one property, or all), the
-- checks asked first (the oldest first), then the others (the latest
-- first); with its documents, its seller, who checked, its openings.
create function public.admin_notary_transmissions(p_property uuid default null)
returns table (
  id uuid,
  property_id uuid,
  listing_id uuid,
  reference text,
  listing_title text,
  city text,
  seller_first_name text,
  seller_last_name text,
  status text,
  documents jsonb,
  notary_name text,
  notary_office text,
  notary_email text,
  review_requested_at timestamptz,
  team_note text,
  checked_at timestamptz,
  checked_by_first_name text,
  sent_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
  select t.id, t.property_id, l.id, l.reference, l.title, p.city, o.first_name, o.last_name,
         case when t.status = 'sent' and t.expires_at <= now() then 'expired' else t.status end,
         coalesce((select jsonb_agg(jsonb_build_object(
                     'id', d.id, 'type', d.type, 'title', d.title,
                     'size_bytes', d.size_bytes, 'removed', d.deleted_at is not null)
                   order by d.created_at, d.id)
                     from public.documents d where d.id = any(t.document_ids)), '[]'::jsonb),
         t.notary_name, t.notary_office, t.notary_email, t.review_requested_at, t.team_note,
         t.checked_at, c.first_name, t.sent_at, t.expires_at, t.revoked_at,
         (select max(op.created_at) from public.notary_transmission_openings op
           where op.transmission_id = t.id),
         t.created_at
    from public.notary_transmissions t
    join public.properties p on p.id = t.property_id
    join public.profiles o on o.id = p.owner_id
    left join public.listings l on l.property_id = p.id and l.deleted_at is null
    left join public.profiles c on c.id = t.checked_by
   where (p_property is null or t.property_id = p_property)
     and p.deleted_at is null
   order by (t.status = 'review_requested') desc,
            case when t.status = 'review_requested' then t.review_requested_at end asc,
            t.created_at desc;
end;
$$;

-- 5. ---------------------------------------------------------------------------
-- The transmission of a token: sent, neither cut nor expired (one found
-- expired is marked so). Null otherwise: a wrong token, a cut link, an old
-- one, all the same to the visitor.
create function public.notary_transmission_of_token(p_token text)
returns public.notary_transmissions
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;
  select * into t from public.notary_transmissions
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or t.status <> 'sent' then
    return null;
  end if;
  if t.expires_at <= now() then
    update public.notary_transmissions set status = 'expired' where id = t.id;
    return null;
  end if;
  if exists (select 1 from public.properties p where p.id = t.property_id and p.deleted_at is not null) then
    return null;
  end if;
  return t;
end;
$$;

-- The page of the notary: who sends, which property, the documents still
-- filed (never their path). Each opening is recorded.
create function public.notary_transmission_by_token(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  v_result jsonb;
begin
  t := public.notary_transmission_of_token(p_token);
  if t.id is null then
    return null;
  end if;
  insert into public.notary_transmission_openings (transmission_id, kind) values (t.id, 'page');
  select jsonb_build_object(
           'id', t.id, 'sent_at', t.sent_at, 'expires_at', t.expires_at,
           'notary_name', t.notary_name, 'notary_office', t.notary_office,
           'seller_first_name', o.first_name, 'seller_last_name', o.last_name,
           'property_type', p.type, 'address_line', p.address_line,
           'postal_code', p.postal_code, 'city', p.city,
           'reference', l.reference, 'listing_title', l.title,
           'documents', coalesce((select jsonb_agg(jsonb_build_object(
                                     'id', d.id, 'type', d.type, 'title', d.title,
                                     'mime_type', d.mime_type, 'size_bytes', d.size_bytes,
                                     'created_at', d.created_at)
                                   order by d.created_at, d.id)
                                   from public.documents d
                                  where d.id = any(t.document_ids) and d.deleted_at is null
                                    and d.property_id = t.property_id), '[]'::jsonb))
    into v_result
    from public.properties p
    join public.profiles o on o.id = p.owner_id
    left join public.listings l on l.property_id = p.id and l.deleted_at is null
   where p.id = t.property_id;
  return v_result;
end;
$$;

-- The files of a link for the server that reads them: one document of the
-- transmission (p_document_id), or all of them (null: the ZIP). Nothing for
-- a document outside the transmission or removed. The opening is recorded.
create function public.notary_transmission_files(p_token text, p_document_id uuid default null)
returns table (
  document_id uuid,
  type public.document_type,
  title text,
  mime_type text,
  size_bytes int,
  storage_path text
)
language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
begin
  t := public.notary_transmission_of_token(p_token);
  if t.id is null then
    return;
  end if;
  return query
  select d.id, d.type, d.title, d.mime_type, d.size_bytes, d.storage_path
    from public.documents d
   where d.id = any(t.document_ids) and d.deleted_at is null and d.property_id = t.property_id
     and (p_document_id is null or d.id = p_document_id)
   order by d.created_at, d.id;
  if found then
    insert into public.notary_transmission_openings (transmission_id, kind, document_id)
    values (t.id, case when p_document_id is null then 'zip' else 'document' end, p_document_id);
  end if;
end;
$$;

-- 7. ---------------------------------------------------------------------------
-- rate_limit_hit (20261126150000_billing_documents.sql), the same with one
-- more bucket: « notary », 60 requests per quarter of an hour per address
-- (the page and the downloads of a link). Grants unchanged.
alter table public.rate_limits drop constraint rate_limits_bucket_check;
alter table public.rate_limits add constraint rate_limits_bucket_check
  check (bucket in ('signup', 'signin', 'reset', 'contact', 'report', 'estimate', 'document',
                    'notary'));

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

-- 8. ---------------------------------------------------------------------------
-- The transmissions go with their property: deleted, or with the account
-- (the snapshot of the notary is personal data of a third party).
create function public.properties_notary_transmissions_clear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notary_transmissions where property_id = new.id;
  return new;
end;
$$;
create trigger properties_notary_transmissions_clear
  after update of deleted_at on public.properties
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.properties_notary_transmissions_clear();

-- Grants ------------------------------------------------------------------------
revoke execute on function public.notary_property_lock(uuid) from public, anon, authenticated;
revoke execute on function public.notary_review_required(uuid) from public, anon;
revoke execute on function public.notary_documents_kept(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.notary_token_new() from public, anon, authenticated;
revoke execute on function public.notary_notification_data(uuid) from public, anon, authenticated;
revoke execute on function public.notary_notify_team(uuid, text) from public, anon, authenticated;
revoke execute on function public.notary_team_requests_read(uuid) from public, anon, authenticated;
revoke execute on function public.notary_transmission_decide(uuid, boolean, text)
  from public, anon, authenticated;
revoke execute on function public.notary_transmission_of_token(text) from public, anon, authenticated;
revoke execute on function public.properties_notary_transmissions_clear()
  from public, anon, authenticated;
revoke execute on function public.notary_transmission_prepare(uuid, uuid[]) from public, anon;
revoke execute on function public.notary_transmission_request_review(uuid) from public, anon;
revoke execute on function public.notary_transmission_send(uuid) from public, anon;
revoke execute on function public.notary_transmission_revoke(uuid) from public, anon;
revoke execute on function public.notary_transmission_resend(uuid) from public, anon;
revoke execute on function public.notary_transmission_check(uuid, text) from public, anon;
revoke execute on function public.notary_transmission_missing(uuid, text) from public, anon;
revoke execute on function public.admin_notary_transmissions(uuid) from public, anon;
revoke execute on function public.notary_transmission_by_token(text) from public;
revoke execute on function public.notary_transmission_files(text, uuid) from public;
grant execute on function public.notary_review_required(uuid) to authenticated;
grant execute on function public.notary_transmission_prepare(uuid, uuid[]) to authenticated;
grant execute on function public.notary_transmission_request_review(uuid) to authenticated;
grant execute on function public.notary_transmission_send(uuid) to authenticated;
grant execute on function public.notary_transmission_revoke(uuid) to authenticated;
grant execute on function public.notary_transmission_resend(uuid) to authenticated;
grant execute on function public.notary_transmission_check(uuid, text) to authenticated;
grant execute on function public.notary_transmission_missing(uuid, text) to authenticated;
grant execute on function public.admin_notary_transmissions(uuid) to authenticated;
-- The notary has no account: the link is the only key (256 bits, compared by hash).
grant execute on function public.notary_transmission_by_token(text) to anon, authenticated;
grant execute on function public.notary_transmission_files(text, uuid) to anon, authenticated;
