-- The sale file sent to the notary, version 2 (test feedback of Cédric of
-- 2026-12-13, go of Younes; DECISIONS.md 2026-12-13). On top of
-- 20261212110000_notary_transmissions.sql, which is not changed:
--
-- 1. The pieces are numbered in the order of the file: the order of
--    notary_transmissions.document_ids, which is now the order the seller's
--    server gives (the order of the checklist), kept by
--    notary_documents_kept (it was the order of filing). The accepted offer,
--    when there is one, is the piece 1. Each piece carries the date the
--    analysis read in it (quality « ok »), for its name
--    (« 05-DPE-2025-03-14.pdf », leenkey/sale-file/notary-pieces.ts).
-- 2. The accepted offer: offer_id, the accepted offer of the property when
--    the file leaves (or is completed), served through the token while it
--    stays accepted: notary_transmission_offer gives the renderer of the PDF
--    (leenkey/offers/pdf.tsx) what /offres/[id]/pdf reads, so no service role
--    is needed for it. Its opening is recorded (kind « offer »).
-- 3. The summary (summary jsonb): the property, the price, the financing and
--    the conditions of the accepted offer, the parties with their contact
--    details, the notary of the seller; a snapshot taken when the file
--    leaves, is sent again or is completed, by the seller only (the
--    functions lock their property). The buyers are in it only through an
--    accepted offer: the rule of offer_for_seller, which unmasks the buyers
--    once the offer is accepted. Read by the owner and the team (RLS of the
--    table, by column), by the notary through notary_transmission_by_token.
-- 4. Completing a file sent: notary_transmission_add_documents (the owner,
--    a link sent, neither cut nor expired): documents of the property not
--    yet in it, some of them replacing a piece of the same type (the piece
--    replaced leaves the link, the new one takes its number); the same
--    token, 30 days again from now; no new check of the team (Sérénité),
--    the team is told (notary.completed). notary_transmission_details: what
--    the emails to the notary need (owner or team).
-- 5. notary_transmission_by_token and notary_transmission_files: the same
--    grants (anon), the same rule (only the documents of the transmission,
--    a path only through files), with the numbers, dates, summary and offer.
--
-- No existing policy changes; one grant added (the new columns).

-- 1. ---------------------------------------------------------------------------
alter table public.notary_transmissions
  add column offer_id uuid references public.offers(id) on delete set null,
  add column summary jsonb check (summary is null or jsonb_typeof(summary) = 'object'),
  add column completed_at timestamptz;
-- By column, like the others: the owner of the property and the team (RLS).
grant select (offer_id, summary, completed_at) on public.notary_transmissions to authenticated;

alter table public.notary_transmission_openings
  drop constraint notary_transmission_openings_kind_check;
alter table public.notary_transmission_openings
  add constraint notary_transmission_openings_kind_check
  check (kind in ('page', 'document', 'zip', 'offer'));

-- The documents kept of a selection: those of the property, not removed, in
-- the order given (the order of the file); null when none is left.
create or replace function public.notary_documents_kept(p_property uuid, p_document_ids uuid[])
returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array_agg(d.id order by array_position(p_document_ids, d.id))
    from public.documents d
   where d.property_id = p_property and d.deleted_at is null
     and d.id = any(p_document_ids);
$$;

-- The selection of the seller (as in 20261212110000): the same documents in
-- another order keep their status, the order is kept; another selection
-- goes back to « draft ».
create or replace function public.notary_transmission_prepare(p_property uuid, p_document_ids uuid[])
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
  if t.document_ids @> v_ids and v_ids @> t.document_ids then
    if t.document_ids <> v_ids then
      update public.notary_transmissions set document_ids = v_ids where id = t.id;
    end if;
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

-- 2. ---------------------------------------------------------------------------
-- The accepted offer of a property now (the latest accepted, its listing not
-- deleted); null when none.
create function public.notary_offer_current(p_property uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select o.id
    from public.offers o
    join public.listings l on l.id = o.listing_id
   where l.property_id = p_property and l.deleted_at is null and o.status = 'accepted'
   order by o.answered_at desc nulls last, o.submitted_at desc
   limit 1;
$$;

-- The offer of a transmission while it stays accepted; null otherwise.
create function public.notary_offer_of(p_transmission uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select o.id
    from public.notary_transmissions t
    join public.offers o on o.id = t.offer_id
   where t.id = p_transmission and o.status = 'accepted';
$$;

-- The pieces of a transmission, in the order of the file: the documents
-- still filed, numbered after the offer (piece 1) when there is one; the
-- date read in each by the analysis, when the file reads well.
create function public.notary_pieces(p_transmission uuid)
returns table (
  document_id uuid,
  piece_number int,
  type public.document_type,
  title text,
  mime_type text,
  size_bytes int,
  storage_path text,
  document_date text,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select d.id,
         (row_number() over (order by array_position(t.document_ids, d.id)))::int
           + case when public.notary_offer_of(t.id) is null then 0 else 1 end,
         d.type, d.title, d.mime_type, d.size_bytes, d.storage_path,
         case when d.analyzed_at is not null and d.analysis->>'quality' = 'ok'
                   and d.analysis->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
              then d.analysis->>'date' end,
         d.created_at
    from public.notary_transmissions t
    join public.documents d
      on d.id = any(t.document_ids) and d.property_id = t.property_id and d.deleted_at is null
   where t.id = p_transmission
   order by array_position(t.document_ids, d.id);
$$;

-- The pieces as the page, the emails and the seller read them (never a path).
create function public.notary_pieces_json(p_transmission uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'offer', (select jsonb_build_object('id', o.id, 'reference', o.reference,
                                               'version', o.version, 'piece_number', 1,
                                               'submitted_at', o.submitted_at,
                                               'accepted_at', o.answered_at)
                       from public.offers o where o.id = public.notary_offer_of(p_transmission)),
           'documents', coalesce((select jsonb_agg(jsonb_build_object(
                                           'id', x.document_id, 'piece_number', x.piece_number,
                                           'type', x.type, 'mime_type', x.mime_type,
                                           'size_bytes', x.size_bytes, 'created_at', x.created_at,
                                           'document_date', x.document_date)
                                         order by x.piece_number)
                                    from public.notary_pieces(p_transmission) x), '[]'::jsonb));
$$;

-- 3. ---------------------------------------------------------------------------
-- The summary of a property for its notary (the model of Cédric): the
-- property, its seller, its notary and, through an accepted offer only, the
-- price, the financing declared, the conditions and the buyers (names and
-- contact details: what offer_for_seller shows its seller once accepted).
-- Called by the functions of the seller below, after notary_property_lock.
create function public.notary_summary_build(p_property uuid, p_offer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'built_at', now(),
    'property', jsonb_build_object(
      'type', p.type, 'address_line', p.address_line, 'postal_code', p.postal_code,
      'city', p.city, 'surface_m2', p.surface_m2, 'carrez_m2', p.carrez_m2, 'rooms', p.rooms,
      'is_coownership', p.is_coownership, 'copro_lots', p.copro_lots,
      'reference', l.reference),
    'sellers', jsonb_build_array(jsonb_build_object(
      'first_name', s.first_name, 'last_name', s.last_name, 'phone', s.phone, 'email', u.email)),
    'notary', (select jsonb_build_object('name', n.name, 'office', n.office, 'email', n.email,
                                         'phone', n.phone)
                 from public.property_notaries n where n.property_id = p.id),
    'offer', (select jsonb_build_object(
                'reference', o.reference, 'version', o.version, 'price_cents', o.price_cents,
                'submitted_at', o.submitted_at,
                'signed_at', o.declarations->>'accepted_at',
                'accepted_at', o.answered_at,
                'financing_mode', o.financing_mode,
                'loan_amount_cents', o.loan_amount_cents,
                'down_payment_cents', o.down_payment_cents,
                'financing_status', o.financing_status_at_submit,
                'condition_prior_sale', o.condition_prior_sale,
                'condition_authorization', o.condition_authorization,
                'condition_other', o.condition_other,
                'conditions_details', o.conditions_details,
                'acquisition_mode', o.acquisition_mode,
                'acquisition_mode_other', o.acquisition_mode_other,
                'buyers', (select coalesce(jsonb_agg(jsonb_build_object(
                                     'first_name', b.v->>'first_name', 'last_name', b.v->>'last_name',
                                     'phone', b.v->>'phone', 'email', b.v->>'email')
                                   order by b.n), '[]'::jsonb)
                             from jsonb_array_elements(jsonb_build_array(o.buyer_identity) || o.co_buyers)
                                    with ordinality as b(v, n)),
                'sci', case when o.acquisition_mode = 'sci' and o.sci_details is not null
                            then jsonb_build_object('name', o.sci_details->>'name',
                                                    'siren', o.sci_details->>'siren',
                                                    'representative', o.sci_details->>'representative')
                       end)
                from public.offers o
               where o.id = p_offer and o.status = 'accepted'))
    from public.properties p
    join public.profiles s on s.id = p.owner_id
    left join auth.users u on u.id = p.owner_id
    left join public.listings l on l.property_id = p.id and l.deleted_at is null
   where p.id = p_property;
$$;

-- Sends the file (as in 20261212110000), with the accepted offer and the
-- summary of this moment.
create or replace function public.notary_transmission_send(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  n public.property_notaries;
  v_ids uuid[];
  v_token text;
  v_hash text;
  v_offer uuid;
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
  v_offer := public.notary_offer_current(t.property_id);
  select nt.token, nt.token_hash into v_token, v_hash from public.notary_token_new() nt;
  update public.notary_transmissions
     set status = 'sent', document_ids = v_ids, notary_name = n.name, notary_office = n.office,
         notary_email = n.email, token_hash = v_hash, sent_at = now(),
         expires_at = now() + interval '30 days', offer_id = v_offer,
         summary = public.notary_summary_build(t.property_id, v_offer)
   where id = t.id;
  perform public.notary_team_requests_read(t.id);
  perform public.notary_notify_team(t.id, 'notary.sent');
  return v_token;
end;
$$;

-- « Renvoyer » (as in 20261212110000): the new link carries the accepted
-- offer and the summary of this moment.
create or replace function public.notary_transmission_resend(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  n public.property_notaries;
  v_ids uuid[];
  v_token text;
  v_hash text;
  v_new uuid;
  v_offer uuid;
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
  v_offer := public.notary_offer_current(t.property_id);
  select nt.token, nt.token_hash into v_token, v_hash from public.notary_token_new() nt;
  insert into public.notary_transmissions
    (property_id, created_by, status, document_ids, notary_name, notary_office, notary_email,
     token_hash, review_requested_at, team_note, checked_by, checked_at, sent_at, expires_at,
     offer_id, summary)
  values
    (t.property_id, auth.uid(), 'sent', v_ids, n.name, n.office, n.email, v_hash,
     t.review_requested_at, t.team_note, t.checked_by, t.checked_at, now(),
     now() + interval '30 days', v_offer, public.notary_summary_build(t.property_id, v_offer))
  returning id into v_new;
  perform public.notary_notify_team(v_new, 'notary.sent');
  return v_token;
end;
$$;

-- 4. ---------------------------------------------------------------------------
-- « Ajouter des pièces » to a file sent: documents of the property not yet
-- in it (each once, 100 pieces at most in all); `p_replaced_ids`, pieces of
-- the link each replaced by a new document of the same type, which takes
-- its place and number (the piece replaced leaves the link). The same token,
-- valid 30 days from now; the accepted offer and the summary of this
-- moment. No new check of the team; the team is told (notary.completed).
-- LKN03: the link is cut or expired (« Renvoyer » makes a new one). Returns
-- the documents added and those replaced, for the email.
create function public.notary_transmission_add_documents(
  p_id uuid,
  p_document_ids uuid[],
  p_replaced_ids uuid[] default '{}'
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
  v_new uuid[];
  v_replaced uuid[] := coalesce(p_replaced_ids, '{}');
  v_ids uuid[];
  v_old uuid;
  v_type public.document_type;
  v_pick uuid;
  v_offer uuid;
begin
  select * into t from public.notary_transmissions where id = p_id;
  if not found then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  perform public.notary_property_lock(t.property_id);
  select * into t from public.notary_transmissions where id = p_id for update;
  if t.status <> 'sent' or t.expires_at is null or t.expires_at <= now() then
    raise exception 'notary_transmission: link closed' using errcode = 'LKN03';
  end if;
  if p_document_ids is null or cardinality(p_document_ids) = 0
     or cardinality(p_document_ids) > 100 then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  v_new := public.notary_documents_kept(t.property_id, p_document_ids);
  -- Documents of the property, filed, each once, none already in the link.
  if v_new is null
     or cardinality(v_new) <> (select count(distinct x) from unnest(p_document_ids) x)
     or v_new && t.document_ids then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  if cardinality(v_replaced) <> (select count(distinct r) from unnest(v_replaced) r)
     or exists (select 1 from unnest(v_replaced) r where not (r = any(t.document_ids))) then
    raise exception 'notary_transmission: replaced' using errcode = '22023';
  end if;
  v_ids := t.document_ids;
  foreach v_old in array v_replaced loop
    select d.type into v_type from public.documents d where d.id = v_old;
    v_pick := null;
    select x.n into v_pick
      from unnest(v_new) with ordinality as x(n, i)
      join public.documents d on d.id = x.n
     where d.type = v_type and not (x.n = any(v_ids))
     order by x.i
     limit 1;
    if v_pick is null then
      raise exception 'notary_transmission: replaced' using errcode = '22023';
    end if;
    v_ids := array_replace(v_ids, v_old, v_pick);
  end loop;
  v_ids := v_ids || coalesce(array(select x.n from unnest(v_new) with ordinality as x(n, i)
                                     where not (x.n = any(v_ids)) order by x.i), '{}');
  if cardinality(v_ids) > 100 then
    raise exception 'notary_transmission: documents' using errcode = '22023';
  end if;
  v_offer := coalesce(public.notary_offer_of(t.id), public.notary_offer_current(t.property_id));
  update public.notary_transmissions
     set document_ids = v_ids, expires_at = now() + interval '30 days', completed_at = now(),
         offer_id = v_offer, summary = public.notary_summary_build(t.property_id, v_offer)
   where id = t.id;
  perform public.notary_notify_team(t.id, 'notary.completed');
  return jsonb_build_object('added', to_jsonb(v_new), 'replaced', to_jsonb(v_replaced));
end;
$$;

-- What the emails to the notary need, for the owner of the property or the
-- team: the notary, the end of the link, the summary, the pieces (never a
-- path, never the token).
create function public.notary_transmission_details(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t public.notary_transmissions;
begin
  select * into t from public.notary_transmissions where id = p_id;
  if not found or not (public.owns_property(t.property_id) or public.is_admin()) then
    raise exception 'transmission not found' using errcode = '42501';
  end if;
  return jsonb_build_object('id', t.id, 'notary_name', t.notary_name,
                            'notary_email', t.notary_email, 'expires_at', t.expires_at,
                            'completed_at', t.completed_at, 'summary', t.summary)
         || public.notary_pieces_json(t.id);
end;
$$;

-- 5. ---------------------------------------------------------------------------
-- The page of the notary (as in 20261212110000): who sends, which property,
-- the summary, the offer (piece 1) and the documents numbered (never a path
-- nor a title typed by the seller). Each opening is recorded.
create or replace function public.notary_transmission_by_token(p_token text) returns jsonb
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
           'completed_at', t.completed_at,
           'notary_name', t.notary_name, 'notary_office', t.notary_office,
           'seller_first_name', o.first_name, 'seller_last_name', o.last_name,
           'property_type', p.type, 'address_line', p.address_line,
           'postal_code', p.postal_code, 'city', p.city,
           'reference', l.reference, 'listing_title', l.title,
           'summary', t.summary)
         || public.notary_pieces_json(t.id)
    into v_result
    from public.properties p
    join public.profiles o on o.id = p.owner_id
    left join public.listings l on l.property_id = p.id and l.deleted_at is null
   where p.id = t.property_id;
  return v_result;
end;
$$;

-- The files of a link for the server that reads them (as in 20261212110000):
-- one document of the transmission, or all of them (the ZIP), with their
-- number and date; nothing outside the transmission. The opening is recorded.
drop function public.notary_transmission_files(text, uuid);
create function public.notary_transmission_files(p_token text, p_document_id uuid default null)
returns table (
  document_id uuid,
  piece_number int,
  type public.document_type,
  mime_type text,
  size_bytes int,
  storage_path text,
  document_date text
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
  select x.document_id, x.piece_number, x.type, x.mime_type, x.size_bytes, x.storage_path,
         x.document_date
    from public.notary_pieces(t.id) x
   where p_document_id is null or x.document_id = p_document_id
   order by x.piece_number;
  if found then
    insert into public.notary_transmission_openings (transmission_id, kind, document_id)
    values (t.id, case when p_document_id is null then 'zip' else 'document' end, p_document_id);
  end if;
end;
$$;

-- The accepted offer of a link, for the renderer of its PDF (the columns
-- /offres/[id]/pdf reads, the address frozen with the offer, the date of
-- its acceptance): nothing for a wrong, cut or expired link, or an offer no
-- longer accepted. Its opening is recorded (« offer »), unless it goes in a
-- ZIP already recorded (`p_record` false).
create function public.notary_transmission_offer(p_token text, p_record boolean default true)
returns table (
  id uuid,
  reference text,
  version int,
  status public.offer_status,
  listing_id uuid,
  submitted_at timestamptz,
  answered_at timestamptz,
  buyer_identity jsonb,
  co_buyers jsonb,
  acquisition_mode public.acquisition_mode,
  acquisition_mode_other text,
  sci_details jsonb,
  property_snapshot jsonb,
  property_address_line text,
  price_cents bigint,
  price_in_words text,
  financing_mode public.financing_mode,
  down_payment_cents bigint,
  loan_amount_cents bigint,
  loan_duration_years int,
  loan_rate_max_pct numeric,
  lender_name text,
  financing_progress public.financing_progress,
  financing_progress_other text,
  condition_prior_sale boolean,
  condition_authorization boolean,
  condition_other boolean,
  conditions_details text,
  validity_until timestamptz,
  visited boolean,
  declarations jsonb,
  superseded_by uuid,
  expired_at timestamptz
)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  t public.notary_transmissions;
  v_offer uuid;
begin
  t := public.notary_transmission_of_token(p_token);
  if t.id is null then
    return;
  end if;
  v_offer := public.notary_offer_of(t.id);
  if v_offer is null then
    return;
  end if;
  return query
  select o.id, o.reference, o.version, o.status, o.listing_id, o.submitted_at, o.answered_at,
         o.buyer_identity, o.co_buyers, o.acquisition_mode, o.acquisition_mode_other,
         o.sci_details, o.property_snapshot,
         (select a.address_line from public.offer_property_addresses a where a.offer_id = o.id),
         o.price_cents, o.price_in_words, o.financing_mode, o.down_payment_cents,
         o.loan_amount_cents, o.loan_duration_years, o.loan_rate_max_pct, o.lender_name,
         o.financing_progress, o.financing_progress_other, o.condition_prior_sale,
         o.condition_authorization, o.condition_other, o.conditions_details, o.validity_until,
         o.visited, o.declarations, o.superseded_by, o.expired_at
    from public.offers o
   where o.id = v_offer;
  if coalesce(p_record, true) then
    insert into public.notary_transmission_openings (transmission_id, kind)
    values (t.id, 'offer');
  end if;
end;
$$;

-- Grants ------------------------------------------------------------------------
revoke execute on function public.notary_offer_current(uuid) from public, anon, authenticated;
revoke execute on function public.notary_offer_of(uuid) from public, anon, authenticated;
revoke execute on function public.notary_pieces(uuid) from public, anon, authenticated;
revoke execute on function public.notary_pieces_json(uuid) from public, anon, authenticated;
revoke execute on function public.notary_summary_build(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.notary_transmission_add_documents(uuid, uuid[], uuid[])
  from public, anon;
revoke execute on function public.notary_transmission_details(uuid) from public, anon;
revoke execute on function public.notary_transmission_files(text, uuid) from public;
revoke execute on function public.notary_transmission_offer(text, boolean) from public;
grant execute on function public.notary_transmission_add_documents(uuid, uuid[], uuid[])
  to authenticated;
grant execute on function public.notary_transmission_details(uuid) to authenticated;
-- The notary has no account: the link is the only key (as in 20261212110000).
grant execute on function public.notary_transmission_files(text, uuid) to anon, authenticated;
grant execute on function public.notary_transmission_offer(text, boolean) to anon, authenticated;
