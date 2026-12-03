-- The notary of a property (Cédric, correction of 2026-12-02, avenant n° 2
-- article 1; DECISIONS.md 2026-12-02, « Coordonnées du notaire »): the seller
-- enters the contact of their notary (name, office, email, phone, address
-- optional) for a property; the sale file shows it, so that the notary file
-- can be sent to them.
--
-- 1. property_notaries: one contact per property. Third-party personal data:
--    read and written by the owner of the property with their session, read
--    by the team (never written by it, nor by anyone else); nothing for a
--    buyer or a visitor. Written only while the property is not deleted.
-- 2. Cleared with the property: deleted (listing_delete_apply, the deletion
--    of a draft) or with the account (account_close deletes its properties,
--    before account_anonymize): a trigger on properties.deleted_at.
-- 3. account_export gives it back (account_export of
--    20261129100000_push_devices.sql, with « notaries »: the only change).
--
-- No existing policy nor grant changes.

create table public.property_notaries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references public.properties(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  office text not null check (char_length(btrim(office)) between 2 and 160),
  email text not null check (char_length(email) <= 254
                             and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text not null check (phone ~ '^\+?[0-9 .()-]{6,30}$'
                             and char_length(regexp_replace(phone, '[^0-9]', '', 'g')) between 6 and 15),
  address text check (address is null or char_length(btrim(address)) between 5 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create trigger property_notaries_set_updated_at before update on public.property_notaries
  for each row execute function public.set_updated_at();

alter table public.property_notaries enable row level security;

-- The owner of the property, and the team (read only).
create policy property_notaries_select on public.property_notaries
  for select to authenticated
  using (public.owns_property(property_id) or public.is_admin());

-- Written by the owner of a property that is not deleted, from an active account.
create policy property_notaries_insert_own on public.property_notaries
  for insert to authenticated
  with check (public.is_active_user()
              and exists (select 1 from public.properties p
                           where p.id = property_id and p.owner_id = auth.uid()
                             and p.deleted_at is null));
create policy property_notaries_update_own on public.property_notaries
  for update to authenticated
  using (public.owns_property(property_id))
  with check (public.is_active_user()
              and exists (select 1 from public.properties p
                           where p.id = property_id and p.owner_id = auth.uid()
                             and p.deleted_at is null));
create policy property_notaries_delete_own on public.property_notaries
  for delete to authenticated
  using (public.owns_property(property_id));

revoke all on public.property_notaries from anon, authenticated;
grant select on public.property_notaries to authenticated;
grant insert (property_id, name, office, email, phone, address) on public.property_notaries to authenticated;
grant update (name, office, email, phone, address) on public.property_notaries to authenticated;
grant delete on public.property_notaries to authenticated;

-- The contact goes with its property: deleted, or deleted with the account.
create function public.properties_notary_clear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.property_notaries where property_id = new.id;
  return new;
end;
$$;
create trigger properties_notary_clear
  after update of deleted_at on public.properties
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.properties_notary_clear();
revoke execute on function public.properties_notary_clear() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Account: export (account_export of 20261129100000_push_devices.sql, with
-- the notaries of the properties: the only change)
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
                               where a.property_id in (select id from my_properties)),
    -- The notary of each property (DECISIONS.md 2026-12-02): a contact the
    -- seller entered, given back to them.
    'notaries', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]')
                   from public.property_notaries n
                  where n.property_id in (select id from my_properties)))
  from me where me.id is not null;
$$;
