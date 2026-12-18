-- Plans and entitlements. Texts: SPEC-V2 section 11 bis, the plans as Younes
-- worded them on 2026-11-06 (DECISIONS.md), taglines in « nous »; since
-- 2026-12-14, the texts Cédric reviewed on 2026-12-13 (AI by plan, daily
-- limits of the assistant, notary link, his wording of the adviser's services;
-- DECISIONS.md 2026-12-13), the same as migration
-- 20261214100000_plans_texts_2026_12.sql and section 3 of the CGV.
-- description: first line shown before the feature list (empty: none),
-- following lines after it. The price stays in price_cents only.
-- stripe_price_id is filled by L1-26 from STRIPE_PRICE_* (test or live).
-- advisor_interventions: how many interventions of the adviser the plan sells
-- per property (the counter of the seller and of the back office, DECISIONS.md
-- 2026-11-23); it must say what the last line of its features says.

insert into public.plans (code, name, tagline, price_cents, scope, description, features, position, active, advisor_interventions) values
  ('autonomie', 'Autonomie', 'Tous les outils pour gérer votre vente vous-même.', 0, 'property',
   E'\nGratuit, sans carte bancaire et sans obligation de passer à une formule payante.',
   array[
     'Rapport de valeur de votre bien',
     'Création et publication de votre annonce sur Leenkey avec l''aide de l''IA',
     'Espace personnel et suivi de votre vente',
     'Messagerie et gestion des demandes de visite',
     'Réception des offres d''achat',
     'Accès aux informations communiquées par les acquéreurs',
     'Assistant IA pour vous guider à chaque étape : 10 questions par jour',
     'Checklist et liste des documents à préparer, avec la lecture automatique du type et de la date de validité de chaque document déposé',
     'Envoi sécurisé de votre dossier à votre notaire'
   ], 1, true, null),
  ('accompagne', 'Accompagné', 'Vous gérez votre vente, un conseiller vous accompagne à chaque étape.', 99000, 'property',
   E'Tout Autonomie, plus :\nForfait fixe par bien · 12 mois d''accompagnement',
   array[
     'Un conseiller Leenkey dédié',
     'Aide à la compréhension de votre rapport de valeur et des données du marché immobilier',
     'Relecture et optimisation de votre annonce',
     'Recommandations pour valoriser votre bien et préparer les visites',
     'Suivi des performances de votre annonce et pistes d''amélioration',
     'Outils et conseils méthodologiques pour organiser vos échanges avec les acquéreurs',
     'Aide à la compréhension des informations figurant dans les offres reçues',
     'Aide à la préparation et à l''organisation de vos documents',
     'Assistant IA étendu : analyse complète de vos documents (synthèse, points d''attention, incohérences entre les pièces) et réponses aux questions des acquéreurs à partir des documents que vous partagez',
     'Assistant IA : 100 questions par jour pour ce bien',
     '1 rendez-vous initial de 30 minutes et 4 interventions personnalisées de 20 minutes'
   ], 2, true, 4),
  ('serenite', 'Sérénité', 'Votre vente avance, nous vous accompagnons jusqu''à la signature.', 150000, 'property',
   E'Tout Accompagné, plus :\nForfait fixe par bien · 12 mois d''accompagnement',
   array[
     '6 interventions personnalisées de 20 minutes au lieu de 4.',
     '2 vérifications de complétude de votre dossier documentaire : présence des pièces, lisibilité et documents manquants, sans validation juridique.',
     'Préparation de votre dossier de vente : organisation des documents, diagnostics et identification des pièces manquantes.',
     'Relecture de vos documents par l''équipe Leenkey : lecture des pièces disponibles et signalement des éventuels points de vigilance, en plus de l''analyse automatique.',
     'Vérification de votre dossier par l''équipe avant son envoi au notaire, en plus des 2 vérifications de complétude : vous validez ensuite l''envoi.',
     'Accompagnement administratif et organisationnel après l''acceptation de l''offre, comprenant le rappel des échéances importantes et une aide à la préparation des échanges avec le notaire, jusqu''à la signature de l''acte authentique, dans la limite de la durée du forfait souscrit.'
   ], 3, true, 6)
on conflict (code) do update set
  name = excluded.name, tagline = excluded.tagline, price_cents = excluded.price_cents,
  scope = excluded.scope, description = excluded.description, features = excluded.features,
  position = excluded.position, active = excluded.active,
  advisor_interventions = excluded.advisor_interventions;

-- Entitlements: SPEC-V2 section 11 bis, "Droits (plan_entitlements)".
create temporary table seed_entitlements on commit drop as
select p.plan::public.plan_code as plan, f.feature::public.plan_feature as feature
from (values ('accompagne'), ('serenite')) as p(plan)
cross join (values ('advisor'), ('human_price_strategy'), ('human_listing_review'),
                   ('human_offer_analysis'), ('negotiation_support'),
                   -- « Assistant étendu » (DECISIONS.md 2026-12-10): the full
                   -- analysis of the documents, the answers to the buyers from them.
                   ('ai_extended')) as f(feature)
union all
select 'serenite'::public.plan_code, f.feature::public.plan_feature
from (values ('sale_file_building'), ('deep_document_review'),
             ('notary_coordination'), ('closing_follow_up')) as f(feature);

insert into public.plan_entitlements (plan, feature)
select plan, feature from seed_entitlements
on conflict do nothing;

delete from public.plan_entitlements e
where not exists (select 1 from seed_entitlements s where s.plan = e.plan and s.feature = e.feature);
