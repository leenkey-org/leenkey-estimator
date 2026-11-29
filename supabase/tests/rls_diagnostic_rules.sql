-- The rules of the diagnostics as data (DECISIONS.md 2026-11-27,
-- 20261127100000_diagnostic_rules.sql). 1. The rules of the origin give,
-- for every combination of the fields they read, exactly the checklist of
-- 2026-11-26 (the matrix below, made by the code of that day:
-- tests/unit/sale-file/diagnostic-matrix.test.ts keeps it equal to the
-- frozen copy of that code). 2. Who reads and writes what (the five
-- accounts, anon). 3. The sending for review asks for the report of the DPE
-- or a DDT that holds it (LKD01); exemptions; nothing online is taken off.
-- 4. The first visit asks for the diagnostics of the DDT (LKD02); once a
-- visit is booked the next slots stay possible; land asks for its ERP; the
-- same under a paid plan. 5. Versions: a new one closes the one in force,
-- one programmée, cancelled, the history read at a past date, never changed
-- in place; the « Impact ». Fixtures in postal code 99986.
begin;
\ir _helpers.psql
select plan(95);
\ir _plan.psql
\o /dev/null
select tests.identity('buyer_c');
select tests.identity('buyer_d');
\o

-- A valid DPE typed at step 2, without any document (tests.dpe files one).
create function tests.dpe_typed(p_property uuid) returns void
language sql security definer set search_path = '' as $$
  update public.properties
     set dpe_class = 'D', ges_class = 'D', dpe_date = current_date - 30,
         energy_cost_min_cents = 120000, energy_cost_max_cents = 170000, energy_price_year = 2023,
         dpe_number = '2491E0000000A', energy_kwh_m2_year = 215, ges_kg_m2_year = 40
   where id = p_property;
$$;
grant execute on function tests.dpe_typed(uuid) to authenticated;

-- A document filed by its seller, as the application does (document_add).
create function tests.file(p_property uuid, p_type public.document_type,
                           p_covers public.document_type[] default '{}') returns uuid
language plpgsql as $$
declare
  v_path text := p_property::text || '/sale/' || gen_random_uuid()::text || '.pdf';
begin
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('documents', v_path, auth.uid(), '{"mimetype": "application/pdf", "size": 1000}');
  return public.document_add(p_property, p_type, 'Document', v_path, p_covers);
end;
$$;
grant execute on function tests.file(uuid, public.document_type, public.document_type[]) to authenticated;

-- The SQLSTATE and the DETAIL of a refusal (« LKD01 dpe »), null when it passes.
create function tests.refusal(p_sql text) returns text
language plpgsql as $$
declare
  v_state text;
  v_detail text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_detail = pg_exception_detail;
  return v_state || ' ' || coalesce(v_detail, '');
end;
$$;
grant execute on function tests.refusal(text) to authenticated;

-- ===========================================================================
-- 1. The rules of the origin are the checklist of 2026-11-26
-- ===========================================================================
create temporary table matrix (cases jsonb, validity jsonb) on commit drop;
insert into matrix select m->'cases', m->'validity' from (select $matrix${"cases":[{"type":"appartement","copro":false,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":false,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":false,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":false,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":false,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":false,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":false,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"appartement","copro":true,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":false,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":false,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":false,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":false,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":false,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","audit_energetique","taxe_fonciere","facture_travaux"],"optional":["autre"]},{"type":"maison","copro":false,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","audit_energetique","taxe_fonciere","facture_travaux"],"optional":["autre"]},{"type":"maison","copro":false,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","audit_energetique","taxe_fonciere","facture_travaux"],"optional":["autre"]},{"type":"maison","copro":true,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":true,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":true,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":true,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":true,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":true,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"maison","copro":true,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"terrain","copro":false,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":false,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":false,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":false,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":false,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":false,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":false,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"terrain","copro":true,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","erp","certificat_urbanisme","taxe_fonciere"],"optional":["autre"]},{"type":"autre","copro":false,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":null,"exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":null,"exempt":true,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"A","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"D","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","audit_energetique","taxe_fonciere","facture_travaux"],"optional":["autre"]},{"type":"autre","copro":false,"cls":"E","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","audit_energetique","taxe_fonciere","facture_travaux"],"optional":["autre"]},{"type":"autre","copro":false,"cls":"F","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":false,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","audit_energetique","taxe_fonciere","facture_travaux"],"optional":["autre"]},{"type":"autre","copro":false,"cls":"G","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":null,"exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":null,"exempt":true,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"A","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"D","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"E","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"F","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":"autre","copro":true,"cls":"G","exempt":false,"kind":"tertiaire","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":false,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","taxe_fonciere","facture_travaux"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":null,"exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":null,"exempt":true,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":"A","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":"D","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":"E","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":"F","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]},{"type":null,"copro":true,"cls":"G","exempt":false,"kind":"logement","required":["titre_propriete","dpe","amiante","plomb","electricite","gaz","termites","erp","assainissement","carrez","taxe_fonciere","facture_travaux","reglement_copro","pv_ag","fiche_synthetique","carnet_entretien","plan_pluriannuel_travaux","appel_charges","pre_etat_date","etat_date"],"optional":["audit_energetique","autre"]}],"validity":{"dpe":120,"electricite":36,"gaz":36,"assainissement":36,"plomb":12,"termites":6,"erp":6,"pre_etat_date":1}}$matrix$::jsonb as m) x;
select is((select count(*)::int from matrix, jsonb_array_elements(cases) c
             cross join lateral (
               select jsonb_populate_record(null::public.properties, jsonb_build_object(
                        'type', c->>'type',
                        'is_coownership', case c->>'type' when 'appartement' then true
                                                          when 'terrain' then false
                                                          else (c->>'copro')::boolean end,
                        'dpe_class', c->'cls', 'dpe_exempt', c->'exempt', 'dpe_kind', c->'kind')) as p) pp
             cross join lateral (
               select coalesce(jsonb_agg(x.code order by x.position) filter (where x.q = 'required'), '[]') as req,
                      coalesce(jsonb_agg(x.code order by x.position) filter (where x.q = 'optional'), '[]') as opt
                 from (select g.code, g.position, public.diagnostic_rule_requirement(r, pp.p) as q
                         from public.diagnostics g
                         join public.diagnostic_rules r on r.diagnostic = g.code
                          and r.effective_from <= now() and (r.effective_to is null or r.effective_to > now())) x) z
            where z.req <> c->'required' or z.opt <> c->'optional'), 0,
          'the rules in force give the checklist of 2026-11-26 for every combination of the matrix');
select is((select count(*)::int from matrix, jsonb_array_elements(cases)), 84, 'the matrix has its 84 cases');
select is((select jsonb_object_agg(r.diagnostic, r.validity_months) from public.diagnostic_rules r
            where r.validity_months is not null and r.effective_to is null),
          (select validity from matrix), 'the validities are those of « À actualiser »');
select is((select count(*)::int from public.diagnostics), 23, 'every type of the sale file is a diagnostic, not the DDT');
select is((select array_agg(code::text order by position) from public.diagnostics where part_of_ddt),
          array['dpe', 'amiante', 'plomb', 'electricite', 'gaz', 'termites', 'erp', 'assainissement', 'carrez'],
          'part of a DDT: the list of documents_covers');
select is((select array_agg(diagnostic::text || ':' || blocking_stage::text order by diagnostic::text)
             from public.diagnostic_rules where effective_to is null and blocking_stage <> 'none'),
          array['amiante:first_visit', 'assainissement:first_visit', 'carrez:first_visit',
                'dpe:publication', 'electricite:first_visit', 'erp:first_visit', 'gaz:first_visit',
                'plomb:first_visit', 'termites:first_visit'],
          'the rule of Cédric: the DPE at the sending, the other diagnostics of the DDT at the first visit');
select is((select count(*)::int from public.diagnostic_rules where effective_from = '-infinity'), 23,
          'the version of the origin of each diagnostic is kept');

-- ===========================================================================
-- 2. Who reads and writes what
-- ===========================================================================
\set who seller_a
\ir _as.psql
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms, location)
values (tests.uid('seller_a'), 'appartement', '1 rue des Règles', '99986', 'Règleville', 52, 2,
        extensions.st_setsrid(extensions.st_makepoint(2.36, 48.71), 4326)::extensions.geography)
returning id as flat \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '2 rue des Règles', '99986', 'Règleville', 90, 4)
returning id as house \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'maison', '3 rue des Règles', '99986', 'Règleville', 40, 2)
returning id as cabin \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'terrain', '4 rue des Règles', '99986', 'Règleville', 600, 0)
returning id as land \gset
insert into properties (owner_id, type, address_line, postal_code, city, surface_m2, rooms)
values (tests.uid('seller_a'), 'appartement', '5 rue des Règles', '99986', 'Règleville', 30, 1)
returning id as old \gset
insert into listings (property_id, title, description, price_cents)
values (:'flat', 'Appartement', 'Description.', 20000000) returning id as flat_listing \gset
insert into listings (property_id, title, description, price_cents)
values (:'house', 'Maison', 'Description.', 30000000) returning id as house_listing \gset
insert into listings (property_id, title, description, price_cents)
values (:'cabin', 'Cabane', 'Description.', 9000000) returning id as cabin_listing \gset
insert into listings (property_id, title, description, price_cents)
values (:'land', 'Terrain', 'Description.', 5000000) returning id as land_listing \gset
insert into listings (property_id, title, description, price_cents)
values (:'old', 'Studio', 'Description.', 9000000) returning id as old_listing \gset
\o /dev/null
select tests.dpe_typed(:'flat');
select tests.dpe_typed(:'house');
select tests.dpe_typed(:'old');
\o

select is((select count(*)::int from diagnostic_requirements(:'flat')), 23,
          'seller_a: reads what the rules ask of their property, one row per diagnostic');
select is((select array_agg(diagnostic::text order by diagnostic::text) from diagnostic_requirements(:'flat')
            where requirement = 'required' and not satisfied and blocking_stage <> 'none'),
          array['amiante', 'carrez', 'dpe', 'electricite', 'erp', 'gaz', 'plomb', 'termites'],
          'seller_a: a co-owned flat waits for the eight diagnostics of its DDT');
select is((select array_agg(diagnostic::text) from diagnostic_blocking(:'flat', 'publication')),
          array['dpe'], 'seller_a: only the DPE holds the sending back');
select is((select count(*)::int from diagnostics), 23, 'seller_a: reads the reference');
select is((select count(*)::int from diagnostic_rules), 0, 'seller_a: reads no rule');
select throws_ok($$insert into diagnostic_rules (diagnostic, property_types, requirement, effective_from)
                   values ('dpe', '{maison}', 'optional', now())$$, '42501', null,
                 'seller_a: writes no rule');
select throws_ok($$update diagnostics set label = 'X' where code = 'dpe'$$, '42501', null,
                 'seller_a: changes no diagnostic');
select throws_ok($$select diagnostic_rule_set(p_diagnostic => 'dpe', p_property_types => '{maison}', p_from => now(), p_requirement => 'optional', p_blocking_stage => 'none')$$,
                 '42501', null, 'seller_a: sets no version');
select throws_ok(format($$select diagnostic_rule_impact(p_diagnostic => 'dpe', p_property_types => '{maison}', p_from => now(), p_requirement => 'optional', p_blocking_stage => 'none')$$),
                 '42501', null, 'seller_a: reads no impact');
select throws_ok(format($$select * from diagnostic_requirements_of(%L, now())$$, :'flat'), '42501', null,
                 'the core is not a function a client calls');
select throws_ok(format($$select diagnostics_require(%L, 'publication')$$, :'flat'), '42501', null,
                 'nor the check of a transition');
\set who seller_b
\ir _as.psql
select throws_ok(format($$select * from diagnostic_requirements(%L)$$, :'flat'), '42501', null,
                 'seller_b: reads nothing of the property of another seller');
select throws_ok(format($$select * from diagnostic_blocking(%L, 'publication')$$, :'flat'), '42501', null,
                 'seller_b: nor what holds it back');
\set who buyer_c
\ir _as.psql
select throws_ok(format($$select * from diagnostic_requirements(%L)$$, :'flat'), '42501', null,
                 'buyer_c: reads nothing of a property');
select is((select count(*)::int from diagnostic_rules), 0, 'buyer_c: reads no rule');
\set who buyer_d
\ir _as.psql
select is((select count(*)::int from diagnostic_rules), 0, 'buyer_d: reads no rule');
\set who anon
\ir _as.psql
select throws_ok($$select count(*) from diagnostics$$, '42501', null, 'anon: reads no diagnostic');
select throws_ok(format($$select * from diagnostic_requirements(%L)$$, :'flat'), '42501', null,
                 'anon: calls nothing');
\set who admin
\ir _as.psql
select is((select count(*)::int from diagnostic_requirements(:'flat')), 23,
          'admin: reads what the rules ask of any property');
select cmp_ok((select count(*)::int from diagnostic_rules), '>=', 32, 'admin: reads every version');

-- ===========================================================================
-- 3. Sending for review
-- ===========================================================================
\set who seller_a
\ir _as.psql
select is(tests.refusal(format($$select listing_submit(%L)$$, :'flat_listing')), 'LKD01 dpe',
          'seller_a: the DPE typed at step 2 is not enough, its report is asked (LKD01)');
select is((select status from listings where id = :'flat_listing'), 'draft'::listing_status,
          'the listing refused stays a draft');
\o /dev/null
select tests.file(:'flat', 'amiante');
\o
select tests.file(:'flat', 'ddt', array['amiante', 'plomb']::document_type[]) as flat_ddt \gset
select is(tests.refusal(format($$select listing_submit(%L)$$, :'flat_listing')), 'LKD01 dpe',
          'seller_a: another diagnostic, or a DDT that does not hold the DPE, is not its report');
\o /dev/null
select document_coverage_set(:'flat_ddt', array['dpe', 'amiante', 'plomb']::document_type[]);
\o
select is(listing_submit(:'flat_listing'), 'pending'::listing_status,
          'seller_a: with a DDT that holds the DPE, the listing goes for review');

select tests.file(:'house', 'dpe') as house_dpe \gset
update documents set deleted_at = now() where id = :'house_dpe';
select is(tests.refusal(format($$select listing_submit(%L)$$, :'house_listing')), 'LKD01 dpe',
          'seller_a: a report removed no longer counts');
\o /dev/null
select tests.file(:'house', 'dpe');
\o
select is(listing_submit(:'house_listing'), 'pending'::listing_status,
          'seller_a: with the report of the DPE, the listing goes for review');
update properties set dpe_exempt = true, dpe_exemption_reason = 'Bâtiment indépendant de moins de 50 m²'
 where id = :'cabin';
select is(listing_submit(:'cabin_listing'), 'pending'::listing_status,
          'seller_a: a property not subject to the DPE is « Non concerné », sent without a document');
select is(listing_submit(:'land_listing'), 'pending'::listing_status,
          'seller_a: land is sent without a DPE');
select is(tests.refusal(format($$select listing_submit(%L)$$, :'old_listing')), 'LKD01 dpe',
          'seller_a: a complete DPE typed at step 2, without its report: the report is the reason');
-- A listing sent before the rule (no document): published, paused, put back
-- online, suspended and restored as before.
reset role;
update listings set status = 'pending', submitted_at = now() where id = :'old_listing';
\set who admin
\ir _as.psql
select is(listing_publish(:'old_listing'), 'published'::listing_status,
          'admin: a listing sent before the rule is published without the document');
select is(listing_publish(:'flat_listing'), 'published'::listing_status, 'admin: publishes the flat');
select is(listing_publish(:'land_listing'), 'published'::listing_status, 'admin: publishes the land');
\set who seller_a
\ir _as.psql
select is(listing_pause(:'old_listing'), 'paused'::listing_status, 'seller_a: pauses it');
select is(listing_resume(:'old_listing'), 'published'::listing_status,
          'seller_a: a listing online before the rule goes back online without the document');
\set who admin
\ir _as.psql
\o /dev/null
select listing_suspend(:'old_listing', 'Contrôle.');
\o
select is(listing_unsuspend(:'old_listing'), 'published'::listing_status,
          'admin: a suspension is lifted without the document');
reset role;
update listings set status = 'rejected', rejection_reason = 'À corriger.' where id = :'house_listing';
update documents set deleted_at = now() where property_id = :'house' and deleted_at is null;
\set who seller_a
\ir _as.psql
select is(tests.refusal(format($$select listing_submit(%L)$$, :'house_listing')), 'LKD01 dpe',
          'seller_a: a listing to correct is sent again with the document only');
-- « Non concerné » only for a type that may be: never the DPE (its exemption
-- is said at step 2), never written around by a row of the seller.
select throws_ok(format($$insert into document_exemptions (property_id, type, reason)
                          values (%L, 'dpe', 'Pas de DPE')$$, :'house'),
                 '23514', null, 'seller_a: the DPE cannot be « Non concerné » by a row of their own');
select is(tests.refusal(format($$select listing_submit(%L)$$, :'house_listing')), 'LKD01 dpe',
          'seller_a: and the sending is still refused (LKD01)');

-- ===========================================================================
-- 4. The first visit
-- ===========================================================================
\set who buyer_c
\ir _as.psql
\o /dev/null
select conversation_open(:'flat_listing', 'Bonjour, une visite est-elle possible ?');
select conversation_open(:'old_listing', 'Bonjour, une visite est-elle possible ?');
select conversation_open(:'land_listing', 'Bonjour, une visite est-elle possible ?');
\o
\set who buyer_d
\ir _as.psql
\o /dev/null
select conversation_open(:'flat_listing', 'Bonjour, je souhaite visiter.');
\o
\set who seller_a
\ir _as.psql
\o /dev/null
select tests.file(:'old', 'dpe');
\o
select is(tests.refusal(format($$select visit_slot_add(%L, now() + interval '2 days', 30)$$, :'old')),
          'LKD02 amiante,plomb,electricite,gaz,termites,erp,carrez',
          'seller_a: no slot while the diagnostics of the DDT are missing (LKD02, in their order)');
select is((select count(*)::int from visit_slots where property_id = :'old'), 0, 'no slot was written');
select is(tests.refusal(format($$select visit_invite(%L, %L)$$, :'old', tests.uid('buyer_c'))),
          'LKD02 amiante,plomb,electricite,gaz,termites,erp,carrez',
          'seller_a: no invitation either');
reset role;
insert into subscriptions (property_id, owner_id, plan, amount_paid_cents, activated_at)
values (:'old', tests.uid('seller_a'), 'serenite', 150000, now() - interval '3 days');
select is(public.property_current_plan(:'old'), 'serenite'::public.plan_code, 'the property is under a paid plan');
\set who seller_a
\ir _as.psql
select is(tests.refusal(format($$select visit_slot_add(%L, now() + interval '2 days', 30)$$, :'old')),
          'LKD02 amiante,plomb,electricite,gaz,termites,erp,carrez',
          'seller_a: the same under a paid plan: no rule reads a plan');
-- Each line filed alone, or « Non concerné », or a DDT: all count.
\o /dev/null
select tests.file(:'old', 'amiante');
select tests.file(:'old', 'ddt', array['plomb', 'electricite', 'termites', 'erp']::document_type[]);
\o
insert into document_exemptions (property_id, type, reason) values (:'old', 'gaz', 'Pas de gaz');
select is(tests.refusal(format($$select visit_slot_add(%L, now() + interval '2 days', 30)$$, :'old')),
          'LKD02 carrez', 'seller_a: a report, a DDT and « Non concerné » each count');
insert into document_exemptions (property_id, type, reason) values (:'old', 'carrez', 'Lot de moins de 8 m²');
select lives_ok(format($$select visit_slot_add(%L, now() + interval '2 days', 30)$$, :'old'),
                'seller_a: every diagnostic there, opens a slot');

-- The flat: its DDT covers dpe, amiante, plomb; then all.
select is(tests.refusal(format($$select visit_slot_add(%L, now() + interval '2 days', 30)$$, :'flat')),
          'LKD02 electricite,gaz,termites,erp,carrez', 'seller_a: what the DDT does not hold is still missing');
\o /dev/null
select document_coverage_set(:'flat_ddt', array['dpe', 'amiante', 'plomb', 'electricite', 'gaz',
                                                'termites', 'erp', 'carrez']::document_type[]);
\o
select visit_slot_add(:'flat', date_trunc('hour', now()) + interval '2 days', 30) as slot1 \gset
select visit_slot_add(:'flat', date_trunc('hour', now()) + interval '3 days', 30) as slot2 \gset
select ok(:'slot1' is not null, 'seller_a: with a DDT that holds them, opens a slot');
select token as token_c from visit_invite(:'flat', tests.uid('buyer_c')) \gset
select token as token_d from visit_invite(:'flat', tests.uid('buyer_d')) \gset
select ok(:'token_c' ~ '^[0-9a-f]{64}$', 'seller_a: invites a buyer');

-- The DDT removed before any booking: the invitation offers no slot.
update documents set deleted_at = now() where id = :'flat_ddt';
\set who buyer_c
\ir _as.psql
select is(tests.refusal(format($$select * from visit_open_slots(%L)$$, :'token_c')),
          'LKD02 ',
          'buyer_c: an invitation offers no slot while a diagnostic is missing');
select is(tests.refusal(format($$select visit_book(%L, %L)$$, :'token_c', :'slot1')),
          'LKD02 ', 'buyer_c: and books none, without reading what the file of the seller lacks');
\set who seller_a
\ir _as.psql
select tests.file(:'flat', 'ddt', array['dpe', 'amiante', 'plomb', 'electricite', 'gaz', 'termites',
                                        'erp', 'carrez']::document_type[]) as flat_ddt2 \gset
\set who buyer_c
\ir _as.psql
select is((select count(*)::int from visit_open_slots(:'token_c')), 2, 'buyer_c: the DDT back, reads the free slots');
select visit_book(:'token_c', :'slot1') as visit1 \gset
select is((select status from visits where id = :'visit1'), 'confirmed'::visit_status, 'buyer_c: books');

-- Once a visit is booked, the first visit is behind: a document removed
-- holds nothing back, the visit stays.
\set who seller_a
\ir _as.psql
update documents set deleted_at = now() where id = :'flat_ddt2';
select lives_ok(format($$select visit_slot_add(%L, date_trunc('hour', now()) + interval '4 days', 30)$$, :'flat'),
                'seller_a: a visit booked, opens the next slots without the DDT');
select is((select status from visits where id = :'visit1'), 'confirmed'::visit_status, 'the visit booked stays');
\set who buyer_d
\ir _as.psql
select lives_ok(format($$select visit_book(%L, %L)$$, :'token_d', :'slot2'), 'buyer_d: books the next visit');
\set who buyer_c
\ir _as.psql
select is(visit_cancel(:'visit1'), 'cancelled'::visit_status, 'buyer_c: still cancels their visit');
-- Every visit cancelled: the first visit is to come again.
\set who buyer_d
\ir _as.psql
select is(visit_cancel((select id from visits where property_id = :'flat' and buyer_id = tests.uid('buyer_d'))),
          'cancelled'::visit_status, 'buyer_d: cancels theirs');
\set who seller_a
\ir _as.psql
select is(left(tests.refusal(format($$select visit_slot_add(%L, date_trunc('hour', now()) + interval '5 days', 30)$$, :'flat')), 5),
          'LKD02', 'seller_a: every visit cancelled, the diagnostics are asked again');

-- Land: its ERP.
select is(tests.refusal(format($$select visit_slot_add(%L, date_trunc('hour', now()) + interval '2 days', 30)$$, :'land')),
          'LKD02 erp', 'seller_a: land waits for its ERP only');
select throws_ok(format($$insert into document_exemptions (property_id, type, reason)
                          values (%L, 'erp', 'Pas de risque')$$, :'land'),
                 '23514', null, 'seller_a: the ERP cannot be « Non concerné »');
-- A row written around the trigger (by the owner of the base) still never counts.
reset role;
set local session_replication_role = replica;
insert into document_exemptions (property_id, type, reason) values (:'land', 'erp', 'Contourné');
set local session_replication_role = origin;
\set who seller_a
\ir _as.psql
select is(tests.refusal(format($$select visit_slot_add(%L, date_trunc('hour', now()) + interval '2 days', 30)$$, :'land')),
          'LKD02 erp', 'a « Non concerné » of a type that may not be one is never read (LKD02)');
\o /dev/null
select tests.file(:'land', 'erp');
\o
select lives_ok(format($$select visit_slot_add(%L, date_trunc('hour', now()) + interval '2 days', 30)$$, :'land'),
                'seller_a: with its ERP, opens a slot on land');

-- ===========================================================================
-- 5. Versions
-- ===========================================================================
\set who admin
\ir _as.psql
select id as dpe_rule from diagnostic_rules where diagnostic = 'dpe' and effective_to is null \gset
-- « Impact » of the DPE no longer blocking: the house (rejected, without a
-- report) is no longer held back at its sending.
select is((select row(changed, blocked)::text from diagnostic_rule_impact(p_diagnostic => 'dpe', p_property_types => '{appartement,maison,autre}', p_from => now(), p_requirement => 'required', p_blocking_stage => 'none')), '(0,0)',
          'admin: the same requirement without a stage changes no requirement and blocks nothing more');
select cmp_ok((select changed from diagnostic_rule_impact(p_diagnostic => 'titre_propriete', p_property_types => '{terrain}', p_from => now(), p_requirement => 'required', p_blocking_stage => 'none')), '>=', 4,
              'admin: the title deed asked of land only changes the requirement of the fixtures that are not land');
select is((select blocked from diagnostic_rule_impact(p_diagnostic => 'titre_propriete', p_property_types => '{appartement,maison,terrain,autre}', p_from => now(), p_requirement => 'required', p_blocking_stage => 'publication')
           ), (select count(*)::int from properties p
                where p.deleted_at is null
                  and not exists (select 1 from documents d where d.property_id = p.id and d.type = 'titre_propriete'
                                    and d.deleted_at is null)
                  and not exists (select 1 from document_exemptions e where e.property_id = p.id
                                    and e.type = 'titre_propriete')
                  and (not exists (select 1 from listings l where l.property_id = p.id and l.deleted_at is null
                                     and l.status not in ('draft', 'rejected'))
                       or not exists (select 1 from visits v where v.property_id = p.id
                                        and v.status in ('confirmed', 'done')))),
          'admin: the title deed blocking at the sending holds back, at their next transition, the properties without it not sent or without a first visit');
select throws_ok($$select diagnostic_rule_set(p_diagnostic => 'dpe', p_from => now() - interval '2 days', p_property_types => '{maison}', p_requirement => 'optional', p_blocking_stage => 'none')$$,
                 '22023', 'a version starts today or later', 'admin: no version in the past');
select throws_ok($$select diagnostic_rule_set(p_diagnostic => 'dpe', p_property_types => '{maison}',
                                              p_from => null, p_requirement => 'optional')$$,
                 '22023', 'a version says when it starts', 'admin: a version without its start is refused');
select throws_ok($$select * from diagnostic_rule_impact(p_diagnostic => 'dpe', p_property_types => '{maison}',
                                                        p_from => null, p_requirement => 'optional')$$,
                 '22023', 'a version says when it starts', 'admin: nor its impact read');
select throws_ok($$select diagnostic_rule_set(p_diagnostic => 'dpe', p_property_types => '{maison}', p_from => now(), p_requirement => 'optional', p_blocking_stage => 'first_visit')$$,
                 '22023', 'only a required diagnostic blocks', 'admin: only a required diagnostic blocks');
-- A version programmée tomorrow: the DPE no longer blocks the sending.
select rule_id as next_rule from diagnostic_rule_set(p_diagnostic => 'dpe', p_from => now() + interval '1 day', p_property_types => '{appartement,maison,autre}', p_requirement => 'required', p_blocking_stage => 'none', p_validity_months => 120, p_note => 'Essai.') \gset
select is((select effective_to from diagnostic_rules where id = :'dpe_rule'), now() + interval '1 day',
          'admin: the version in force ends when the next one starts');
select is((select blocking_stage::text from diagnostic_requirements(:'house', now() + interval '2 days')
            where diagnostic = 'dpe'), 'none', 'the requirements read in two days follow the next version');
select is((select blocking_stage::text from diagnostic_requirements(:'house') where diagnostic = 'dpe'),
          'publication', 'today, the version in force');
select is((select blocking_stage::text from diagnostic_requirements(:'house', '2026-11-01') where diagnostic = 'dpe'),
          'none', 'at a past date, the version of the origin: the history stays readable');
select is((select count(*)::int from audit_log where action = 'diagnostic_rule.set' and entity_id = :'next_rule'), 1,
          'admin: the version written goes to audit_log');
select throws_ok(format($$update diagnostic_rules set requirement = 'optional' where id = %L$$, :'dpe_rule'),
                 '42501', null, 'admin: no version is changed in place, not even by the team');
reset role;
select throws_ok(format($$update diagnostic_rules set requirement = 'optional' where id = %L$$, :'dpe_rule'),
                 '42501', 'a version is never changed: write a new one', 'nor by the owner of the base');
select throws_ok(format($$delete from diagnostic_rules where id = %L$$, :'dpe_rule'),
                 '42501', 'a version in force or past is kept', 'a version in force is never removed');
\set who admin
\ir _as.psql
-- A second version at an earlier date replaces the one programmée.
select rule_id as other_rule from diagnostic_rule_set(p_diagnostic => 'dpe', p_from => now() + interval '12 hours', p_property_types => '{appartement,maison,autre}', p_requirement => 'required', p_blocking_stage => 'publication', p_validity_months => 120) \gset
select is((select count(*)::int from diagnostic_rules where id = :'next_rule'), 0,
          'admin: a version programmée later is cancelled by an earlier one');
select is((select meta->'cancelled'->0->>'id' from audit_log
            where action = 'diagnostic_rule.set' and entity_id = :'other_rule'), :'next_rule',
          'admin: the version cancelled that way is named in audit_log');
select is((select effective_to from diagnostic_rules where id = :'dpe_rule'), now() + interval '12 hours',
          'the version in force ends at the new date');
select lives_ok(format($$select diagnostic_rule_cancel(%L)$$, :'other_rule'), 'admin: cancels a version programmée');
select is((select effective_to from diagnostic_rules where id = :'dpe_rule'), null,
          'the version in force goes on');
select throws_ok(format($$select diagnostic_rule_cancel(%L)$$, :'dpe_rule'), '22023',
                 'a version in force or past is kept', 'admin: a version in force is not cancelled');
-- Deactivated from now on: not applicable, the sending no longer asks for it.
select rule_id as off_rule from diagnostic_rule_set(p_diagnostic => 'dpe', p_property_types => '{appartement,maison,terrain,autre}', p_from => now(), p_requirement => 'not_applicable', p_otherwise => 'not_applicable', p_blocking_stage => 'none', p_note => 'Désactivé.') \gset
\set who seller_a
\ir _as.psql
select is((select requirement::text from diagnostic_requirements(:'house') where diagnostic = 'dpe'),
          'not_applicable', 'seller_a: the DPE deactivated reads « non applicable »');
select is(listing_submit(:'house_listing'), 'pending'::listing_status,
          'seller_a: the DPE deactivated, the listing goes for review without its report');
\set who seller_b
\ir _as.psql
select throws_ok(format($$select diagnostic_rule_cancel(%L)$$, :'off_rule'), '42501', null,
                 'seller_b: cancels no version');
-- Its author removed (on delete set null): the one change a version takes.
reset role;
select lives_ok(format($$update diagnostic_rules set author_id = null where id = %L$$, :'off_rule'),
                'the author of a version goes to null when the account is removed');
select throws_ok(format($$update diagnostic_rules set author_id = %L where id = %L$$, tests.uid('admin'), :'off_rule'),
                 '42501', 'a version is never changed: write a new one', 'but never to another author');

select * from finish();
rollback;
