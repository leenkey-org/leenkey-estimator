-- The rules of the diagnostics as data, versioned (Cédric, 2026-11-27,
-- DECISIONS.md; SPEC-V2 sections 4, 8.3, 11 bis, 14, 15), and the first
-- rules written with them:
--   « DPE dès la mise en ligne ou DDT si effectué » : to send a listing for
--   review, the report of the DPE is deposited (a document of type 'dpe', or
--   a DDT whose `covers` holds 'dpe'), besides the DPE typed at step 2
--   (property_dpe_issue, unchanged); a property not subject to the DPE is
--   « Non concerné ».
--   « DDT obligatoire avant la première visite » : every diagnostic of the
--   DDT the property is concerned with is there (its report, a DDT that
--   covers it, or « Non concerné ») before a slot is opened, a buyer is
--   invited or a visit is booked.
-- The same for the three plans: no rule reads a plan.
--
-- 1. Two enums: diagnostic_requirement (required, optional, not_applicable)
--    and diagnostic_stage (none, publication, first_visit, offer,
--    agreement: the stages of the sale, in their order).
-- 2. diagnostics: the reference, one row per type of document of the sale
--    file (never the DDT itself, the file that holds several of them).
--    Its code is the value of document_type the document is filed under: a
--    new diagnostic still needs a value of the enum, hence a migration
--    (phase 2, BACKLOG-V3). `exemptible`: may be « Non concerné »; a trigger
--    on document_exemptions refuses any other type, whoever writes, and only
--    an exemptible type is read as « Non concerné ».
-- 3. diagnostic_rules: per diagnostic, versions never changed in place. A
--    version says, for the properties it applies to (fixed fields of
--    properties: their type, co-ownership, class and kind of the DPE,
--    exemption, year of construction), whether the diagnostic is required,
--    optional or not applicable; at which stage a required one blocks; its
--    validity. A new version closes the one in force at its date
--    (`effective_to`), the history stays; one starting later is
--    « programmée ». Written by the team only, through
--    diagnostic_rule_set and diagnostic_rule_cancel (audit_log).
-- 4. diagnostic_requirements(property, at): per diagnostic, what the rules
--    in force at `at` ask of the property and whether it is there; read at
--    the time asked, so that a change of rules re-reads every file without
--    touching it (documents, analyses and « Non concerné » unchanged).
--    diagnostic_blocking(property, stage, at): what holds that stage back.
-- 5. The checks at the transitions: listing_submit (publication; the only
--    function that sends a listing for review), visit_slot_add,
--    visit_invite, visit_open_slots and visit_book (first_visit, while no
--    visit of the property is booked or done: once one is, the next slots
--    stay possible). A listing already sent, online, paused or suspended
--    keeps its status: no rule is read to take a listing off, to cancel or
--    to remind a visit (listing_publish, listing_resume, listing_unsuspend
--    read none). Refused with SQLSTATE LKD01 (publication) or LKD02 (first
--    visit), the missing diagnostics in DETAIL (« dpe,amiante ») for the
--    seller, never for a buyer (visit_open_slots, visit_book).
-- 6. diagnostic_rule_impact: what a version would change, read-only, for
--    the « Impact » of /admin/diagnostics.
-- The first rows: the behaviour of 2026-11-26 (lib/config/documents.ts of
-- that day, the checklist of the sale file), from the origin, and the rule
-- of Cédric from this migration on. Besides the trigger on
-- document_exemptions, nothing else changes: no policy of an
-- existing table, the signatures of the functions replaced are kept.

-- 1. ---------------------------------------------------------------------------
create type public.diagnostic_requirement as enum ('required', 'optional', 'not_applicable');
create type public.diagnostic_stage as enum ('none', 'publication', 'first_visit', 'offer', 'agreement');

-- 2. ---------------------------------------------------------------------------
create table public.diagnostics (
  code public.document_type primary key check (code <> 'ddt'),
  label text not null check (char_length(btrim(label)) between 2 and 120),
  description text not null check (char_length(btrim(description)) between 3 and 400),
  -- What a DDT may hold (the list of the constraint documents_covers).
  part_of_ddt boolean not null,
  -- May be « Non concerné » (document_exemptions): the list of
  -- EXEMPTIBLE_DOCUMENTS (lib/config/documents.ts), now kept here and
  -- enforced by document_exemptions_exemptible.
  exemptible boolean not null default false,
  position smallint not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint diagnostics_part_of_ddt check (
    part_of_ddt = (code = any (array['dpe', 'amiante', 'plomb', 'electricite', 'gaz', 'termites',
                                     'erp', 'assainissement', 'carrez']::public.document_type[])))
);
create trigger diagnostics_set_updated_at before update on public.diagnostics
  for each row execute function public.set_updated_at();

-- 3. ---------------------------------------------------------------------------
create table public.diagnostic_rules (
  id uuid primary key default gen_random_uuid(),
  diagnostic public.document_type not null references public.diagnostics(code),
  -- The types of property the diagnostic is read for (a property without a
  -- type reads as « autre »); for any other: not applicable.
  property_types public.property_type[] not null check (cardinality(property_types) > 0),
  -- The conditions, each null for « whatever »: all met, `requirement`;
  -- one not met, `otherwise`.
  coownership boolean,
  dpe_classes text[] check (dpe_classes is null
                            or (cardinality(dpe_classes) > 0
                                and dpe_classes <@ array['A', 'B', 'C', 'D', 'E', 'F', 'G'])),
  dpe_kinds text[] check (dpe_kinds is null
                          or (cardinality(dpe_kinds) > 0
                              and dpe_kinds <@ array['logement', 'tertiaire'])),
  dpe_exempt boolean,
  -- Built before this year / from this year (properties.build_year; a
  -- property without a year meets neither).
  built_before smallint check (built_before between 1800 and 2100),
  built_from smallint check (built_from between 1800 and 2100),
  requirement public.diagnostic_requirement not null,
  otherwise public.diagnostic_requirement not null default 'not_applicable',
  -- The first stage it holds back while required and not there; the later
  -- ones too.
  blocking_stage public.diagnostic_stage not null default 'none',
  -- Its validity from its deposit, in months (null: no expiry). Shown, never
  -- blocking in phase 1 (Leenkey never says a diagnostic is valid).
  validity_months smallint check (validity_months between 1 and 600),
  effective_from timestamptz not null,
  effective_to timestamptz,
  author_id uuid references public.profiles(id) on delete set null,
  note text check (note is null or char_length(btrim(note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  constraint diagnostic_rules_period check (effective_to is null or effective_to > effective_from),
  constraint diagnostic_rules_years check (built_before is null or built_from is null
                                           or built_from < built_before),
  constraint diagnostic_rules_blocking check (blocking_stage = 'none'
                                              or 'required' in (requirement, otherwise))
);
create index diagnostic_rules_in_force on public.diagnostic_rules (diagnostic, effective_from desc);
create trigger diagnostic_rules_set_updated_at before update on public.diagnostic_rules
  for each row execute function public.set_updated_at();

-- A version is never changed: only its end is set, once, while it is in
-- force or to come; one that has not started yet may be removed (it never
-- applied). Whoever writes, functions included.
create function public.diagnostic_rules_keep() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.effective_from < now() then
      raise exception 'a version in force or past is kept' using errcode = '42501';
    end if;
    return old;
  end if;
  -- Its author removed (on delete set null) is the one other change allowed.
  if (to_jsonb(new) - 'effective_to' - 'updated_at' - 'author_id')
       <> (to_jsonb(old) - 'effective_to' - 'updated_at' - 'author_id')
     or (new.author_id is distinct from old.author_id and new.author_id is not null) then
    raise exception 'a version is never changed: write a new one' using errcode = '42501';
  end if;
  if new.effective_to is distinct from old.effective_to
     and (coalesce(old.effective_to, 'infinity') < now() or new.effective_to < now()) then
    raise exception 'the end of a version is today or later' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger diagnostic_rules_keep before update or delete on public.diagnostic_rules
  for each row execute function public.diagnostic_rules_keep();

alter table public.diagnostics enable row level security;
alter table public.diagnostic_rules enable row level security;
-- The reference: read by any signed-in user (its labels); the rules: by the
-- team. A seller reads what the rules ask of their property through
-- diagnostic_requirements. No client writes either table.
create policy diagnostics_select on public.diagnostics for select to authenticated using (true);
create policy diagnostic_rules_select_admin on public.diagnostic_rules for select to authenticated
  using (public.is_admin());
revoke all on public.diagnostics, public.diagnostic_rules from anon, authenticated;
grant select on public.diagnostics, public.diagnostic_rules to authenticated;

-- The reference: every type of the sale file, in the order of the checklist.
insert into public.diagnostics (code, label, description, part_of_ddt, position) values
  ('titre_propriete', 'Titre de propriété', 'L''acte qui prouve que vous êtes propriétaire du bien.', false, 1),
  ('dpe', 'DPE', 'Le diagnostic de performance énergétique : la consommation d''énergie et les émissions du bien.', true, 2),
  ('amiante', 'Diagnostic amiante', 'La présence d''amiante dans les matériaux du bien.', true, 3),
  ('plomb', 'Diagnostic plomb', 'Le constat de risque d''exposition au plomb (CREP).', true, 4),
  ('electricite', 'Diagnostic électricité', 'L''état de l''installation intérieure d''électricité.', true, 5),
  ('gaz', 'Diagnostic gaz', 'L''état de l''installation intérieure de gaz.', true, 6),
  ('termites', 'État relatif aux termites', 'La présence de termites, dans les zones où un arrêté le prévoit.', true, 7),
  ('erp', 'État des risques (ERP)', 'Les risques naturels, miniers, technologiques, sismiques et de pollution des sols du lieu.', true, 8),
  ('assainissement', 'Diagnostic assainissement', 'Le contrôle de l''installation d''assainissement non collectif.', true, 9),
  ('carrez', 'Mesurage loi Carrez', 'La surface privative d''un lot de copropriété.', true, 10),
  ('audit_energetique', 'Audit énergétique', 'Les travaux proposés pour améliorer la performance énergétique du bien.', false, 11),
  ('certificat_urbanisme', 'Certificat d''urbanisme ou bornage', 'Les règles d''urbanisme du terrain, ou ses limites.', false, 12),
  ('taxe_fonciere', 'Taxe foncière', 'Le dernier avis de taxe foncière.', false, 13),
  ('facture_travaux', 'Factures et justificatifs de travaux', 'Les factures et garanties des travaux réalisés.', false, 14),
  ('reglement_copro', 'Règlement de copropriété et état descriptif de division', 'Les règles de la copropriété et la description des lots.', false, 15),
  ('pv_ag', 'PV des assemblées générales des 3 dernières années', 'Les décisions de la copropriété des trois dernières années.', false, 16),
  ('fiche_synthetique', 'Fiche synthétique de copropriété', 'La fiche du syndic qui résume la copropriété.', false, 17),
  ('carnet_entretien', 'Carnet d''entretien', 'Le suivi de l''entretien de l''immeuble.', false, 18),
  ('plan_pluriannuel_travaux', 'Plan pluriannuel de travaux', 'Les travaux prévus par la copropriété, s''il existe.', false, 19),
  ('appel_charges', 'Informations financières et charges de copropriété', 'Les charges et la situation financière de la copropriété.', false, 20),
  ('pre_etat_date', 'Pré-état daté', 'La situation financière du lot, avant le compromis.', false, 21),
  ('etat_date', 'État daté fourni par le syndic', 'La situation financière du lot remise par le syndic, avant l''acte.', false, 22),
  ('autre', 'Documents complémentaires', 'Ce que le notaire demande en plus.', false, 23);
update public.diagnostics set exemptible = true
 where code in ('amiante', 'plomb', 'electricite', 'gaz', 'termites', 'assainissement', 'carrez',
                'audit_energetique', 'pv_ag', 'reglement_copro', 'appel_charges',
                'carnet_entretien', 'fiche_synthetique', 'plan_pluriannuel_travaux',
                'pre_etat_date', 'etat_date', 'facture_travaux', 'certificat_urbanisme');

-- « Non concerné » only for a type that may be (a DPE, an ERP, a title deed
-- never are: the DPE of a property not subject to it is said at step 2).
-- Enforced in the base, whoever writes; the rows already there are left as
-- they are (none of another type: the application only ever wrote these).
create function public.document_exemptions_exemptible() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.diagnostics g where g.code = new.type and g.exemptible) then
    raise exception 'this document cannot be « Non concerné »' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger document_exemptions_exemptible before insert or update of type
  on public.document_exemptions for each row execute function public.document_exemptions_exemptible();

-- The rules of 2026-11-26, from the origin (lib/config/documents.ts:
-- PROPERTY_DOCUMENTS, CO_OWNERSHIP_DOCUMENTS, energyAuditAsked,
-- offeredDocuments, DOCUMENT_VALIDITY_MONTHS). Required for the types
-- listed, not applicable for any other; the documents of a co-ownership and
-- the Carrez measurement for a property in one; the energy audit required
-- for a house or another building outside a co-ownership, not exempt, whose
-- DPE of a home is in class E, F or G, optional for any other building;
-- « Documents complémentaires » optional everywhere. Nothing blocks.
insert into public.diagnostic_rules (diagnostic, property_types, coownership, dpe_classes, dpe_kinds,
                                     dpe_exempt, requirement, otherwise, validity_months,
                                     effective_from, note)
select v.code::public.document_type, v.types::public.property_type[], v.coownership,
       v.classes::text[], v.kinds::text[], v.exempt, v.requirement::public.diagnostic_requirement,
       coalesce(v.otherwise, 'not_applicable')::public.diagnostic_requirement, v.months,
       '-infinity', 'Règle d''origine : la liste du dossier de vente au 26 novembre 2026.'
  from (values
    ('titre_propriete', '{appartement,maison,terrain,autre}', null::boolean, null, null, null::boolean, 'required', null, null::smallint),
    ('dpe', '{appartement,maison,autre}', null, null, null, null, 'required', null, 120),
    ('amiante', '{appartement,maison,autre}', null, null, null, null, 'required', null, null),
    ('plomb', '{appartement,maison,autre}', null, null, null, null, 'required', null, 12),
    ('electricite', '{appartement,maison,autre}', null, null, null, null, 'required', null, 36),
    ('gaz', '{appartement,maison,autre}', null, null, null, null, 'required', null, 36),
    ('termites', '{appartement,maison,autre}', null, null, null, null, 'required', null, 6),
    ('erp', '{appartement,maison,terrain,autre}', null, null, null, null, 'required', null, 6),
    ('assainissement', '{maison,autre}', null, null, null, null, 'required', null, 36),
    ('carrez', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('audit_energetique', '{appartement,maison,autre}', false, '{E,F,G}', '{logement}', false, 'required', 'optional', null),
    ('certificat_urbanisme', '{terrain}', null, null, null, null, 'required', null, null),
    ('taxe_fonciere', '{appartement,maison,terrain,autre}', null, null, null, null, 'required', null, null),
    ('facture_travaux', '{appartement,maison,autre}', null, null, null, null, 'required', null, null),
    ('reglement_copro', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('pv_ag', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('fiche_synthetique', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('carnet_entretien', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('plan_pluriannuel_travaux', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('appel_charges', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('pre_etat_date', '{appartement,maison,autre}', true, null, null, null, 'required', null, 1),
    ('etat_date', '{appartement,maison,autre}', true, null, null, null, 'required', null, null),
    ('autre', '{appartement,maison,terrain,autre}', null, null, null, null, 'optional', 'optional', null)
  ) as v(code, types, coownership, classes, kinds, exempt, requirement, otherwise, months);

-- The rule of Cédric (2026-11-27), from this migration on: the DPE blocks
-- the sending for review, the other diagnostics of the DDT the first visit.
-- Same conditions and validity as before; the version of the origin ends
-- here (history kept).
with closed as (
  update public.diagnostic_rules r
     set effective_to = now()
   where r.diagnostic in ('dpe', 'amiante', 'plomb', 'electricite', 'gaz', 'termites', 'erp',
                          'assainissement', 'carrez')
  returning r.*
)
insert into public.diagnostic_rules (diagnostic, property_types, coownership, dpe_classes, dpe_kinds,
                                     dpe_exempt, built_before, built_from, requirement, otherwise,
                                     blocking_stage, validity_months, effective_from, note)
select c.diagnostic, c.property_types, c.coownership, c.dpe_classes, c.dpe_kinds, c.dpe_exempt,
       c.built_before, c.built_from, c.requirement, c.otherwise,
       case when c.diagnostic = 'dpe' then 'publication' else 'first_visit' end::public.diagnostic_stage,
       c.validity_months, now(),
       case when c.diagnostic = 'dpe'
            then 'Cédric, 27 novembre 2026 : « DPE dès la mise en ligne ou DDT si effectué ».'
            else 'Cédric, 27 novembre 2026 : « DDT obligatoire avant la première visite ».' end
  from closed c;

-- 4. ---------------------------------------------------------------------------
-- What a version asks of a property.
create function public.diagnostic_rule_requirement(r public.diagnostic_rules, p public.properties)
returns public.diagnostic_requirement
language sql immutable set search_path = '' as $$
  select case
    when not (coalesce(p.type, 'autre') = any (r.property_types)) then 'not_applicable'
    -- A property without a type yet has no DPE to read: a condition on its
    -- DPE is not met (the energy audit of a draft without a type stays
    -- optional, as on 2026-11-26).
    when (r.coownership is null or p.is_coownership = r.coownership)
     and (r.dpe_exempt is null or (p.type is not null and p.dpe_exempt = r.dpe_exempt))
     and (r.dpe_classes is null or (p.type is not null and p.dpe_class = any (r.dpe_classes)))
     and (r.dpe_kinds is null or (p.type is not null and p.dpe_kind = any (r.dpe_kinds)))
     and (r.built_before is null or p.build_year < r.built_before)
     and (r.built_from is null or p.build_year >= r.built_from) then r.requirement
    else r.otherwise
  end::public.diagnostic_requirement;
$$;

-- Since when a diagnostic is there on a property at `at` (its most recent
-- deposit: its own document, or a DDT that covers it), null when it is not.
create function public.diagnostic_filed_at(p_property uuid, p_code public.document_type,
                                           p_part_of_ddt boolean, p_at timestamptz)
returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(d.created_at) from public.documents d
   where d.property_id = p_property and d.created_at <= p_at
     and (d.deleted_at is null or d.deleted_at > p_at)
     and (d.type = p_code or (p_part_of_ddt and d.type = 'ddt' and p_code = any (d.covers)));
$$;

-- « Non concerné »: said by the seller (document_exemptions), or, for the
-- DPE, a property not subject to it (L1-65, its reason).
create function public.diagnostic_exempted(p public.properties, p_code public.document_type,
                                           p_at timestamptz)
returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_code = 'dpe' and p.dpe_exempt)
      or exists (select 1 from public.document_exemptions e
                   join public.diagnostics g on g.code = e.type and g.exemptible
                  where e.property_id = p.id and e.type = p_code and e.created_at <= p_at);
$$;

-- The core, without a check of the caller: read by the functions below and
-- by the checks of the transitions. The characteristics of the property and
-- what a DDT covers are read as they are now; the documents, the rules and
-- the « Non concerné » as they were at `at`.
create function public.diagnostic_requirements_of(p_property uuid, p_at timestamptz)
returns table (diagnostic public.document_type, requirement public.diagnostic_requirement,
               blocking_stage public.diagnostic_stage, validity_months smallint,
               part_of_ddt boolean, filed boolean, exempt boolean, filed_at timestamptz,
               expired boolean, satisfied boolean, rule_id uuid)
language sql stable security definer set search_path = '' as $$
  with prop as (select pp as p from public.properties pp where pp.id = p_property),
  lines as (
    select g.code, g.part_of_ddt, g.position, r.rule,
           case when (r.rule).id is null then 'not_applicable'::public.diagnostic_requirement
                else public.diagnostic_rule_requirement(r.rule, prop.p) end as requirement,
           public.diagnostic_filed_at(p_property, g.code, g.part_of_ddt, p_at) as filed_at,
           public.diagnostic_exempted(prop.p, g.code, p_at) as exempt
      from public.diagnostics g
      cross join prop
      left join lateral (
        select x as rule from public.diagnostic_rules x
         where x.diagnostic = g.code and x.effective_from <= p_at
           and (x.effective_to is null or x.effective_to > p_at)
         order by x.effective_from desc limit 1) r on true
  )
  select lines.code, lines.requirement,
         case when lines.requirement = 'required' then (lines.rule).blocking_stage
              else 'none'::public.diagnostic_stage end,
         (lines.rule).validity_months, lines.part_of_ddt,
         lines.filed_at is not null, lines.exempt, lines.filed_at,
         lines.filed_at is not null and (lines.rule).validity_months is not null
           and lines.filed_at + make_interval(months => (lines.rule).validity_months) < p_at,
         lines.requirement <> 'required' or lines.filed_at is not null or lines.exempt,
         (lines.rule).id
    from lines
   order by lines.position;
$$;

-- What holds `p_stage` back: the diagnostics required, not there, that block
-- at that stage or an earlier one.
create function public.diagnostic_blocking_of(p_property uuid, p_stage public.diagnostic_stage,
                                              p_at timestamptz)
returns table (diagnostic public.document_type, blocking_stage public.diagnostic_stage)
language sql stable security definer set search_path = '' as $$
  select r.diagnostic, r.blocking_stage
    from public.diagnostic_requirements_of(p_property, p_at) r
   where p_stage <> 'none' and r.requirement = 'required' and not r.satisfied
     and r.blocking_stage <> 'none' and r.blocking_stage <= p_stage;
$$;

-- The seller of the property and the team read them.
create function public.diagnostic_requirements(p_property uuid, p_at timestamptz default now())
returns table (diagnostic public.document_type, requirement public.diagnostic_requirement,
               blocking_stage public.diagnostic_stage, validity_months smallint,
               part_of_ddt boolean, filed boolean, exempt boolean, filed_at timestamptz,
               expired boolean, satisfied boolean, rule_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.owns_property(p_property) or public.is_admin()) then
    raise exception 'not a property of yours' using errcode = '42501';
  end if;
  return query select * from public.diagnostic_requirements_of(p_property, coalesce(p_at, now()));
end;
$$;

create function public.diagnostic_blocking(p_property uuid, p_stage public.diagnostic_stage,
                                           p_at timestamptz default now())
returns table (diagnostic public.document_type, blocking_stage public.diagnostic_stage)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.owns_property(p_property) or public.is_admin()) then
    raise exception 'not a property of yours' using errcode = '42501';
  end if;
  return query select * from public.diagnostic_blocking_of(p_property, p_stage, coalesce(p_at, now()));
end;
$$;

-- 5. ---------------------------------------------------------------------------
-- Refuses a transition while diagnostics hold its stage back: LKD01 for the
-- sending for review, LKD02 for the first visit, LKD03 and LKD04 for the
-- offer and the agreement (no transition asks for them in phase 1); the
-- codes missing, in the order of the reference, in DETAIL for the seller
-- (p_tell), never for a buyer: what the file of a seller lacks is theirs.
create function public.diagnostics_require(p_property uuid, p_stage public.diagnostic_stage,
                                           p_tell boolean default true)
returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_missing text;
begin
  select string_agg(b.diagnostic::text, ',' order by g.position) into v_missing
    from public.diagnostic_blocking_of(p_property, p_stage, now()) b
    join public.diagnostics g on g.code = b.diagnostic;
  if v_missing is not null then
    raise exception 'diagnostics missing for %', p_stage
      using errcode = case p_stage when 'publication' then 'LKD01' when 'first_visit' then 'LKD02'
                                   when 'offer' then 'LKD03' else 'LKD04' end,
            detail = case when p_tell then v_missing else '' end;
  end if;
end;
$$;

-- The first visit is to come while no visit of the property is booked or
-- done (a cancelled one does not count).
create function public.property_first_visit_pending(p_property uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.visits v
                      where v.property_id = p_property and v.status in ('confirmed', 'done'));
$$;

-- listing_submit of L1-65 (20261109180000_dpe_publication.sql), with the
-- diagnostics of the publication: the only change.
create or replace function public.listing_submit(p_listing_id uuid, p_review jsonb default null)
returns public.listing_status
language plpgsql security definer set search_path = '' as $$
declare
  l public.listings := public.listing_for_seller(p_listing_id);
  prop public.properties;
  v_issue text;
begin
  if l.status not in ('draft', 'rejected') then
    perform public.listing_bad_transition(l.status, 'submit');
  end if;
  -- Locked against a change of the property at the same moment: it waits for
  -- this sending, then properties_keep_complete sees the listing pending.
  select * into prop from public.properties where id = l.property_id for share;
  if prop.type is null or prop.surface_m2 is null or prop.rooms is null then
    raise exception 'the property is incomplete: type, surface and rooms are required'
      using errcode = '22023';
  end if;
  v_issue := public.property_dpe_issue(prop);
  if v_issue is not null then
    raise exception 'dpe: %', v_issue using errcode = '22023';
  end if;
  perform public.diagnostics_require(prop.id, 'publication');
  update public.listings
     set status = 'pending', submitted_at = now(), rejection_reason = null, review = p_review
   where id = l.id;
  return 'pending';
end;
$$;

-- visit_slot_add of L3-03 (20261121140000_visit_feedback.sql), with the
-- diagnostics of the first visit: the only change.
create or replace function public.visit_slot_add(p_property uuid, p_starts_at timestamptz, p_minutes int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_end timestamptz := p_starts_at + make_interval(mins => p_minutes);
begin
  if not public.is_active_user() or not public.property_is_editable(p_property) then
    raise exception 'not a property of yours' using errcode = '42501';
  end if;
  if not public.property_visitable(p_property) then
    raise exception 'the listing is not online' using errcode = '22023';
  end if;
  if public.property_first_visit_pending(p_property) then
    perform public.diagnostics_require(p_property, 'first_visit');
  end if;
  if p_minutes not in (30, 45, 60) then
    raise exception 'a slot lasts 30, 45 or 60 minutes' using errcode = '22023';
  end if;
  if p_starts_at < now() + interval '1 hour' or p_starts_at > now() + interval '90 days' then
    raise exception 'a slot starts between in one hour and in 90 days' using errcode = '22023';
  end if;
  -- One check at a time per property: two slots added together never overlap.
  perform 1 from public.properties where id = p_property for update;
  if exists (select 1 from public.visit_slots s
              where s.property_id = p_property and s.removed_at is null
                and tstzrange(s.starts_at, s.ends_at) && tstzrange(p_starts_at, v_end)) then
    raise exception 'the slot overlaps another one' using errcode = '23P01';
  end if;
  insert into public.visit_slots (property_id, starts_at, ends_at)
  values (p_property, p_starts_at, v_end)
  returning id into v_id;
  perform public.sale_emit_event(p_property, 'visit_slot.created');
  return v_id;
end;
$$;

-- visit_invite of L3-02 (20261118100000_visit_flow.sql), with the
-- diagnostics of the first visit: the only change.
create or replace function public.visit_invite(p_property uuid, p_buyer uuid)
returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires timestamptz := now() + interval '7 days';
  i public.visit_invitations;
begin
  if not public.is_active_user() or not public.property_is_editable(p_property) then
    raise exception 'not a property of yours' using errcode = '42501';
  end if;
  if not public.property_visitable(p_property) then
    raise exception 'the listing is not online' using errcode = '22023';
  end if;
  if public.property_first_visit_pending(p_property) then
    perform public.diagnostics_require(p_property, 'first_visit');
  end if;
  if not public.buyer_can_be_invited(p_property, p_buyer) then
    raise exception 'this buyer has no relation with the property' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.visit_slots s
     where s.property_id = p_property and s.removed_at is null
       and s.starts_at > now() + interval '2 hours'
       and (select count(*) from public.visits v
             where v.slot_id = s.id and v.status = 'confirmed') < s.capacity) then
    raise exception 'no free slot to offer' using errcode = '22023';
  end if;
  select * into i from public.visit_invitations vi
   where vi.property_id = p_property and vi.buyer_id = p_buyer for update;
  if found and i.expires_at > v_expires - interval '10 minutes' then
    return query select i.token, i.expires_at;
    return;
  end if;
  insert into public.visit_invitations as vi (property_id, buyer_id, token, expires_at)
  values (p_property, p_buyer, v_token, v_expires)
  on conflict (property_id, buyer_id)
    do update set token = excluded.token, expires_at = excluded.expires_at;
  return query select v_token, v_expires;
end;
$$;

-- visit_open_slots of L3-01 (20261117120000_visits.sql), with the
-- diagnostics of the first visit: an invitation made before the rule, or
-- whose seller removed a diagnostic since, offers no slot until it is
-- there. The only change.
create or replace function public.visit_open_slots(p_token text)
returns table (slot_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  i public.visit_invitations := public.visit_invitation_of(p_token);
begin
  if i.id is null or not public.is_active_user() then
    raise exception 'invitation not found or expired' using errcode = '42501';
  end if;
  if not public.property_visitable(i.property_id) then
    raise exception 'the listing is not online' using errcode = '22023';
  end if;
  if public.property_first_visit_pending(i.property_id) then
    perform public.diagnostics_require(i.property_id, 'first_visit', false);
  end if;
  -- Booked 2 hours before at the latest: the buyer can still cancel it then (SPEC 14).
  return query
    select s.id, s.starts_at, s.ends_at
      from public.visit_slots s
     where s.property_id = i.property_id and s.removed_at is null
       and s.starts_at > now() + interval '2 hours'
       and (select count(*) from public.visits v
             where v.slot_id = s.id and v.status = 'confirmed') < s.capacity
     order by s.starts_at;
end;
$$;

-- visit_book of 20261123130000_identity_documents.sql, with the diagnostics
-- of the first visit, asked before the identity document of the buyer:
-- nothing is asked of a buyer who could not book. The only change.
create or replace function public.visit_book(p_token text, p_slot uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.visit_invitations := public.visit_invitation_of(p_token);
  s public.visit_slots;
  v_id uuid;
begin
  if i.id is null or not public.is_active_user() then
    raise exception 'invitation not found or expired' using errcode = '42501';
  end if;
  if public.property_first_visit_pending(i.property_id) then
    perform public.diagnostics_require(i.property_id, 'first_visit', false);
  end if;
  -- An identity document deposited, checked or not: the delay of the team
  -- never blocks a visit.
  if public.identity_status_of(i.buyer_id) = 'not_provided' then
    raise exception 'the identity document is missing' using errcode = '55000';
  end if;
  -- One booking at a time per invitation: one visit to come per property.
  perform 1 from public.visit_invitations where id = i.id for update;
  select * into s from public.visit_slots
   where id = p_slot and property_id = i.property_id and removed_at is null for update;
  if not found then
    raise exception 'not a slot of this property' using errcode = '22023';
  end if;
  if s.starts_at <= now() + interval '2 hours' then
    raise exception 'too late to book this slot' using errcode = '22023';
  end if;
  if not public.property_visitable(i.property_id) then
    raise exception 'the listing is not online' using errcode = '22023';
  end if;
  if (select count(*) from public.visits v where v.slot_id = s.id and v.status = 'confirmed') >= s.capacity then
    raise exception 'this slot is full' using errcode = '23P01';
  end if;
  if exists (select 1 from public.visits v join public.visit_slots vs on vs.id = v.slot_id
              where v.property_id = i.property_id and v.buyer_id = i.buyer_id
                and v.status = 'confirmed' and vs.starts_at > now()) then
    raise exception 'a visit of this property is already booked' using errcode = '23505';
  end if;
  insert into public.visits (slot_id, property_id, buyer_id)
  values (s.id, i.property_id, i.buyer_id)
  returning id into v_id;
  return v_id;
end;
$$;

-- 6. ---------------------------------------------------------------------------
-- A version as the team writes it, checked: from now on (a date of the
-- past is refused), a stage only for a requirement that can block.
create function public.diagnostic_rule_draft(
  p_diagnostic public.document_type, p_property_types public.property_type[],
  p_requirement public.diagnostic_requirement, p_from timestamptz,
  p_coownership boolean default null, p_dpe_classes text[] default null,
  p_dpe_kinds text[] default null, p_dpe_exempt boolean default null,
  p_built_before int default null, p_built_from int default null,
  p_otherwise public.diagnostic_requirement default null,
  p_blocking_stage public.diagnostic_stage default null,
  p_validity_months int default null, p_note text default null)
returns public.diagnostic_rules
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.diagnostic_rules;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.diagnostics where code = p_diagnostic) then
    raise exception 'not a diagnostic' using errcode = '22023';
  end if;
  -- The start is always said: now (« Tout de suite », sent as the time of
  -- the server, a few minutes of tolerance) or a later instant; never null.
  if p_from is null then
    raise exception 'a version says when it starts' using errcode = '22023';
  end if;
  if p_from < now() - interval '5 minutes' then
    raise exception 'a version starts today or later' using errcode = '22023';
  end if;
  r.id := gen_random_uuid();
  r.diagnostic := p_diagnostic;
  r.property_types := array(select distinct t from unnest(p_property_types) t where t is not null order by t);
  r.coownership := p_coownership;
  r.dpe_classes := nullif(array(select distinct c from unnest(p_dpe_classes) c where c is not null order by c), '{}');
  r.dpe_kinds := nullif(array(select distinct k from unnest(p_dpe_kinds) k where k is not null order by k), '{}');
  r.dpe_exempt := p_dpe_exempt;
  r.built_before := p_built_before;
  r.built_from := p_built_from;
  r.requirement := p_requirement;
  r.otherwise := coalesce(p_otherwise, 'not_applicable');
  r.blocking_stage := coalesce(p_blocking_stage, 'none');
  r.validity_months := p_validity_months;
  r.effective_from := greatest(p_from, now());
  r.note := nullif(btrim(p_note), '');
  r.author_id := auth.uid();
  r.created_at := now();
  if p_requirement is null then
    raise exception 'a version says whether the diagnostic is required' using errcode = '22023';
  end if;
  if r.property_types is null or cardinality(r.property_types) = 0 then
    raise exception 'a version applies to one type of property at least' using errcode = '22023';
  end if;
  if r.blocking_stage <> 'none' and 'required' not in (r.requirement, r.otherwise) then
    raise exception 'only a required diagnostic blocks' using errcode = '22023';
  end if;
  return r;
end;
$$;

-- « Impact »: of the properties not removed, how many would read another
-- requirement for this diagnostic from `p_from`, and how many would be held
-- back at their next transition (the sending for review for a listing not
-- sent; the first visit for a property sent whose first visit is to come;
-- nothing is enforced at the offer nor the agreement in phase 1). Each, of
-- which published, of which with a visit to come. Read-only.
create function public.diagnostic_rule_impact(
  p_diagnostic public.document_type, p_property_types public.property_type[],
  p_requirement public.diagnostic_requirement, p_from timestamptz,
  p_coownership boolean default null, p_dpe_classes text[] default null,
  p_dpe_kinds text[] default null, p_dpe_exempt boolean default null,
  p_built_before int default null, p_built_from int default null,
  p_otherwise public.diagnostic_requirement default null,
  p_blocking_stage public.diagnostic_stage default null)
returns table (changed int, changed_published int, changed_with_visit int,
               blocked int, blocked_published int, blocked_with_visit int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_new public.diagnostic_rules := public.diagnostic_rule_draft(
    p_diagnostic, p_property_types, p_requirement, p_from, p_coownership, p_dpe_classes,
    p_dpe_kinds, p_dpe_exempt, p_built_before, p_built_from, p_otherwise, p_blocking_stage);
  v_part boolean := (select part_of_ddt from public.diagnostics where code = p_diagnostic);
begin
  return query
  with old_rule as (
    select x from public.diagnostic_rules x
     where x.diagnostic = p_diagnostic and x.effective_from <= v_new.effective_from
       and (x.effective_to is null or x.effective_to > v_new.effective_from)
     order by x.effective_from desc limit 1
  ),
  props as (
    select p.id,
           coalesce((select public.diagnostic_rule_requirement(o.x, p) from old_rule o),
                    'not_applicable') as old_req,
           coalesce((select (o.x).blocking_stage from old_rule o), 'none') as old_stage,
           public.diagnostic_rule_requirement(v_new, p) as new_req,
           public.diagnostic_filed_at(p.id, p_diagnostic, v_part, now()) is not null
             or public.diagnostic_exempted(p, p_diagnostic, now()) as there,
           l.status as listing_status,
           exists (select 1 from public.visits v join public.visit_slots s on s.id = v.slot_id
                    where v.property_id = p.id and v.status = 'confirmed'
                      and s.starts_at > now()) as visit_to_come,
           case when l.status is null or l.status in ('draft', 'rejected')
                  then 'publication'::public.diagnostic_stage
                when public.property_first_visit_pending(p.id) then 'first_visit'
                else 'none' end as next_gate
      from public.properties p
      left join lateral (select li.status from public.listings li
                          where li.property_id = p.id and li.deleted_at is null
                          order by li.created_at desc limit 1) l on true
     where p.deleted_at is null
  ),
  judged as (
    select props.*,
           props.old_req is distinct from props.new_req as is_changed,
           not props.there and props.next_gate <> 'none'
             and props.new_req = 'required' and v_new.blocking_stage <> 'none'
             and v_new.blocking_stage <= props.next_gate
             and not (props.old_req = 'required' and props.old_stage <> 'none'
                      and props.old_stage <= props.next_gate) as is_blocked
      from props
  )
  select count(*) filter (where is_changed)::int,
         count(*) filter (where is_changed and listing_status = 'published')::int,
         count(*) filter (where is_changed and visit_to_come)::int,
         count(*) filter (where is_blocked)::int,
         count(*) filter (where is_blocked and listing_status = 'published')::int,
         count(*) filter (where is_blocked and visit_to_come)::int
    from judged;
end;
$$;

-- A new version from `p_from` (now when null or past by a few minutes):
-- the version in force at that date ends there, those that were to start
-- from it on are cancelled (they never applied), the history stays.
create function public.diagnostic_rule_set(
  p_diagnostic public.document_type, p_property_types public.property_type[],
  p_requirement public.diagnostic_requirement, p_from timestamptz,
  p_coownership boolean default null, p_dpe_classes text[] default null,
  p_dpe_kinds text[] default null, p_dpe_exempt boolean default null,
  p_built_before int default null, p_built_from int default null,
  p_otherwise public.diagnostic_requirement default null,
  p_blocking_stage public.diagnostic_stage default null,
  p_validity_months int default null, p_note text default null)
returns table (rule_id uuid, effective_from timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  r public.diagnostic_rules := public.diagnostic_rule_draft(
    p_diagnostic, p_property_types, p_requirement, p_from, p_coownership, p_dpe_classes,
    p_dpe_kinds, p_dpe_exempt, p_built_before, p_built_from, p_otherwise, p_blocking_stage,
    p_validity_months, p_note);
  v_cancelled jsonb;
begin
  -- One change at a time per diagnostic.
  perform 1 from public.diagnostics where code = p_diagnostic for update;
  with gone as (
    delete from public.diagnostic_rules x
     where x.diagnostic = p_diagnostic and x.effective_from >= r.effective_from
    returning x.id, x.effective_from
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', gone.id, 'from', gone.effective_from)
                            order by gone.effective_from), '[]')
    into v_cancelled from gone;
  update public.diagnostic_rules x
     set effective_to = r.effective_from
   where x.diagnostic = p_diagnostic and x.effective_from < r.effective_from
     and (x.effective_to is null or x.effective_to > r.effective_from);
  insert into public.diagnostic_rules select r.*;
  perform public.audit('diagnostic_rule.set', 'diagnostic_rule', r.id,
                       jsonb_build_object('diagnostic', p_diagnostic, 'from', r.effective_from,
                                          'requirement', r.requirement,
                                          'blocking_stage', r.blocking_stage,
                                          'cancelled', v_cancelled));
  return query select r.id, r.effective_from;
end;
$$;

-- A version programmée cancelled before it starts: the one before it goes
-- on.
create function public.diagnostic_rule_cancel(p_rule uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.diagnostic_rules;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select * into r from public.diagnostic_rules where id = p_rule;
  if not found then
    raise exception 'no such version' using errcode = '22023';
  end if;
  perform 1 from public.diagnostics where code = r.diagnostic for update;
  if r.effective_from <= now() then
    raise exception 'a version in force or past is kept' using errcode = '22023';
  end if;
  delete from public.diagnostic_rules where id = r.id;
  update public.diagnostic_rules
     set effective_to = r.effective_to
   where diagnostic = r.diagnostic and effective_to = r.effective_from;
  perform public.audit('diagnostic_rule.cancel', 'diagnostic_rule', r.id,
                       jsonb_build_object('diagnostic', r.diagnostic, 'from', r.effective_from));
end;
$$;

revoke execute on function public.diagnostic_rules_keep() from public, anon, authenticated;
revoke execute on function public.document_exemptions_exemptible() from public, anon, authenticated;
revoke execute on function public.diagnostic_rule_requirement(public.diagnostic_rules, public.properties) from public, anon, authenticated;
revoke execute on function public.diagnostic_filed_at(uuid, public.document_type, boolean, timestamptz) from public, anon, authenticated;
revoke execute on function public.diagnostic_exempted(public.properties, public.document_type, timestamptz) from public, anon, authenticated;
revoke execute on function public.diagnostic_requirements_of(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.diagnostic_blocking_of(uuid, public.diagnostic_stage, timestamptz) from public, anon, authenticated;
revoke execute on function public.diagnostics_require(uuid, public.diagnostic_stage, boolean) from public, anon, authenticated;
revoke execute on function public.property_first_visit_pending(uuid) from public, anon, authenticated;
revoke execute on function public.diagnostic_rule_draft(public.document_type, public.property_type[], public.diagnostic_requirement, timestamptz, boolean, text[], text[], boolean, int, int, public.diagnostic_requirement, public.diagnostic_stage, int, text) from public, anon, authenticated;
revoke execute on function public.diagnostic_requirements(uuid, timestamptz) from public, anon;
revoke execute on function public.diagnostic_blocking(uuid, public.diagnostic_stage, timestamptz) from public, anon;
revoke execute on function public.diagnostic_rule_impact(public.document_type, public.property_type[], public.diagnostic_requirement, timestamptz, boolean, text[], text[], boolean, int, int, public.diagnostic_requirement, public.diagnostic_stage) from public, anon;
revoke execute on function public.diagnostic_rule_set(public.document_type, public.property_type[], public.diagnostic_requirement, timestamptz, boolean, text[], text[], boolean, int, int, public.diagnostic_requirement, public.diagnostic_stage, int, text) from public, anon;
revoke execute on function public.diagnostic_rule_cancel(uuid) from public, anon;
grant execute on function public.diagnostic_requirements(uuid, timestamptz) to authenticated;
grant execute on function public.diagnostic_blocking(uuid, public.diagnostic_stage, timestamptz) to authenticated;
grant execute on function public.diagnostic_rule_impact(public.document_type, public.property_type[], public.diagnostic_requirement, timestamptz, boolean, text[], text[], boolean, int, int, public.diagnostic_requirement, public.diagnostic_stage) to authenticated;
grant execute on function public.diagnostic_rule_set(public.document_type, public.property_type[], public.diagnostic_requirement, timestamptz, boolean, text[], text[], boolean, int, int, public.diagnostic_requirement, public.diagnostic_stage, int, text) to authenticated;
grant execute on function public.diagnostic_rule_cancel(uuid) to authenticated;
