-- « Espace vendeur à deux niveaux » (avenant n° 2, DECISIONS.md 2026-12-08):
-- « Mon espace vendeur » shows, for each property of the seller, its
-- documents missing and to refresh. What the tab « Documents » reads for one
-- property (diagnostic_requirements, document_analyses), read here for all of
-- them in one call each instead of one call per property.
--
-- Two thin wrappers, security INVOKER: they run with the session of the
-- caller and keep only the properties they own (owns_property, which reads
-- auth.uid()), before calling the functions of one property, which check it
-- again. An admin reads through the functions of one property (back office),
-- never through these. No table, no policy: nothing to grant on a table.

create function public.seller_diagnostic_requirements(p_properties uuid[])
returns table (property_id uuid, diagnostic public.document_type,
               requirement public.diagnostic_requirement,
               blocking_stage public.diagnostic_stage, validity_months smallint,
               part_of_ddt boolean, filed boolean, exempt boolean, filed_at timestamptz,
               expired boolean, satisfied boolean, rule_id uuid)
language sql stable security invoker set search_path = '' as $$
  -- Materialized: the properties of the caller are kept before any call
  -- (diagnostic_requirements raises on a property that is not theirs).
  with mine as materialized (
    select distinct p.id
      from unnest(p_properties) as p(id)
     where public.owns_property(p.id)
  )
  select mine.id, r.diagnostic, r.requirement, r.blocking_stage, r.validity_months,
         r.part_of_ddt, r.filed, r.exempt, r.filed_at, r.expired, r.satisfied, r.rule_id
    from mine
    cross join lateral public.diagnostic_requirements(mine.id) r;
$$;

create function public.seller_document_analyses(p_properties uuid[])
returns table (property_id uuid, document_id uuid, status text, error text,
               analyzed_at timestamptz, analysis jsonb, public_facts_approved_at timestamptz,
               retries_left int, waiting_since timestamptz)
language sql stable security invoker set search_path = '' as $$
  with mine as materialized (
    select distinct p.id
      from unnest(p_properties) as p(id)
     where public.owns_property(p.id)
  )
  select mine.id, a.document_id, a.status, a.error, a.analyzed_at, a.analysis,
         a.public_facts_approved_at, a.retries_left, a.waiting_since
    from mine
    cross join lateral public.document_analyses(mine.id) a;
$$;

revoke execute on function public.seller_diagnostic_requirements(uuid[]) from public, anon;
revoke execute on function public.seller_document_analyses(uuid[]) from public, anon;
grant execute on function public.seller_diagnostic_requirements(uuid[]) to authenticated;
grant execute on function public.seller_document_analyses(uuid[]) to authenticated;
