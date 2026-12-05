-- The dispute in the co-ownership on the technical sheet of a visit
-- (Cédric, 2026-12-05; DECISIONS.md 2026-12-05): never on the listing, but
-- on the sheet the buyer of a booked visit receives, and for the replies the
-- seller sends to buyers (assistant of the seller, with its own session).
--
-- The sheet is drawn from the public listing, which does not give it: this
-- function gives it for one visit, confirmed or done, to its buyer, to the
-- seller of the property and to the team; null for anyone else (as for a
-- property outside a co-ownership, or a seller who has not answered). The
-- same rows as the sheet itself (visitForSheet, sheetAvailable).
-- No policy nor grant changes but the execution of this function.

create function public.visit_coownership_dispute(p_visit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.coownership_dispute
    from public.visits v
    join public.properties p on p.id = v.property_id
   where v.id = p_visit
     and v.status in ('confirmed', 'done')
     and p.deleted_at is null
     and p.is_coownership
     and (v.buyer_id = auth.uid() or p.owner_id = auth.uid() or public.is_admin());
$$;

revoke execute on function public.visit_coownership_dispute(uuid) from public, anon;
grant execute on function public.visit_coownership_dispute(uuid) to authenticated;
