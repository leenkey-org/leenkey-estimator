-- Two document types of the sale file (Cédric, 2026-12-13; DECISIONS.md
-- 2026-12-13):
-- - 'avant_contrat': « Avant-contrat signé (compromis ou promesse) », filed
--   by the seller once signed by every party: it ticks the task
--   « Avant-contrat signé » (20261214120000_sale_tasks_auto.sql);
-- - 'entretien_chaudiere': « Attestation d'entretien chaudière », the yearly
--   certificate of the maintenance of the boiler (« À actualiser » after 12
--   months, lib/config/documents.ts FRESHNESS_RULES).
--
-- Only the values, in a migration of their own: Postgres refuses a new value
-- of an enum in the transaction that adds it (as 'bail' and 'ddt'). Neither
-- is a rule of the diagnostics (no row in public.diagnostics): never asked
-- by the checklist, never « Non concerné »; a line once filed.
alter type public.document_type add value if not exists 'avant_contrat';
alter type public.document_type add value if not exists 'entretien_chaudiere';
