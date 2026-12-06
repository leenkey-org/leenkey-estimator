-- The rental documents of a property sold with a tenant (avenant n° 2,
-- DECISIONS.md 2026-12-05, « Bien libre ou occupé, bail, résidence »): the
-- lease and its riders (« Bail et avenants »), the last rent receipts
-- (« Dernières quittances de loyer ») and the inventory of fixtures at the
-- entry of the tenant (« État des lieux d'entrée »).
--
-- Only the values, in a migration of their own: Postgres refuses a new value
-- of an enum in the transaction that adds it (as 'audit_energetique' and
-- 'ddt'). When they are asked for is code, not a rule of the diagnostics:
-- the checklist asks them of a property whose seller said « Loué »
-- (lib/config/documents.ts, leenkey/sale-file/checklist.ts); they never
-- hold a transition back, and are never « Non concerné » (no row in
-- public.diagnostics).
alter type public.document_type add value if not exists 'bail';
alter type public.document_type add value if not exists 'quittances_loyer';
alter type public.document_type add value if not exists 'etat_des_lieux';
