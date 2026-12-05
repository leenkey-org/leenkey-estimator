-- Free or rented, the lease, and what the property is for its seller
-- (avenant n° 2, asked by Cédric; DECISIONS.md 2026-12-05, « Bien libre ou
-- occupé, bail, résidence »).
--
-- 1. properties.occupancy ('libre' | 'loue', null: not said): « À la vente,
--    le bien sera : Libre / Loué », asked at step 2 and in « Modifier les
--    caractéristiques », for every type but land. Never holds the sending of
--    the listing back.
-- 2. properties.residence_use ('principale' | 'secondaire' | 'locative',
--    null: not said): « Pour vous, ce bien est : », independent of the
--    occupancy, not for land. Never public: it says something of the tax
--    situation of the seller (public_listings does not give it).
--    Both are text with a check (as push_devices.platform), cleared for land
--    by properties_occupancy, whoever writes, written by the seller with
--    step 2 (column grants).
-- 3. property_leases: the lease in progress of a property sold rented, one
--    per property (its nature, its dates, the rent, the charges, the
--    deposit, the situation of the payments). No name, contact nor identity
--    of the tenant is stored: third-party personal data the sale does not
--    need before the notary. Read and written by the owner of the property
--    with their session (only while the property is not deleted, is said
--    « Loué », from an active account), read by the team, nothing for anyone
--    else. Cleared when the property leaves « Loué » or is deleted (also
--    with the account: account_close deletes its properties), by a trigger
--    on properties, whoever writes.
-- 4. public_listing_occupancy(listing): what a buyer must know of a
--    published listing, sold rented: the occupancy, the nature of the lease,
--    the rent excluding charges and its next term. Never the deposit, the
--    payments nor the residence use. A function rather than a column of
--    public_listings: its signature stays (a change would need a drop).
-- 5. account_export gives the leases back (account_export of
--    20261202100000_property_notaries.sql, with « leases »: the only change).
--
-- No existing policy nor grant changes but the grants of the new columns.

-- 1. and 2. ------------------------------------------------------------------
alter table public.properties
  add column occupancy text check (occupancy in ('libre', 'loue')),
  add column residence_use text check (residence_use in ('principale', 'secondaire', 'locative'));

comment on column public.properties.occupancy is
  'At the sale: libre (free) or loue (rented), said by the seller (null: not said). Never for land.';
comment on column public.properties.residence_use is
  'For the seller: principale, secondaire or locative (null: not said). Never for land. Not public.';

create function public.properties_occupancy() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.type = 'terrain' then
    new.occupancy := null;
    new.residence_use := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.properties_occupancy() from public, anon, authenticated;

create trigger properties_occupancy
  before insert or update of type, occupancy, residence_use
  on public.properties for each row execute function public.properties_occupancy();

grant insert (occupancy, residence_use) on public.properties to authenticated;
grant update (occupancy, residence_use) on public.properties to authenticated;

-- 3. ---------------------------------------------------------------------------
create table public.property_leases (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references public.properties(id) on delete cascade,
  lease_kind text not null
    check (lease_kind in ('vide', 'meuble', 'commercial', 'professionnel', 'autre')),
  start_date date not null,
  -- The next term of the lease, when the seller gives it.
  end_date date,
  rent_monthly_cents integer not null check (rent_monthly_cents >= 0),
  charges_monthly_cents integer check (charges_monthly_cents >= 0),
  deposit_cents integer check (deposit_cents >= 0),
  payments text not null check (payments in ('a_jour', 'retards', 'impayes')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint property_leases_dates check (end_date is null or end_date >= start_date)
);
create trigger property_leases_set_updated_at before update on public.property_leases
  for each row execute function public.set_updated_at();

alter table public.property_leases enable row level security;

-- The owner of the property, and the team (read only).
create policy property_leases_select on public.property_leases
  for select to authenticated
  using (public.owns_property(property_id) or public.is_admin());

-- Written by the owner of a property that is not deleted and is said
-- « Loué », from an active account.
create policy property_leases_insert_own on public.property_leases
  for insert to authenticated
  with check (public.is_active_user()
              and exists (select 1 from public.properties p
                           where p.id = property_id and p.owner_id = auth.uid()
                             and p.deleted_at is null and p.occupancy = 'loue'));
create policy property_leases_update_own on public.property_leases
  for update to authenticated
  using (public.owns_property(property_id))
  with check (public.is_active_user()
              and exists (select 1 from public.properties p
                           where p.id = property_id and p.owner_id = auth.uid()
                             and p.deleted_at is null and p.occupancy = 'loue'));
create policy property_leases_delete_own on public.property_leases
  for delete to authenticated
  using (public.owns_property(property_id));

revoke all on public.property_leases from anon, authenticated;
grant select on public.property_leases to authenticated;
grant insert (property_id, lease_kind, start_date, end_date, rent_monthly_cents,
              charges_monthly_cents, deposit_cents, payments)
  on public.property_leases to authenticated;
grant update (lease_kind, start_date, end_date, rent_monthly_cents, charges_monthly_cents,
              deposit_cents, payments)
  on public.property_leases to authenticated;
grant delete on public.property_leases to authenticated;

-- The lease goes when the property is no longer said « Loué » (also land:
-- properties_occupancy clears the occupancy), and with the property deleted
-- (listing_delete_apply, the deletion of a draft, account_close).
create function public.properties_lease_clear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.property_leases where property_id = new.id;
  return new;
end;
$$;
create trigger properties_lease_clear
  after update on public.properties
  for each row when ((old.occupancy = 'loue' and new.occupancy is distinct from 'loue')
                     or (new.deleted_at is not null and old.deleted_at is null))
  execute function public.properties_lease_clear();
revoke execute on function public.properties_lease_clear() from public, anon, authenticated;

-- 4. ---------------------------------------------------------------------------
-- A published listing only (no row otherwise); the lease facts a buyer
-- reads, never the deposit, the payments nor the residence use.
create function public.public_listing_occupancy(p_listing_id uuid)
returns table (occupancy text, lease_kind text, rent_monthly_cents integer, end_date date)
language sql stable security definer set search_path = '' as $$
  select p.occupancy, pl.lease_kind, pl.rent_monthly_cents, pl.end_date
    from public.listings l
    join public.properties p on p.id = l.property_id
    left join public.property_leases pl on pl.property_id = p.id and p.occupancy = 'loue'
   where l.id = p_listing_id
     and l.status = 'published' and l.deleted_at is null and p.deleted_at is null;
$$;
revoke execute on function public.public_listing_occupancy(uuid) from public;
grant execute on function public.public_listing_occupancy(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Account: export (account_export of 20261202100000_property_notaries.sql,
-- with the leases of the properties: the only change)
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
                  where n.property_id in (select id from my_properties)),
    -- The lease of each property sold rented (DECISIONS.md 2026-12-05).
    'leases', (select coalesce(jsonb_agg(to_jsonb(pl) order by pl.created_at), '[]')
                 from public.property_leases pl
                where pl.property_id in (select id from my_properties)))
  from me where me.id is not null;
$$;
