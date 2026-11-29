-- One analysed document of the sale file, for the suggested reply
-- (DECISIONS.md 2026-11-27, tests/e2e/assistant-suggestions.spec.ts): the
-- DPE of LK-0008 (seller_b), analysed, NOT shared with buyer_d, so that the
-- suggestion in their conversation shows its line « Sources » and the
-- warnings of a document not shared. Its analysis is that of a DPE without
-- its date nor its number (never public, CLAUDE.md section 2), its classes
-- those of the property (C, B). No file in the bucket: the seed loads no
-- document file (opening it fails; nothing else reads it,
-- the analysis is done). Idempotent: inserted once, never updated.

insert into public.documents (
  id, property_id, owner_id, type, title, storage_path, mime_type, size_bytes, page_count,
  analysis, analyzed_at, analysis_attempts, created_at)
select '5eedd0c0-0000-4000-8000-000000000008'::uuid,
       '5eed1000-0000-4000-8000-000000000008'::uuid,
       '5eed0000-0000-4000-8000-00000000000b'::uuid,
       'dpe', 'DPE de la maison',
       '5eed1000-0000-4000-8000-000000000008/sale/5eedd0c0-0000-4000-8000-000000000008.pdf',
       'application/pdf', 245760, 6,
       jsonb_build_object(
         'type_detected', 'dpe',
         'date', null,
         'key_facts', jsonb_build_array(
           jsonb_build_object('label', 'Classe énergie', 'value', 'C'),
           jsonb_build_object('label', 'Classe climat (GES)', 'value', 'B'),
           jsonb_build_object('label', 'Consommation d''énergie primaire', 'value', '150 kWh/m²/an'),
           jsonb_build_object('label', 'Émissions', 'value', '9 kg CO₂/m²/an')),
         'points_of_attention', jsonb_build_array(
           jsonb_build_object('level', 'info', 'text', 'Recommandation : isolation des combles.')),
         'summary_seller', 'DPE de la maison : classe C pour l''énergie, B pour le climat. Une recommandation de travaux : isolation des combles.',
         'summary_buyer', 'Logement classé C pour l''énergie et B pour le climat ; le document recommande l''isolation des combles.',
         'public_facts', '{}'::jsonb,
         'quality', 'ok',
         'quality_note', null),
       now() - interval '20 days', 1, now() - interval '21 days'
where exists (select 1 from public.properties where id = '5eed1000-0000-4000-8000-000000000008')
on conflict (id) do nothing;
