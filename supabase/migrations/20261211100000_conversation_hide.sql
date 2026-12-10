-- « Supprimer la conversation » for oneself (DECISIONS.md 2026-12-09, asked by
-- Cédric, decided with Younes): a participant of a listing conversation
-- removes it from their own list, so that their messages do not pile up. Not
-- a deletion:
-- - the other participant keeps the conversation and all its messages;
-- - the Leenkey team keeps reading everything (moderation, reports, disputes;
--   offers and visits are traced in the conversations): the admin views do
--   not read this table;
-- - the conversation comes back in the list of the person who hid it as soon
--   as a message arrives after the moment they hid it (a message of either
--   side, a visit invitation, an offer notice);
-- - hiding it marks its messages read for that person (conversation_mark_read,
--   whose trigger also reads their notifications of the conversation): no
--   unread mark nor notification left from a hidden conversation.
-- Not for the conversation with the adviser (kind 'advisor', one per property
-- of a paid plan): it is the channel of the adviser, never hidden.
--
-- 1. conversation_hides: one row per participant and conversation, the last
--    time they hid it. Read by its participant only (RLS), written only by
--    conversation_hide (no insert, update nor delete grant). Deleted with the
--    conversation.
-- 2. conversation_hide(conversation): for auth.uid() only (the team cannot
--    hide a conversation for someone else), a participant of a listing
--    conversation, from an active account; hides it again when it came back.
-- 3. conversation_summaries (20261126160000_withdrawal_choice.sql) leaves out
--    a conversation hidden by the account whose last message is not later
--    than the moment it was hidden: the only change. Every list and count of
--    the account reads it (messages, dashboards, contacts of a property).
--
-- No existing policy nor grant changes.

-- 1. ---------------------------------------------------------------------------
create table public.conversation_hides (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (conversation_id, profile_id)
);
create index conversation_hides_profile_idx on public.conversation_hides (profile_id);
create trigger conversation_hides_set_updated_at before update on public.conversation_hides
  for each row execute function public.set_updated_at();

comment on table public.conversation_hides is
  'A participant removed a listing conversation from their own list (DECISIONS.md 2026-12-09); it comes back with a message later than hidden_at.';

alter table public.conversation_hides enable row level security;

create policy conversation_hides_select_own on public.conversation_hides
  for select to authenticated
  using (profile_id = auth.uid());
revoke all on public.conversation_hides from anon, authenticated;
grant select on public.conversation_hides to authenticated;

-- 2. ---------------------------------------------------------------------------
create function public.conversation_hide(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.conversations;
begin
  if uid is null or not public.is_active_user() then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into c from public.conversations where id = p_conversation;
  -- Not a participant: as a conversation that does not exist.
  if c.id is null or (c.seller_id is distinct from uid and c.buyer_id is distinct from uid) then
    raise exception 'conversation not found' using errcode = '42501';
  end if;
  if c.kind <> 'listing' then
    raise exception 'conversation_hide: not a listing conversation' using errcode = '22023';
  end if;
  insert into public.conversation_hides (conversation_id, profile_id)
  values (c.id, uid)
  on conflict (conversation_id, profile_id) do update set hidden_at = now();
  -- Its messages read for the caller, as when they open it.
  perform public.conversation_mark_read(c.id);
end;
$$;
revoke execute on function public.conversation_hide(uuid) from public, anon;
grant execute on function public.conversation_hide(uuid) to authenticated;

-- 3. ---------------------------------------------------------------------------
-- As 20261126160000_withdrawal_choice.sql, with one condition more: not a
-- conversation the account hid, unless a message came after (DECISIONS.md
-- 2026-12-09).
create or replace function public.conversation_summaries(p_conversation_id uuid default null)
returns table (
  id uuid,
  kind public.conversation_kind,
  role text,
  property_id uuid,
  listing_id uuid,
  listing_slug text,
  listing_status public.listing_status,
  listing_title text,
  property_type public.property_type,
  rooms int,
  city text,
  cover_path text,
  counterpart_first_name text,
  buyer_financing_status public.financing_status,
  last_message_at timestamptz,
  last_message_body text,
  last_message_mine boolean,
  unread boolean,
  closed_at timestamptz,
  plan public.plan_code,
  advisor_ordered_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind,
         case when c.seller_id = auth.uid() then 'seller' else 'buyer' end,
         c.property_id, l.id, l.slug, l.status, l.title, p.type, p.rooms, p.city,
         case when c.seller_id = auth.uid() or l.status = 'published' then
           (select ph.storage_path from public.photos ph where ph.property_id = p.id and ph.is_cover)
         end,
         -- The advisor conversation: the team, no first name of an account.
         case when c.kind = 'listing' then other.first_name end,
         case when c.kind = 'listing' and c.seller_id = auth.uid() then
           coalesce((select bp.financing_status from public.buyer_profiles bp
                     where bp.profile_id = c.buyer_id), 'not_provided')
         end,
         c.last_message_at,
         last.body,
         last.sender_id = auth.uid(),
         last.sender_id <> auth.uid()
           and c.last_message_at > coalesce(
             case when c.seller_id = auth.uid() then c.seller_last_read_at else c.buyer_last_read_at end,
             '-infinity'::timestamptz),
         case when c.kind = 'advisor' and not public.advisor_right(c.property_id)
              then coalesce(c.closed_at, now()) else c.closed_at end,
         -- The plan of the property, said by the header of the adviser.
         case when c.kind = 'advisor' then public.property_current_plan(c.property_id) end,
         -- The order of a plan whose adviser waits for the end of the withdrawal
         -- (no immediate start, SPEC 11): the header says from when. An upgrade
         -- keeps the adviser of the plan it replaced.
         case when c.kind = 'advisor' then public.advisor_ordered_at(c.property_id) end
  from public.conversations c
  join public.properties p on p.id = c.property_id
  -- The listing of the conversation; for the adviser, the listing of the property.
  left join public.listings l
    on l.id = coalesce(c.listing_id,
                       (select l2.id from public.listings l2
                         where l2.property_id = c.property_id and l2.deleted_at is null
                         order by l2.created_at desc limit 1))
  left join public.profiles other
    on other.id = case when c.seller_id = auth.uid() then c.buyer_id else c.seller_id end
  join lateral (select m.body, m.sender_id from public.messages m
                where m.conversation_id = c.id
                order by m.created_at desc, m.id desc limit 1) last on true
  where (c.kind = 'listing' and (c.seller_id = auth.uid() or c.buyer_id = auth.uid())
         or c.kind = 'advisor' and c.seller_id = auth.uid() and p.deleted_at is null)
    and (p_conversation_id is null or c.id = p_conversation_id)
    -- Hidden by the account (DECISIONS.md 2026-12-09), unless written to since.
    and not exists (select 1 from public.conversation_hides h
                     where h.conversation_id = c.id and h.profile_id = auth.uid()
                       and h.hidden_at >= c.last_message_at)
  -- The adviser first (SPEC 8.6: pinned at the top of the seller's list).
  order by c.kind = 'advisor' desc, c.last_message_at desc, c.id;
$$;
