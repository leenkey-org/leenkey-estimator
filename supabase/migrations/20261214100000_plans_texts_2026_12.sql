-- Texts of the plans reviewed by Cédric on 2026-12-13 (DECISIONS.md
-- 2026-12-13), published with the CGV of 14 December 2026: the assistant by
-- plan (quick read of the documents in Autonomie, « Assistant IA étendu » in
-- the paid plans), the daily limits of the assistant (10 questions, 100 in a
-- paid plan), the secure sending of the file to the notary (every plan), the
-- team check before that sending in Sérénité, and Cédric's wording of the
-- adviser's services. Reference data (CLAUDE.md 5): the same texts as
-- supabase/seed/01_plans.sql, applied on every base that has the plans (an
-- empty base gets them from the seed). Texts only: no price, right,
-- entitlement or permission changes. An order keeps the features it was
-- sold with (subscriptions.plan_snapshot): the orders already made keep theirs.

update public.plans set
  description = E'\nGratuit, sans carte bancaire et sans obligation de passer à une formule payante.',
  features = array[
    'Rapport de valeur de votre bien',
    'Création et publication de votre annonce sur Leenkey avec l''aide de l''IA',
    'Espace personnel et suivi de votre vente',
    'Messagerie et gestion des demandes de visite',
    'Réception des offres d''achat',
    'Accès aux informations communiquées par les acquéreurs',
    'Assistant IA pour vous guider à chaque étape : 10 questions par jour',
    'Checklist et liste des documents à préparer, avec la lecture automatique du type et de la date de validité de chaque document déposé',
    'Envoi sécurisé de votre dossier à votre notaire'
  ]
where code = 'autonomie';

update public.plans set
  description = E'Tout Autonomie, plus :\nForfait fixe par bien · 12 mois d''accompagnement',
  features = array[
    'Un conseiller Leenkey dédié',
    'Aide à la compréhension de votre rapport de valeur et des données du marché immobilier',
    'Relecture et optimisation de votre annonce',
    'Recommandations pour valoriser votre bien et préparer les visites',
    'Suivi des performances de votre annonce et pistes d''amélioration',
    'Outils et conseils méthodologiques pour organiser vos échanges avec les acquéreurs',
    'Aide à la compréhension des informations figurant dans les offres reçues',
    'Aide à la préparation et à l''organisation de vos documents',
    'Assistant IA étendu : analyse complète de vos documents (synthèse, points d''attention, incohérences entre les pièces) et réponses aux questions des acquéreurs à partir des documents que vous partagez',
    'Assistant IA : 100 questions par jour',
    '1 rendez-vous initial de 30 minutes et 4 interventions personnalisées de 20 minutes'
  ]
where code = 'accompagne';

update public.plans set
  description = E'Tout Accompagné, plus :\nForfait fixe par bien · 12 mois d''accompagnement',
  features = array[
    '6 interventions personnalisées de 20 minutes au lieu de 4.',
    '2 vérifications de complétude de votre dossier documentaire : présence des pièces, lisibilité et documents manquants, sans validation juridique.',
    'Préparation de votre dossier de vente : organisation des documents, diagnostics et identification des pièces manquantes.',
    'Relecture de vos documents par l''équipe Leenkey : lecture des pièces disponibles et signalement des éventuels points de vigilance, en plus de l''analyse automatique.',
    'Vérification de votre dossier par l''équipe avant son envoi au notaire, en plus des 2 vérifications de complétude : vous validez ensuite l''envoi.',
    'Accompagnement administratif et organisationnel après l''acceptation de l''offre, comprenant le rappel des échéances importantes et une aide à la préparation des échanges avec le notaire, jusqu''à la signature de l''acte authentique, dans la limite de la durée du forfait souscrit.'
  ]
where code = 'serenite';
