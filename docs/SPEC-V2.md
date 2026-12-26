# Leenkey V2 : spécification complète

**Destinataire :** Claude Code, qui développe la V2 en autonomie.
**Emplacement dans le repo :** `docs/SPEC-V2.md`
**Documents liés :** `CLAUDE.md` (règles du repo, à la racine), `docs/cahier-des-charges.md` (périmètre contractuel), `docs/plan-de-mise-en-oeuvre.md` (planning), `docs/maquettes/` (maquettes de référence).

Ce document est la source de vérité fonctionnelle, technique et visuelle de la V2. Le `CLAUDE.md` donne les règles de travail ; ce document dit **quoi** construire et **à quoi ça doit ressembler**. Ordre de priorité (arbitrage de Younes, 2026-10-05) : pour le fonctionnel, `docs/DECISIONS.md` > ce document > `CLAUDE.md` ; pour les règles techniques et de sécurité, `CLAUDE.md` l'emporte. Le cahier des charges et le plan de mise en œuvre servent uniquement à vérifier le périmètre contractuel. Signaler tout écart dans `docs/DECISIONS.md`.

---

## Sommaire

0. Mode d'emploi pour Claude Code
1. Le produit
2. Utilisateurs, rôles et parcours
3. Architecture technique
4. Modèle de données (DDL)
5. Permissions (RLS)
6. Direction artistique « Façade »
7. Design system : tokens, typographie, composants
8. Écrans : spécification détaillée
9. Moteur d'étapes de vente
10. Messagerie et notifications
11. Paiement Stripe
11 bis. Formules, droits et montée en gamme
12. Assistant IA
13. Offre d'achat et qualification acquéreur
14. Visites
15. Documents et analyse IA
16. Alertes acheteur
17. Back office
18. Emails transactionnels
19. Jobs planifiés
20. SEO, performance, accessibilité
21. Sécurité et RGPD
22. Tests
23. Plan de travail détaillé (tâches par semaine)
24. Contenus attendus du client et placeholders
25. Hors périmètre

---

## 0. Mode d'emploi pour Claude Code

### Comment travailler avec ce document

1. Lire `CLAUDE.md` en entier, puis ce document en entier, avant la première ligne de code.
2. Travailler **dans l'ordre de la section 23**. Chaque tâche a un identifiant (`L1-03`, etc.), des dépendances et des critères d'acceptation.
3. Pour chaque tâche : branche `feature/<id>-<slug>`, PR vers `v2` (la branche de préprod), mise à jour de `docs/CHANGELOG.md` et cochage de la tâche dans `docs/PLANNING.md`.
4. Quand une information manque (contenu client, choix non tranché) : **ne pas bloquer**. Utiliser le placeholder prévu en section 24, le marquer `// TODO(client): ...`, et ajouter une ligne dans `docs/DECISIONS.md` avec la question à poser.
5. Quand une demande sort du périmètre : ne pas l'implémenter, l'ajouter dans `docs/BACKLOG-V3.md`.

### Ce que Claude Code ne peut pas faire seul (actions humaines)

Ces étapes sont faites par Younes. Si elles ne sont pas faites, Claude Code travaille en local avec des valeurs de test et le signale.

| Action | Qui | Quand |
|---|---|---|
| Créer les projets Supabase `leenkey-dev`, `leenkey-staging`, `leenkey-prod` | Younes (prod : compte de Cédric) | Avant L1-01 |
| Créer le compte Stripe Leenkey (au nom de la SAS), les produits et prix en mode test | Younes avec Cédric | Avant L1-26 |
| Créer les clés Resend (L1-09, emails d'auth), Google Maps (L1-16, `DECISIONS.md` 2026-10-26) et Anthropic (L1-28) par environnement | Younes | Avant la tâche concernée |
| Configurer le projet Vercel `leenkey-v2` (branche `v2`) : variables de préprod dans son onglet « Production », dont `NEXT_PUBLIC_ENV=staging`, `PREPROD_USER`, `PREPROD_PASSWORD` | Younes | Avant L1-02 |
| Vérifier le domaine `leenkey.fr` dans Resend | Younes | Avant la mise en production |
| Fournir les contenus client (section 24) | Cédric via Younes | Au kick-off |
| Passer Stripe en mode live, faire le passage en prod | Younes | S10 |

---

## 1. Le produit

### En une phrase

Leenkey est une plateforme de vente immobilière entre particuliers, où chaque annonce est complète, chaque acquéreur est identifié et chaque vente est accompagnée par Leenkey et par un assistant IA.

### Positionnement

- **Ni agence, ni vendeur seul.** Le propriétaire garde la main (« vous gardez les clés »), Leenkey fournit les outils, l'IA et, selon la formule, un conseiller.
- **Forfait fixe par bien, jamais de commission.** Trois formules (contenu exact en section 11 bis) :
  - **Autonomie, gratuit** : « Tous les outils pour vendre vous-même. » Les outils + l'IA.
  - **Accompagné, 990 € TTC** : « Vous vendez. On vous accompagne à chaque étape. » Les outils + l'IA + un conseiller pour les décisions importantes.
  - **Sérénité, 1 500 € TTC** : « On pilote avec vous jusqu'à la signature. » Tout Accompagné + constitution et suivi du dossier jusqu'à la signature définitive.
- **Règle freemium non négociable : aucune étape essentielle de la vente n'est bloquée par un paywall.** Un vendeur Autonomie publie, reçoit des contacts, organise ses visites, reçoit, accepte ou refuse une offre et va jusqu'au bout de sa vente. Les formules payantes vendent de l'expertise, du temps humain et de la prise en charge, pas le droit de terminer sa transaction. La montée en gamme est proposée au moment où le besoin apparaît (déclencheurs contextuels, section 11 bis).
- **Annonces exclusives à Leenkey.** Aucune diffusion vers les portails externes, et rien dans l'interface ne doit laisser croire le contraire.
- **Acquéreurs mieux renseignés, jamais « garantis ».** L'acquéreur crée un compte et renseigne son projet et son financement. Le vendeur voit des statuts factuels (informations déclarées, justificatif fourni, justificatif vérifié). Leenkey ne garantit jamais la solvabilité d'un acquéreur ni l'obtention d'un financement, et le mot « validé » n'est jamais employé pour un financement.

### Ce qui existe déjà (V1)

- Site marketing sur `leenkey.fr` (accueil, concept, investir, tarifs, FAQ : pages HTML statiques), design tokens en place.
- Analyse de valeur (estimateur : données DVF, rapport PDF par email), déployée sur Vercel.
- **Stack V1 : Vite + React 19 + TanStack Router**, endpoints serverless dans `api/`. Contrairement à ce qu'indique le cahier des charges (§5, « Next.js (existant) »), la V1 n'est pas en Next.js : la V2 est un nouveau projet Next.js 15 dans le même repo, qui reprend l'existant en L1-01 (voir `CLAUDE.md` section 16).
- Aucun compte utilisateur, aucune base de données applicative, aucun test.

La V2 **conserve** l'estimateur (moteur inchangé, sous tests de non-régression), les 4 endpoints (`/api/estimate`, `/api/contact`, `/api/send-report`, `/api/dvf-comparables`, en route handlers aux mêmes chemins), les pages marketing, GA4, GTM, Vercel Analytics et les redirections, et construit l'application autour. L'estimateur devient l'entrée du parcours vendeur : à la fin d'une estimation, bouton « Publier ce bien », qui crée un compte et préremplit la fiche du bien.

### Les trois lots

| Lot | Semaines | Contenu |
|---|---|---|
| Lot 1 : socle | S1 à S5 | Reprise de l'existant en Next.js, comptes, fiche du bien, annonce, recherche, messagerie (acquéreurs, puis conseiller en fin de lot), dashboard vendeur avec moteur d'étapes, formules et droits, Stripe, assistant IA (vendeur + admin), back office. Les déclencheurs de montée en gamme (L2-09) et l'export RGPD (L2-10) sont livrés avec le lot 2 |
| Lot 2 : qualification | S6 à S7 | Offre d'achat structurée (co-acquéreurs et SCI compris) avec synthèse automatique par gabarits, qualification acquéreur, assistant IA acquéreur |
| Lot 3 : accompagnement | S8 à S9 | Visites sur invitation (créneaux ponctuels), dossier de vente et partage de documents, analyse IA des documents, alertes acheteur |
| Mise en production | S10 | Recette, durcissement, livraison de la préprod validée le 18 décembre. **Mise en ligne de la V2 le 25 novembre 2026** (décision du 2026-11-17 ; au plus tard le 30 novembre, décision du 2026-10-15, avant le retrait du modèle IA de la V1) en changeant la branche de production du projet Vercel de `leenkey.fr`, jamais par une fusion dans `main` ; les lots suivants sont mis en ligne après validation en préprod (P-05b) |

---

## 2. Utilisateurs, rôles et parcours

### Rôles

| Rôle | Qui | Accès |
|---|---|---|
| `seller` | Propriétaire qui vend | Espace vendeur : biens, annonce, dashboard, documents, visites, offres reçues, formule |
| `buyer` | Acquéreur | Espace acquéreur : profil et financement, favoris, conversations, visites, offres envoyées, alertes |
| `admin` | Cédric et l'équipe Leenkey | Back office complet |
| anonyme | Visiteur | Pages publiques, recherche, annonces publiées, estimateur |

Un profil peut cumuler `seller` et `buyer` (tableau `roles user_role[]`). `admin` est attribué uniquement en base par un admin existant ou par seed.

### Parcours vendeur

Le parcours suit les six étapes de vente de la section 9, identiques dans leur logique pour les trois formules. Le dashboard répond toujours à quatre questions : où j'en suis, ce que j'ai déjà fait, ce qu'il me reste à faire, ma prochaine action.

1. Estimation sur l'estimateur existant (anonyme).
2. « Publier ce bien » → inscription avec rôle `seller`. Formule Autonomie par défaut.
3. Fiche du bien en 4 étapes, préremplie depuis l'estimation.
4. Prévisualisation → « Envoyer en validation ». Statut `pending`. Leenkey relit sous 24 h.
5. L'admin valide → `published`. Email au vendeur. Le moteur d'étapes avance.
6. À tout moment, et surtout aux moments clés (annonce prête, offre reçue, offre acceptée), le vendeur se voit proposer une formule payante. S'il souscrit : paiement Stripe, conversation « Mon conseiller Leenkey » ouverte, dossier créé côté back office.
7. Contacts, conversations, visites, offres, préparation avec le notaire, signature, puis bilan de la vente.

### Parcours acquéreur

1. Recherche (anonyme) → page annonce.
2. Action « Contacter », « Sauvegarder », « Demander une visite » ou « Faire une offre » → inscription avec rôle `buyer`.
3. Onboarding acquéreur : projet (résidence principale, secondaire, investissement), situation, financement (apport, prêt, accord de principe).
4. Premier message au vendeur → conversation.
5. Invitation à visiter reçue du vendeur → réservation d'un créneau.
6. Offre d'achat structurée → le vendeur la reçoit avec une synthèse.

### Parcours admin

1. Tableau de bord : ce qui attend une action.
2. Validation des annonces avec pré-analyse IA.
3. Suivi des dossiers d'accompagnement (formules payantes et demandes « parler à un conseiller »).
4. Modération des signalements.
5. Gestion de la base de connaissances de l'assistant (lecture et import en V2, édition en V3).

---

## 3. Architecture technique

### Stack

Voir `CLAUDE.md` section 2. Résumé : Next.js 15 (App Router, TypeScript strict), Tailwind + shadcn/ui, Supabase (Postgres, Auth, Storage, Realtime, pgvector), Stripe Checkout, Anthropic API, Resend + React Email, Google Maps (cartes) et Base Adresse Nationale (adresses), Vercel Pro, Zod, Vitest, Playwright.

### Embeddings de la base de connaissances

L'API Anthropic ne fournit pas d'embeddings. Utiliser le modèle **`gte-small` intégré à Supabase** (Edge Function avec `Supabase.ai.Session('gte-small')`), dimension **384**. Avantages : aucun fournisseur de plus, aucune clé de plus, gratuit dans le quota Supabase. La colonne est donc `embedding vector(384)`. Si la qualité de recherche est insuffisante en recette, la question sera posée dans `DECISIONS.md` (option : Voyage AI).

### Modèles IA

Déclarés dans `core/ai/models.ts`, jamais en dur ailleurs :

```ts
export const MODELS = {
  fast: process.env.AI_MODEL_FAST ?? 'claude-sonnet-5-5',           // conversation, suggestions, pré-analyse
  smart: process.env.AI_MODEL_SMART ?? 'claude-opus-5-5',           // analyse de documents, explication d'une offre, résumé du jour admin
  quick: process.env.AI_MODEL_QUICK ?? 'claude-haiku-5-5',          // lecture rapide d'un document sans `ai_extended` (DECISIONS.md 2026-12-10)
} as const;
```

Identifiants vérifiés le 2026-10-05 sur la documentation Anthropic (platform.claude.com, « Models overview » et « Model deprecations »), puis le 2026-10-15. Décision du 2026-10-15 (remplace celle du 2026-10-08) : **Claude Sonnet 5.5** (`claude-sonnet-5-5`, 2 $ / 10 $ par million de tokens) pour la conversation, les suggestions et la pré-analyse, où la vitesse compte ; **Claude Opus 5.5** (`claude-opus-5-5`, 4 $ / 20 $) pour les analyses à faible volume où une erreur coûte cher : documents du dossier de vente (L3-05), explication d'une offre à la demande (L2), résumé du jour admin (L1-30). Opus 5.5 réfléchit toujours (non désactivable) : régler l'effort explicitement (défaut `medium`). Claude Haiku 4.5 et `claude-sonnet-5` ne sont pas utilisés. Vérifier la page des dépréciations avant la mise en ligne (P-05b).

Les identifiants sont surchargeables par variables d'environnement pour pouvoir changer de modèle sans déploiement de code.

### Schéma des flux

```
Navigateur
  ├─ Server Components ──► queries.ts ──► Supabase (session utilisateur, RLS)
  ├─ Server Actions ─────► actions.ts ──► Zod ──► Supabase (session utilisateur, RLS)
  ├─ Route /api/ai/chat ─► core/ai ─────► Anthropic (streaming) + outils ──► Supabase
  └─ Realtime ───────────► Supabase Realtime (messages, notifications)

Stripe ──webhook──► /api/webhooks/stripe ──► Supabase (service role, idempotent)
Vercel Cron ──────► /api/cron/* ─────────► Supabase (service role)
Resend ◄────────── core/notifications (file notifications → emails)
FCM ◄───────────── /api/cron/send-push ◄── pg_net (déclencheur sur notifications) : push vers l'application mobile
```

### Application mobile (APP-01, `DECISIONS.md` 2026-11-29)

Une seule application iOS et Android, pour les vendeurs et les acquéreurs (mêmes comptes et mêmes rôles que le site) : le site `https://leenkey.fr` dans une coque Expo (`mobile-app/`, projet npm séparé construit par EAS, identifiant `fr.leenkey.app` ; `DECISIONS.md` 2026-12-25, à la place de la coque Capacitor du 2026-11-29), avec les fonctions du téléphone qu'Apple demande (règle 4.2) : notifications push (section 10), appareil photo et photos pour les champs de fichier existants, session conservée, liens de `leenkey.fr` (emails) qui ouvrent l'application (liens universels et App Links, fichiers de `/.well-known/`). `leenkey.fr` reste dans l'application ; toute autre adresse s'ouvre dans le navigateur du téléphone. **Une formule s'achète sur le site, jamais dans l'application** (`DECISIONS.md` 2026-12-23) : l'application montre la formule en vigueur, ses factures et la rétractation, sans prix d'une formule non achetée, sans bouton d'achat et sans proposition de formule ; une formule achetée sur le site y est active comme partout ; les emails qui mènent à une commande passent par `/souscrire`, que l'application n'ouvre pas. Le user agent de l'application finit par `LeenkeyApp` : Google Analytics ne s'y charge pas et le bandeau des cookies n'y paraît pas. Le site et la coque se parlent par le contrat de `core/native/bridge.ts`. Construction par EAS, publication, réglages Expo, Firebase et Apple : `docs/APPLICATION-MOBILE.md`.

### Routes applicatives

```
(public)
  /                         accueil (existant, enrichi)
  /estimer                  estimateur (existant)
  /acheter                  recherche liste + carte
  /annonce/[slug]           page annonce publique
  /vendre                   les deux façons de vendre : la valorisation gratuite ou l'annonce directe, liens « Vendre » et « Vendre mon bien » (DECISIONS 2026-10-26)
  /concept, /tarifs, /faq, /investir, /qui-sommes-nous   pages du site, refaites en V2 (L1-41 à L1-43), dans la direction de la V1 (L1-50)
  /contact                  formulaire de contact de l'accueil sur sa propre page, lien « Contact » du menu (L1-45)
  /mentions-legales, /cgu, /confidentialite, /cgv, /cookies, /signalement, /intelligence-artificielle
(auth)
  /inscription, /connexion, /mot-de-passe-oublie, /reinitialiser, /confirmation (lien des emails), /conditions
(app)  — connecté
  /vendeur                  dashboard vendeur
  /vendeur/biens/nouveau    création de bien (étapes)
  /vendeur/biens/[id]       fiche du bien (onglets : infos, photos, annonce, documents, visites, offres) ; /photos, /annonce
  /vendeur/biens/[id]/modifier/caracteristiques, /modifier/annonce   modification d'une annonce envoyée, en ligne ou en pause (L1-14b)
  /vendeur/dossier          dossier de vente : fiche du bien et documents (onglet « Dossier », L1-14a et L3-04)
  /vendeur/formule          choix et gestion de la formule
  /vendeur/biens/[id]/intervention   demander une intervention du conseiller, compteur de la formule (2026-11-23)
  /acquereur                accueil acquéreur (favoris, conversations, visites, offres)
  /acquereur/favoris        biens sauvegardés (onglet « Favoris », L1-18)
  /acquereur/profil         projet et financement
  /acquereur/alertes
  /messages                 liste des conversations (dont « Mon conseiller Leenkey » pour les formules payantes)
  /messages/[id]            conversation
  /messages/nouveau?annonce= premier message d'un acquéreur depuis une annonce (« Contacter le vendeur », « Demander une visite » avec &visite=1, L1-21)
  /offres/nouvelle?listing= formulaire d'offre (L2)
  /offres/[id]              détail d'une offre
  /visites/reserver/[token] réservation d'un créneau sur invitation (L3)
  /assistant                assistant plein écran (mobile)
  /compte                   paramètres, notifications, suppression de compte
(admin)
  /admin                    tableau de bord
  /admin/annonces
  /admin/annonces/[id]
  /admin/utilisateurs
  /admin/utilisateurs/[id]
  /admin/dossiers
  /admin/messages           conversations conseiller avec les clients
  /admin/messages/interventions   interventions du conseiller : demandes, rendez-vous initiaux, compteur (2026-11-23)
  /admin/dossiers/[id]
  /admin/offres
  /admin/signalements
  /admin/assistant          base de connaissances + journal des conversations
api
  /api/ai/chat              streaming assistant
  /api/webhooks/stripe
  /api/cron/*
  /api/og/[slug]            image Open Graph d'une annonce
```

---

## 4. Modèle de données (DDL)

Migrations dans `supabase/migrations/`. Le DDL ci-dessous est la cible ; le découper en migrations par tâche (section 23). Toute table a ses RLS dans la même migration (section 5).

### Enums

```sql
create type user_role        as enum ('seller','buyer','admin');
create type plan_code        as enum ('autonomie','accompagne','serenite');
create type property_type    as enum ('appartement','maison','terrain','autre');
create type listing_status   as enum ('draft','pending','published','paused','suspended','sold','rejected');
-- 'suspended' : posé et levé uniquement par l'admin (listing_suspend / listing_unsuspend) ; le vendeur ne peut pas en sortir
create type offer_status     as enum ('draft','submitted','viewed','accepted','declined','expired','withdrawn','superseded');
create type visit_status     as enum ('requested','confirmed','done','cancelled');
create type case_status      as enum ('new','in_progress','closed');
create type case_source      as enum ('plan_purchase','assistant_handoff','manual');
create type financing_status as enum ('not_provided','declared','document_provided','document_checked');
create type acquisition_mode   as enum ('own_name','joint','sci','other');
create type financing_mode     as enum ('no_loan','loan');
create type financing_progress as enum ('not_presented','simulation_done','broker_consulted','agreement_in_principle','other');
create type financing_document_type as enum ('accord_principe','attestation_courtier','simulation_bancaire','preuve_fonds_propres','autre');
-- Vérification d'identité avant visite (DECISIONS.md 2026-11-23) ; jamais « validé »
create type identity_document_type as enum ('carte_identite','passeport','titre_sejour');
create type identity_status as enum ('not_provided','provided','checked');
create type conversation_kind as enum ('listing','advisor');
create type plan_feature as enum ('advisor','human_price_strategy','human_listing_review','human_offer_analysis','negotiation_support','sale_file_building','deep_document_review','notary_coordination','closing_follow_up',
                                  -- « Assistant étendu » (DECISIONS.md 2026-12-10) : analyse complète des documents, réponses aux acquéreurs à partir d'eux
                                  'ai_extended');
-- Interventions du conseiller (DECISIONS.md 2026-11-23)
create type advisor_intervention_status as enum ('requested','scheduled','done','cancelled');
create type advisor_intervention_reason as enum ('initial_meeting','price_strategy','listing','visits','offer','documents','other');
create type buyer_project    as enum ('residence_principale','residence_secondaire','investissement');
create type document_type    as enum ('dpe','amiante','plomb','electricite','gaz','termites','erp','carrez',
                                      'titre_propriete','taxe_fonciere','pv_ag','reglement_copro',
                                      'appel_charges','facture_travaux','autre',
                                      -- L3-04 (DECISIONS.md 2026-11-18)
                                      'assainissement','carnet_entretien','fiche_synthetique','pre_etat_date','certificat_urbanisme',
                                      -- dossier par catégories et par étapes (DECISIONS.md 2026-11-23)
                                      'plan_pluriannuel_travaux','etat_date',
                                      -- DDT déposé en une fois, niveau A (DECISIONS.md 2026-11-23) : le fichier
                                      -- unique du diagnostiqueur ; jamais une ligne de la liste
                                      'ddt',
                                      -- audit énergétique (DECISIONS.md 2026-11-26) : demandé pour une maison ou un
                                      -- autre bien hors copropriété classé E, F ou G, facultatif sinon (configuration)
                                      'audit_energetique',
                                      -- documents locatifs d'un bien vendu loué (DECISIONS.md 2026-12-05) : demandés par la
                                      -- liste du dossier pour un bien « Loué » seulement (code, jamais une règle des diagnostics)
                                      'bail','quittances_loyer','etat_des_lieux',
                                      -- DECISIONS.md 2026-12-13 : l'avant-contrat signé (compromis ou promesse), déposé une
                                      -- fois signé par toutes les parties, coche « Avant-contrat signé » ; l'attestation
                                      -- d'entretien de la chaudière (annuelle, « À actualiser » après 12 mois). Jamais demandés
                                      -- par la liste du dossier ; l'avant-contrat hors du dossier notaire (« Avant la signature »)
                                      'avant_contrat','entretien_chaudiere');
-- Règles des diagnostics (DECISIONS.md 2026-11-27) : exigence d'une version, étape de la vente
-- qu'un diagnostic obligatoire manquant bloque (dans cet ordre ; offer et agreement : aucun contrôle en phase 1)
create type diagnostic_requirement as enum ('required','optional','not_applicable');
create type diagnostic_stage as enum ('none','publication','first_visit','offer','agreement');
create type notification_channel as enum ('in_app','email');
```

### Utilisateurs

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text, last_name text, phone text,
  avatar_path text,
  roles user_role[] not null default '{}',
  ai_messages_today int not null default 0,
  ai_messages_date date,                -- jour (Europe/Paris) du compteur ; remise à zéro à la lecture si différent du jour
  suspended_at timestamptz,             -- suspension du compte par l'admin (fonction admin_suspend_user)
  suspension_reason text,
  notification_prefs jsonb not null default '{"email_messages":true,"email_offers":true,"email_alerts":true}',
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  deleted_at timestamptz
);

create table buyer_profiles (
  profile_id uuid primary key references profiles(id) on delete cascade,
  project buyer_project,
  target_cities text[],
  budget_max_cents bigint,
  down_payment_cents bigint,
  loan_needed boolean,
  loan_amount_cents bigint,
  financing_status financing_status not null default 'not_provided',
  current_financing_document_id uuid,  -- FK vers financing_documents(id), ajoutée en L2-02 avec la table
  situation_note text,                 -- texte libre court, 280 car. max
  updated_at timestamptz
);
```

Statuts de financement, libellés affichés et sens (à reprendre mot pour mot) :

| Statut | Libellé | Sens |
|---|---|---|
| `not_provided` | Financement non renseigné | L'acquéreur n'a rien indiqué |
| `declared` | Informations déclarées | Projet, budget, apport et besoin de prêt renseignés par l'acquéreur lui-même |
| `document_provided` | Justificatif fourni | Un justificatif a été transmis, pas encore contrôlé |
| `document_checked` | Justificatif vérifié | Leenkey a contrôlé la présence du document et sa cohérence apparente avec les informations déclarées |

Mention obligatoire partout où un statut de financement est affiché à un vendeur (infobulle ou ligne sous le badge) : « Leenkey vérifie la présence et la cohérence apparente des justificatifs transmis. Leenkey ne garantit ni l'obtention du financement ni la solvabilité de l'acquéreur. »

Justificatifs acceptés : accord de principe bancaire, attestation d'un courtier, simulation ou offre bancaire nominative de moins de 3 mois environ, preuve de fonds propres (attestation bancaire) en cas d'achat comptant total ou partiel. Le contrôle signale un justificatif daté de plus de 3 mois (à confirmer par Cédric pour les types autres que la simulation, voir `DECISIONS.md`).

Justificatifs de financement (table créée en L2-02, lot 2) :

```sql
create table financing_documents (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles(id) on delete cascade,
  type financing_document_type not null,
  document_date date,                  -- date figurant sur le justificatif (alerte au-delà de 3 mois) ; not null en base (L2-02)
  storage_path text not null,          -- bucket 'documents', privé : {buyer_id}/financing/{uuid}.pdf
  mime_type text not null,
  size_bytes int not null,
  checked_at timestamptz,              -- contrôle par Leenkey : présence + cohérence apparente
  checked_by uuid references profiles(id),
  check_note text,                     -- note interne admin, jamais visible par l'acquéreur ni le vendeur
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
alter table buyer_profiles add constraint buyer_profiles_current_doc_fk
  foreign key (current_financing_document_id) references financing_documents(id);
```

Pièce d'identité d'un acquéreur, demandée avant une visite (ajoutée le 2026-11-23, `DECISIONS.md`, section 14) :

```sql
-- UNE pièce par acquéreur (celle en attente ou vérifiée). Rien n'est lu de la pièce : ni numéro, ni date.
-- Statut (identity_status) calculé : pièce vérifiée = checked ; en attente = provided ; sinon not_provided.
-- Jamais lue par l'assistant ni par l'analyse des documents (table à part de `documents`).
create table identity_documents (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles(id) on delete cascade,
  type identity_document_type not null,
  storage_path text not null unique,   -- bucket 'documents', privé : {buyer_id}/identity/{uuid}.pdf|jpg
  mime_type text not null,
  size_bytes int not null,             -- 5 Mo au plus, comme un justificatif de financement
  checked_at timestamptz,              -- « Identité vérifiée par Leenkey »
  refused_at timestamptz,
  refusal_reason text,                 -- motif lu par l'acquéreur (3 à 1 000 caractères)
  withdrawn_at timestamptz,            -- retirée ou remplacée par l'acquéreur, ou compte fermé
  decided_by uuid references profiles(id),  -- équipe seulement (lecture par colonne)
  team_note text,                      -- note interne, équipe seulement
  file_deleted_at timestamptz,         -- fichier supprimé dès la décision ou le retrait
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create unique index identity_documents_current_idx on identity_documents (buyer_id)
  where refused_at is null and withdrawn_at is null;
```

Un acquéreur peut avoir plusieurs justificatifs dans le temps ; `buyer_profiles.current_financing_document_id` pointe vers celui en vigueur. `financing_status` passe à `document_provided` au dépôt et à `document_checked` quand l'admin marque le justificatif comme vérifié (fonction SQL `financing_document_check`, admin uniquement, écrite dans `audit_log`). Libellé affiché après contrôle : « Contrôlé par Leenkey le JJ/MM/AAAA ».

Création automatique d'une ligne `profiles` à l'inscription par trigger sur `auth.users`.

### Biens et annonces

```sql
create table properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id),
  type property_type not null,
  address_line text not null,
  postal_code text not null,
  city text not null,
  district text,                        -- quartier affiché publiquement
  location geography(point, 4326),      -- précise, jamais exposée publiquement
  public_location geography(point, 4326), -- floutée à ~200 m pour l'affichage
  surface_m2 numeric(7,2) not null,
  carrez_m2 numeric(7,2),
  rooms int not null,
  bedrooms int,
  floor int, floors_total int,
  has_elevator boolean, has_balcony boolean, has_terrace boolean,
  has_garden boolean, has_parking boolean, has_cellar boolean,
  orientation text,
  build_year int,
  is_new_build boolean not null default false,  -- neuf ou VEFA : frais d'acquisition indicatifs différents
  dpe_class char(1) check (dpe_class in ('A','B','C','D','E','F','G')),
  ges_class char(1) check (ges_class in ('A','B','C','D','E','F','G')),
  heating text,
  charges_monthly_cents int,           -- charges courantes de copropriété : saisies et affichées par an, stockées par mois (douzième arrondi au centime, DECISIONS.md 2026-12-20)
  property_tax_yearly_cents int,
  copro_lots int,
  -- « Ce bien est-il en copropriété ? » (DECISIONS.md 2026-11-26) : réponse du vendeur pour une maison
  -- ou un autre bien ; toujours vrai pour un appartement, faux pour un terrain (déclencheur
  -- properties_coownership). Hors copropriété : ni charges, ni lots, ni surface Carrez. Jamais public.
  is_coownership boolean not null default false,
  -- « Un litige est-il en cours dans la copropriété ? » (DECISIONS.md 2026-12-04) : réponse du vendeur
  -- à l'étape 2, bloc « Charges et copropriété » ; null tant qu'il n'a pas répondu ; effacée hors
  -- copropriété (properties_coownership). Comparée à l'analyse des PV d'AG (fait procedure_en_cours).
  -- Lue par le vendeur et l'équipe, jamais publique.
  coownership_dispute boolean,
  -- « À la vente, le bien sera : » Libre / Loué (DECISIONS.md 2026-12-05, avenant n° 2) : étape 2 et
  -- « Modifier les caractéristiques », tout type sauf le terrain (effacée par properties_occupancy) ;
  -- null tant que le vendeur n'a pas répondu ; jamais exigée pour l'envoi. Publique par
  -- public_listing_occupancy (« Libre à la vente » / « Vendu loué »).
  occupancy text check (occupancy in ('libre','loue')),
  -- « Pour vous, ce bien est : » (DECISIONS.md 2026-12-05) : indépendante de l'occupation, pas pour un
  -- terrain ; jamais publique (situation fiscale du vendeur).
  residence_use text check (residence_use in ('principale','secondaire','locative')),
  -- DPE (L1-65) : exemption et son motif, ou date, fourchette des dépenses annuelles et année des prix ;
  -- exigés pour l'envoi en validation (property_dpe_issue), jamais pour un brouillon ; pas pour un terrain
  dpe_exempt boolean not null default false,
  dpe_exemption_reason text,            -- 3 à 300 caractères, seulement si dpe_exempt ; lu par l'équipe, jamais public
  dpe_date date,                        -- valable du 1er juillet 2021, 10 ans
  energy_cost_min_cents int, energy_cost_max_cents int,   -- min <= max
  energy_price_year smallint,           -- « prix moyens des énergies indexés au 1er janvier [année] »
  -- L1-66 : numéro du DPE à l'ADEME (jamais public : il donne l'adresse), type de DPE, chiffres de l'étiquette
  dpe_number text check (dpe_number ~ '^[0-9]{4}[A-Z][0-9]{7}[A-Z]$'),
  dpe_kind text not null default 'logement' check (dpe_kind in ('logement','tertiaire')),  -- tertiaire : type « autre » seulement
  energy_kwh_m2_year int,               -- consommation d'énergie primaire, kWh/m²/an
  ges_kg_m2_year int,                   -- émissions, kg CO₂/m²/an
  estimation_id uuid,                   -- lien vers estimations(id) (FK ajoutée avec la table estimations, L1-04)
  estimation_value_cents bigint,
  estimation_low_cents bigint, estimation_high_cents bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  deleted_at timestamptz
);

create table estimations (               -- analyses de valeur faites sur l'estimateur (V1 reprise)
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete set null,  -- rattachée au compte à l'inscription
  input jsonb not null,                 -- saisies du wizard
  result jsonb not null,                -- sortie du moteur estimation.ts (valeur, fourchette, comparables)
  value_cents bigint, low_cents bigint, high_cents bigint,
  email text,                           -- adresse saisie pour recevoir le rapport (facultative)
  claim_token text unique,              -- jeton aléatoire renvoyé au navigateur pour rattacher l'estimation après inscription
  created_at timestamptz not null default now()
);
-- Écrite par /api/estimate via la fonction estimation_record() (security definer, pas de clé service role) ; rattachée au compte par estimation_claim(token).
-- RGPD : estimations anonymes (sans profile_id) supprimées après 12 mois, chaque nuit (estimations_purge, DECISIONS 2026-11-09).
alter table properties add constraint properties_estimation_fk foreign key (estimation_id) references estimations(id);

create table listings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references properties(id),
  slug text not null unique,            -- ex: appartement-3-pieces-savigny-sur-orge-lk0142
  reference text not null unique,       -- ex: LK-0142
  title text not null,
  description text not null,
  price_cents bigint not null,
  status listing_status not null default 'draft',
  rejection_reason text,
  submitted_at timestamptz, published_at timestamptz, sold_at timestamptz,
  suspended_at timestamptz,
  suspension_reason text,               -- motif admin, communiqué au vendeur par email
  sold_price_cents bigint,              -- prix de vente final saisi au passage en « vendu » (facultatif)
  review jsonb,                         -- pré-analyse admin calculée à la soumission (section 12)
  summary text,                         -- résumé de l'assistant (L2-05), régénéré à chaque modification
  summary_requested_at timestamptz,     -- demande de résumé posée par la base (mise en ligne, modification), close par la tâche planifiée
  views_count int not null default 0,
  -- Mise en conformité demandée par l'équipe (DECISIONS.md 2026-11-22) : écrites par
  -- listing_compliance_request / listing_compliance_clear seulement, lues par le vendeur et l'admin
  compliance_requested_at timestamptz, compliance_due_at timestamptz,   -- date limite : demande + 7 jours
  compliance_reason text,               -- motif de l'équipe, lu par le vendeur
  compliance_reminded_at timestamptz,   -- rappel envoyé 2 jours avant la date limite
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  deleted_at timestamptz
);

create table photos (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  storage_path text not null,           -- bucket 'photos'
  width int, height int,
  position int not null,
  is_cover boolean not null default false,
  caption text,
  created_at timestamptz not null default now()
);

create table listing_views (             -- agrégation des vues, pas de tracking individuel
  listing_id uuid references listings(id) on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (listing_id, day)
);

create table listing_revisions (         -- historique simplifié : quels champs ont changé, quand, par qui
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  changed_by uuid not null references profiles(id),
  field text not null check (field in ('price','description','title','photo')),  -- 'photo' : {id, caption} avant / après (L1-35)
  old_value jsonb,                      -- ancienne valeur brute (le prix en centimes, le texte tel quel)
  new_value jsonb,
  reason text,                          -- motif d'une modification faite par l'équipe depuis le back office, lu par le vendeur (L1-30e, DECISIONS.md 2026-11-24)
  created_at timestamptz not null default now()
);
-- Alimentée par trigger sur listings et photos quand l'annonce est en ligne ou en pause (une annonce en pause revient en ligne sans relecture), pour une modification faite avec une session (le seed et les scripts ne sont pas suivis ; L1-35, DECISIONS.md 2026-11-13). Pas de diff visuel : une liste chronologique « champ · ancienne → nouvelle valeur ».
create index on listing_revisions (listing_id, created_at desc);

-- Listes de favoris nommées par le compte (DECISIONS.md 2026-11-26) : 20 au plus par compte (trigger), un nom par compte sans tenir compte de la casse.
create table favorite_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create unique index on favorite_lists (owner_id, lower(btrim(name)));

create table favorites (
  buyer_id uuid references profiles(id) on delete cascade,
  listing_id uuid references listings(id) on delete cascade,
  list_id uuid references favorite_lists(id) on delete set null,  -- une seule liste au plus ; supprimer la liste garde le favori
  created_at timestamptz not null default now(),
  primary key (buyer_id, listing_id)
);
```

Référence `LK-XXXX` : séquence Postgres dédiée, formatée sur 4 chiffres.

### Formules, droits et paiements

```sql
create table plans (
  code plan_code primary key,
  name text not null,
  tagline text not null,                -- ex: « Tous les outils pour vendre vous-même. »
  price_cents int not null,             -- TTC
  stripe_price_id text,                 -- null pour autonomie
  scope text not null default 'property' check (scope in ('property','account')), -- réservé : formule investisseur
  description text not null,
  features text[] not null,             -- liste affichée sur la page formules
  position int not null,
  active boolean not null default true,
  advisor_interventions int check (advisor_interventions > 0)  -- interventions du conseiller vendues par bien ; null : aucune (seed : 4, 6 ; DECISIONS.md 2026-11-23)
);

-- Règles du DPE (L1-66) : lues par property_dpe_issue et par le formulaire, modifiées en base par l'équipe
-- (les règles changent de nouveau le 1er janvier 2027) ; premières lignes posées par la migration.
create table dpe_rules (
  kind text primary key check (kind in ('logement','tertiaire')),
  valid_from date,                      -- un DPE antérieur est refusé (null : pas de date plancher)
  validity_years smallint not null,
  costs_required boolean not null,      -- fourchette des dépenses et année des prix
  figures_required boolean not null,    -- consommation et émissions
  excessive_classes text[] not null default '{}',  -- « Logement à consommation énergétique excessive »
  figures_public boolean not null default false,   -- consommation et émissions sur l'annonce (Q78)
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create table dpe_exemption_reasons (     -- motifs d'exemption proposés au vendeur (« Autre motif » reste libre)
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  position int not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table plan_entitlements (         -- droits fonctionnels par formule (le code ne teste jamais un nom de formule)
  plan plan_code references plans(code),
  feature plan_feature not null,
  primary key (plan, feature)
);

create table subscriptions (             -- formule active d'un bien
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  owner_id uuid not null references profiles(id),
  plan plan_code not null,
  amount_paid_cents int not null default 0,
  discount_cents int not null default 0,          -- réservé : remise multi-biens
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  stripe_promotion_code text,                     -- réservé : codes promo Stripe
  activated_at timestamptz not null default now(),
  ends_at timestamptz,                            -- 12 mois à partir du début de l'accompagnement (DECISIONS 2026-12-13) : posé par stripe_checkout_complete (plan_term_start : le paiement avec démarrage immédiat, sinon le lendemain de la fin du délai de rétractation, même heure à Paris) ; à défaut activated_at + 12 mois (trigger, abonnements antérieurs) ; à l'échéance, retour en Autonomie ; = activated_at : paiement gardé sans activer la formule, à vérifier par l'équipe (L1-26)
  replaced_by uuid references subscriptions(id),  -- upgrade : nouvel abonnement, les 12 mois repartent ; remis à null quand le vendeur renonce au passage seul (2026-11-26)
  refunded_at timestamptz,
  -- Vente conforme (L1-40, décision du 2026-10-15)
  plan_snapshot jsonb,                            -- fiche formule acceptée à la commande (nom, prix TTC, prestations, version des CGV)
  early_start_requested_at timestamptz,           -- case « démarrage immédiat » cochée ; sinon prestations humaines à partir du 15e jour
  withdrawal_requested_at timestamptz,            -- bouton « Renoncer au contrat » (14 jours) ; la formule ne donne plus aucun droit dès cette date (2026-11-26) ; remboursement par Cédric dans Stripe sous 14 jours
  withdrawal_reverts_to uuid references subscriptions(id)  -- rétractation d'un passage seul (2026-11-26) : l'abonnement remplacé, de nouveau en vigueur dès la demande ; null = tout est renoncé
);
-- Formule en cours d'un bien : property_current_plan(property_id) = abonnement ni remplacé, ni remboursé, ni renoncé (withdrawal_requested_at), ni échu, sinon 'autonomie'.

create table legal_acceptances (          -- acceptations datées et versionnées (L1-09 à l'inscription, L1-40 à la commande)
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  document text not null check (document in ('cgu','cgv','privacy')),
  version text not null check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),  -- date de la version publiée du texte
  context text not null check (context in ('signup','update','checkout')),  -- update : nouvelle version acceptée (DECISIONS 2026-10-16)
  subscription_id uuid references subscriptions(id),
  accepted_at timestamptz not null default now()
);

create table stripe_events (             -- idempotence
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now(),
  payment_intent_id text,                 -- L1-26 : un remboursement arrivé avant son paiement est retrouvé
  refunded_cents int,
  fully_refunded boolean
);

create table credit_notes (              -- avoirs Stripe des remboursements (DECISIONS.md 2026-11-25)
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references subscriptions(id),
  stripe_credit_note_id text not null unique,
  number text not null,
  amount_cents int not null check (amount_cents >= 0),
  pdf_url text,                           -- PDF de Stripe (https) ; dans le mock des tests, une adresse jamais appelée
  issued_at timestamptz not null,
  refund_emailed_at timestamptz,          -- email « Confirmation de votre remboursement » remis au service d'envoi : définitif (DECISIONS.md 2026-11-26)
  refund_email_claimed_at timestamptz,    -- un envoi l'a pris, pour 10 minutes ; repris ensuite s'il n'a pas abouti
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table upgrade_prompts (           -- déclencheurs de montée en gamme affichés
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  trigger_code text not null,           -- voir section 11 bis
  target_plan plan_code not null,
  shown_at timestamptz not null default now(),
  dismissed_at timestamptz,
  clicked_at timestamptz,
  unique (property_id, trigger_code)
);
```

**Extensibilité demandée par le client** : la formule reste rattachée au bien, mais rien dans le code ne doit l'empêcher d'introduire plus tard une remise multi-biens ou une formule investisseur. Conséquences :
- Les droits se testent uniquement par `hasEntitlement(propertyId, feature)` (`leenkey/billing/entitlements.ts`, qui appelle la fonction SQL `has_entitlement(property, feature)` : propriétaire du bien et admins seulement), jamais par `plan === 'serenite'`. Dans `leenkey/` et non `core/` : la fonction connaît le bien (CLAUDE.md section 3, L1-33).
- Les prix viennent de `plans` et de Stripe, jamais du code.
- Le checkout accepte des codes promo Stripe (`allow_promotion_codes`) et enregistre la remise.
- `plans.scope` et `subscriptions.discount_cents` existent dès la V2 sans être utilisés.

### Moteur d'étapes

```sql
create table sale_steps (                -- modèle, chargé par seed
  id uuid primary key default gen_random_uuid(),
  plan plan_code not null,
  code text not null,                   -- 'prepare', 'publish', 'contacts_visits', 'offers', 'notary', 'closing'
  position int not null,
  title text not null,
  description text not null,
  owner text not null check (owner in ('seller','leenkey','both')),   -- qui agit, pour cette formule
  auto_trigger text,                    -- événement qui la complète, ex: 'listing.published'
  unique (plan, code)
);

create table sale_step_tasks (           -- tâches modèle par étape
  id uuid primary key default gen_random_uuid(),
  step_id uuid not null references sale_steps(id) on delete cascade,
  code text not null,
  title text not null,
  auto_trigger text,                    -- ex: 'document.uploaded:dpe'
  required boolean not null default true, -- tâche obligatoire pour passer à l'étape suivante (les tâches dont owner = 'leenkey' ne bloquent jamais)
  position int not null,
  owner text check (owner in ('seller','leenkey','both')),  -- qui coche la tâche ; vide : owner de l'étape (DECISIONS 2026-10-15)
  unique (step_id, code)
);

create table sale_progress (             -- instance par bien
  property_id uuid primary key references properties(id) on delete cascade,
  plan plan_code not null default 'autonomie',
  current_step_code text not null,
  started_at timestamptz not null default now(),
  updated_at timestamptz
);

create table sale_task_status (
  property_id uuid references properties(id) on delete cascade,
  task_id uuid references sale_step_tasks(id) on delete cascade,
  done_at timestamptz,
  done_by uuid references profiles(id),
  primary key (property_id, task_id)
);
```

### Messagerie

Une seule mécanique pour deux types de conversation : vendeur ↔ acquéreur sur une annonce (`listing`), et vendeur ↔ équipe Leenkey sur un bien (`advisor`, formules payantes).

```sql
create table conversations (
  id uuid primary key default gen_random_uuid(),
  kind conversation_kind not null default 'listing',
  property_id uuid not null references properties(id),
  listing_id uuid references listings(id),        -- obligatoire si kind = 'listing'
  seller_id uuid not null references profiles(id),
  buyer_id uuid references profiles(id),          -- obligatoire si kind = 'listing', null si 'advisor'
  last_message_at timestamptz,
  seller_last_read_at timestamptz,
  buyer_last_read_at timestamptz,
  leenkey_last_read_at timestamptz,               -- lecture côté équipe Leenkey (advisor)
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'listing' and listing_id is not null and buyer_id is not null)
      or (kind = 'advisor' and buyer_id is null))
);
create unique index on conversations (listing_id, buyer_id) where kind = 'listing';
create unique index on conversations (property_id) where kind = 'advisor';

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references profiles(id),  -- pour 'advisor', un admin écrit au nom de « l'équipe Leenkey »
  body text not null check (char_length(body) between 1 and 4000),
  kind text not null default 'text' check (kind in ('text','system','visit_invite','offer_notice','assistant_handoff')),
  meta jsonb,
  ai_suggested boolean not null default false,
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations(id),
  reporter_id uuid not null references profiles(id),
  reason text not null,
  resolved_at timestamptz, resolved_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- « Supprimer la conversation » pour soi (DECISIONS.md 2026-12-09, section 8.6) :
-- la conversation quitte la liste de profile_id tant qu'aucun message n'est
-- plus récent que hidden_at. Écrite uniquement par conversation_hide.
create table conversation_hides (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (conversation_id, profile_id)
);
```

### Offres (lot 2)

Modèle d'offre fourni par Cédric le 2026-10-05 (section 13). Une offre envoyée est **figée** : ni modifiée ni supprimée, jamais. Une correction = une nouvelle offre (`version` + 1, l'ancienne passe en `superseded` et pointe vers la nouvelle via `superseded_by`). L'historique complet reste dans le dossier du bien.

Le gel est garanti en base, pas seulement dans l'interface : un trigger `offers_freeze_after_submit` refuse toute mise à jour des colonnes de contenu (identité, bien, prix, financement, conditions, déclarations, validité) dès que `submitted_at` est renseigné. Seules les colonnes de statut et d'horodatage restent modifiables, et uniquement via les fonctions de transition.

```sql
-- enums acquisition_mode, financing_mode, financing_progress : section 4 (Enums)
create table offers (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,                -- LK-AAAA-NNNNN, générée à la création du brouillon
  version int not null default 1,
  listing_id uuid not null references listings(id),
  buyer_id uuid not null references profiles(id),
  seller_id uuid not null references profiles(id),

  -- 1. Acquéreur (photographie au moment de l'envoi, jamais relue depuis le profil ensuite)
  buyer_identity jsonb not null default '{}',    -- { last_name, first_name, birth_date, address, email, phone }
  co_buyers jsonb not null default '[]',         -- [{ last_name, first_name, birth_date, address, email, phone }]
  acquisition_mode acquisition_mode not null default 'own_name',
  acquisition_mode_other text,                   -- si 'other'
  sci_details jsonb,                             -- si 'sci' : { name, status: 'registered'|'in_formation', siren (obligatoire si registered), head_office_address, representative }

  -- 2. Bien (photographie de l'annonce au moment de l'envoi, préremplie, non saisie par l'acquéreur)
  property_snapshot jsonb not null default '{}', -- { listing_reference, address, type, surface_m2, annexes[], asking_price_cents }

  -- 3. Prix
  price_cents bigint not null,
  price_in_words text not null,                  -- généré en code (core/lib/number-to-words-fr.ts), jamais saisi

  -- 4. Financement déclaré
  financing_mode financing_mode not null,
  down_payment_cents bigint not null default 0,
  loan_amount_cents bigint not null default 0,
  loan_duration_years int,
  loan_rate_max_pct numeric(4,2),
  lender_name text,                              -- banque ou courtier, facultatif
  financing_progress financing_progress,
  financing_progress_other text,
  financing_document_id uuid references financing_documents(id), -- justificatif joint (celui du profil ou un nouveau), table créée en L2-02
  financing_status_at_submit financing_status,   -- photographie du statut ; affiché au vendeur, jamais imprimé dans le PDF

  -- 5. Conditions (cases + précisions ; aucune clause libre rédigée par l'acquéreur)
  condition_prior_sale boolean not null default false,       -- vente préalable d'un autre bien
  condition_authorization boolean not null default false,    -- obtention d'une autorisation particulière
  condition_other boolean not null default false,
  conditions_details text check (char_length(conditions_details) <= 500),

  -- 6. Validité
  validity_until timestamptz not null,           -- 5 jours par défaut, de 2 à 10 jours

  -- 7. Déclarations de l'acquéreur (toutes obligatoires, horodatées)
  visited boolean not null,                      -- true = a visité ; false = offre sans visite préalable
  declarations jsonb not null default '{}',      -- { accuracy, price_and_financing_checked, legal_effects_understood, info_read, accepted_at }

  message text,                                  -- message facultatif au vendeur (hors PDF)
  status offer_status not null default 'draft',
  synthesis jsonb,                               -- section 13
  pdf_path text,                                 -- bucket 'offers', privé
  superseded_by uuid references offers(id),

  submitted_at timestamptz, viewed_at timestamptz, answered_at timestamptz,
  withdrawn_at timestamptz, expired_at timestamptz,
  seller_acceptance jsonb,                       -- { confirmed_read: true, confirmed_at, ip_hash } (écran intermédiaire)
  precontract_signed_at date,                    -- saisi après l'acceptation (section 13)
  withdrawal_period_start date,                  -- point de départ du délai légal, saisi, jamais calculé par défaut
  created_at timestamptz not null default now()
);

-- Mise en œuvre (L2-01, DECISIONS.md 2026-11-13) : prix, prix en lettres, mode de financement,
-- validité et visite peuvent être vides dans un brouillon (enregistré à chaque étape), exigés à
-- l'envoi (contrainte offers_complete_when_sent et offer_submit) ; updated_at ajouté ;
-- buyer_identity.address = { line, postal_code, city } ; financing_document_id sans FK avant L2-02.
-- price_in_words est écrit par la base à l'envoi (price_in_words_fr), jamais par le client ;
-- property_snapshot.address = { postal_code, city } (Q82) ; l'adresse exacte est figée à l'envoi dans
-- offer_property_addresses (2026-11-21), lue par offer_property_address() ; le gel couvre aussi l'historique
-- (graphe des statuts, dates écrites une fois, journal jamais modifié).
-- Fonctions : offer_can_draft, offer_submit, offer_mark_viewed, offer_answer, offer_withdraw,
-- offer_record_precontract, offers_expire_due (cron) ; vue offer_for_seller.

create table offer_events (               -- journal horodaté, jamais modifié
  id bigint generated always as identity primary key,
  offer_id uuid not null references offers(id) on delete cascade,
  actor_id uuid references profiles(id),
  event text not null,                   -- created, submitted, viewed, accepted, declined, withdrawn, expired, superseded, pdf_generated, precontract_recorded
  meta jsonb,
  created_at timestamptz not null default now()
);
```

### Visites (lot 3)

```sql
create table visit_slots (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity int not null default 1,
  created_at timestamptz not null default now()
);

create table visit_invitations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  buyer_id uuid not null references profiles(id),
  token text not null unique,           -- lien de réservation
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (property_id, buyer_id)
);

create table visits (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references visit_slots(id),
  property_id uuid not null references properties(id),
  buyer_id uuid not null references profiles(id),
  status visit_status not null default 'confirmed',
  buyer_feedback text, buyer_interest int check (buyer_interest between 1 and 5),
  seller_feedback text,
  created_at timestamptz not null default now()
);
```

### Documents (lot 3)

```sql
create table documents (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  owner_id uuid not null references profiles(id),
  type document_type not null,
  title text not null,
  storage_path text not null,           -- bucket 'documents', privé
  mime_type text not null,
  size_bytes int not null,
  page_count int,
  extracted_text text,                  -- texte brut, jamais exposé côté client
  analysis jsonb,                       -- résultat IA, voir section 15
  analyzed_at timestamptz,
  -- DECISIONS.md 2026-12-10 : 'quick' (lecture rapide : type_detected, date, valid_until, quality, quality_note,
  -- rien d'autre) ou 'full' (analyse complète) ; 'full' pour les documents déposés avant la règle, vide tant
  -- qu'un nouveau document n'est pas lu ; décidé par document_analysis_claim selon `ai_extended`
  analysis_level text check (analysis_level in ('quick','full')),
  reviewed_at timestamptz,              -- revue humaine Leenkey (Sérénité)
  review_note text,
  public_facts_approved_at timestamptz, -- le vendeur a choisi d'« Afficher sur l'annonce » les faits extraits
  covers document_type[] not null default '{}', -- DDT seulement : les diagnostics qu'il contient (au moins un, parmi
                                        -- dpe, amiante, plomb, electricite, gaz, termites, erp, assainissement, carrez) ;
                                        -- écrit par document_add et document_coverage_set, jamais par un client
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Ce qui a été dit au vendeur des documents à actualiser ou à compléter (DECISIONS.md 2026-12-08, avenant
-- n° 2) : une fois par document et par événement (expiring : 30 jours avant sa fin ; expired : fin passée),
-- une fois par bien et par type pour un dossier incomplet (incomplete, document_id null ; oublié quand il ne
-- l'est plus). Écrite par la tâche quotidienne seule (rôle de service, document_freshness_notify, qui crée la
-- notification document.to_refresh la première fois) ; lue par l'équipe ; rien pour les autres.
create table document_freshness_notices (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  document_id uuid references documents(id) on delete cascade,
  document_type document_type not null,
  event text not null check (event in ('expiring','expired','incomplete')),
  notified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  check ((event = 'incomplete') = (document_id is null))
  -- uniques : (document_id, event) pour un document, (property_id, document_type, event) pour un dossier
);

-- Le notaire du vendeur pour un bien (DECISIONS.md 2026-12-02, correction de l'avenant n° 2) : un par bien,
-- montré dans l'onglet « Documents » (« Votre notaire »), pour lui transmettre le dossier. Donnée personnelle
-- d'un tiers : jamais lue par un acquéreur ni par core/ai ; rendue par account_export (« notaries ») ;
-- effacée avec le bien (properties.deleted_at posé : annonce supprimée, compte fermé), par trigger.
create table property_notaries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references properties(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),        -- « Maître Claire Durand »
  office text not null check (char_length(btrim(office)) between 2 and 160),    -- l'étude
  email text not null,                  -- adresse vérifiée (une @, un domaine), 254 caractères au plus
  phone text not null,                  -- 6 à 15 chiffres, espaces, points, tirets, parenthèses, + initial
  address text check (address is null or char_length(btrim(address)) between 5 and 300),  -- facultative
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

-- Le bail en cours d'un bien vendu loué (DECISIONS.md 2026-12-05, avenant n° 2) : un par bien, saisi à
-- l'étape 2 avec les caractéristiques (bloc « Le bail en cours »). Aucun nom, contact ni identité du
-- locataire. Lu et écrit par le propriétaire du bien (bien non supprimé et « Loué », compte actif), lu par
-- l'équipe ; effacé quand le bien n'est plus « Loué » (ou devient un terrain) et avec le bien supprimé ou le
-- compte fermé (trigger properties_lease_clear) ; rendu par account_export (« leases »). Public par
-- public_listing_occupancy(listing) (annonce publiée) : la nature, le loyer et l'échéance seulement, jamais le
-- dépôt de garantie ni la situation des paiements.
create table property_leases (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null unique references properties(id) on delete cascade,
  lease_kind text not null check (lease_kind in ('vide','meuble','commercial','professionnel','autre')),
  start_date date not null,
  end_date date,                        -- prochaine échéance, facultative ; jamais avant start_date
  rent_monthly_cents int not null check (rent_monthly_cents >= 0),   -- loyer hors charges
  charges_monthly_cents int check (charges_monthly_cents >= 0),      -- charges locatives, facultatives
  deposit_cents int check (deposit_cents >= 0),                      -- dépôt de garantie, facultatif
  payments text not null check (payments in ('a_jour','retards','impayes')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

-- Le dossier envoyé au notaire (DECISIONS.md 2026-12-10, toutes les formules) : une préparation (une ouverte par
-- bien) puis un envoi par lien sécurisé de 30 jours. Le jeton (32 octets aléatoires, base64url) n'est jamais stocké :
-- seulement son sha256. Lu par le propriétaire du bien (par colonne : ni token_hash, ni checked_by) et l'équipe ;
-- écrit uniquement par fonctions (notary_transmission_prepare, _request_review, _send, _revoke, _resend ; _check et
-- _missing pour l'équipe, dans audit_log) ; effacé avec le bien. SQLSTATE LKN01 : pas de notaire ; LKN02 : à faire
-- vérifier d'abord (droit notary_coordination).
create table notary_transmissions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  created_by uuid not null references profiles(id),
  status text not null default 'draft' check (status in ('draft','review_requested','checked','missing_piece',
                                                         'sent','revoked','expired')),
  document_ids uuid[] not null,         -- 1 à 100 documents du bien, non supprimés
  notary_name text, notary_office text, notary_email text,  -- copie du notaire au moment de l'envoi
  token_hash text unique,               -- sha256 hex du jeton du lien
  review_requested_at timestamptz,
  team_note text,                       -- note de l'équipe au vendeur (1 000 caractères au plus)
  checked_by uuid references profiles(id) on delete set null,
  checked_at timestamptz,
  sent_at timestamptz,
  expires_at timestamptz,               -- sent_at + 30 jours (ou ajout de pièces + 30 jours)
  revoked_at timestamptz,
  -- DECISIONS.md 2026-12-13 : l'offre acceptée jointe (pièce 1, servie tant qu'elle reste acceptée), le
  -- récapitulatif de la vente (instantané pris à l'envoi, au renvoi et à l'ajout de pièces : bien, prix accepté,
  -- financement déclaré, conditions, parties et coordonnées, notaire ; les acquéreurs seulement par une offre
  -- acceptée), la date du dernier ajout de pièces. Lisibles par colonne par le propriétaire et l'équipe.
  offer_id uuid references offers(id) on delete set null,
  summary jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
-- document_ids est dans l'ordre du dossier (celui de la checklist) : les pièces sont numérotées dans cet ordre,
-- après l'offre acceptée (pièce 1) ; notary_transmission_add_documents (propriétaire, lien ni coupé ni expiré,
-- SQLSTATE LKN03 sinon) ajoute des pièces ou en remplace une par un document du même type, même jeton.
-- Chaque ouverture du lien par le notaire (la page, une pièce, l'offre, le ZIP), avec sa date seulement.
create table notary_transmission_openings (
  id uuid primary key default gen_random_uuid(),
  transmission_id uuid not null references notary_transmissions(id) on delete cascade,
  kind text not null check (kind in ('page','document','zip','offer')),
  document_id uuid references documents(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table document_shares (
  document_id uuid references documents(id) on delete cascade,
  buyer_id uuid references profiles(id) on delete cascade,
  shared_at timestamptz not null default now(),
  primary key (document_id, buyer_id)
);

create table document_access_requests (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  buyer_id uuid not null references profiles(id),
  status text not null default 'pending' check (status in ('pending','granted','declined')),
  created_at timestamptz not null default now(),
  unique (property_id, buyer_id)
);

-- Règles des diagnostics, données et non code (Cédric, DECISIONS.md 2026-11-27, phase 1).
-- La référence : une ligne par type du dossier de vente (jamais 'ddt', le fichier qui en contient plusieurs).
create table diagnostics (
  code document_type primary key check (code <> 'ddt'),
  label text not null,
  description text not null,             -- pour le vendeur (lecture seule en phase 1)
  part_of_ddt boolean not null,          -- = la liste de documents_covers
  exemptible boolean not null default false, -- peut être « Non concerné » (déclencheur sur document_exemptions)
  position smallint not null unique,     -- ordre de la liste
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
-- Les versions de la règle de chaque diagnostic, jamais modifiées : une nouvelle version clôt la
-- précédente à sa date (effective_to), une version programmée (effective_from à venir) peut être
-- annulée avant son entrée en vigueur. Écrites par diagnostic_rule_set / diagnostic_rule_cancel
-- (équipe, audit_log) ; lues par l'équipe ; un vendeur lit ce qu'elles demandent de son bien par
-- diagnostic_requirements(bien, date).
create table diagnostic_rules (
  id uuid primary key default gen_random_uuid(),
  diagnostic document_type not null references diagnostics(code),
  property_types property_type[] not null,        -- les autres types : non applicable (sans type : 'autre')
  coownership boolean,                            -- conditions à champs fixes de properties, null = indifférent
  dpe_classes text[],
  dpe_kinds text[],
  dpe_exempt boolean,
  built_before smallint,
  built_from smallint,
  requirement diagnostic_requirement not null,    -- si toutes les conditions sont remplies
  otherwise diagnostic_requirement not null default 'not_applicable',
  blocking_stage diagnostic_stage not null default 'none', -- obligatoire et absent : bloque cette étape et les suivantes
  validity_months smallint,                       -- depuis le dépôt ; indicatif, jamais bloquant
  effective_from timestamptz not null,            -- '-infinity' pour la règle d'origine
  effective_to timestamptz,
  author_id uuid references profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
```

Un diagnostic est « là » quand un document non supprimé de son type est déposé, ou un DDT dont `covers` le contient, ou qu'il est « Non concerné » (`document_exemptions`, ou pour le DPE un bien non soumis au DPE). `diagnostic_requirements(bien, date)` donne, par diagnostic, l'exigence, l'étape bloquante, la validité, déposé, non concerné, expiré (dépôt plus validité), satisfait ; `diagnostic_blocking(bien, étape, date)` ce qui bloque l'étape. Les règles d'origine (depuis l'origine) reproduisent la liste du 2026-11-26 ; celles de Cédric du 2026-11-27 (le DPE bloque l'envoi en validation, les autres diagnostics du DDT la première visite) s'appliquent à partir de la migration. Refus : SQLSTATE `LKD01` (envoi en validation), `LKD02` (première visite), `LKD03` et `LKD04` réservés (offre, compromis), la liste des diagnostics manquants en DETAIL.

### Alertes (lot 3)

```sql
create table alerts (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  criteria jsonb not null,              -- même schéma que les filtres de recherche (Zod SearchFilters)
  last_sent_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
```

Mise en œuvre des tables du lot 3 (L3-01, `DECISIONS.md` 2026-11-17) : `updated_at` (trigger) sur `visit_slots`, `visits`, `documents`, `alerts` ; `visits.cancelled_at` et `cancelled_by` ; `document_access_requests.answered_at` ; contrôles (durée d'un créneau 30, 45 ou 60 min, chemin `{property_id}/sale/{uuid}.{pdf|jpg|png}`, 20 Mo, 5 alertes). Visites, invitations, partages et demandes d'accès s'écrivent par fonctions SQL (`visit_slot_add`, `visit_invite`, `visit_book`, `visit_cancel`, `visit_address`, `document_add`, `document_share`, `document_unshare`, `document_access_request`, `document_access_answer`) ; `extracted_text`, `analysis` et `review_note` ne sont lisibles par aucun client.

### Accompagnement, assistant, notifications, audit

```sql
create table cases (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references properties(id),
  profile_id uuid not null references profiles(id),
  source case_source not null,
  plan plan_code,
  status case_status not null default 'new',
  subject text not null,
  ai_summary text,
  assigned_to uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table case_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases(id) on delete cascade,
  author_id uuid references profiles(id),         -- null : note écrite par Leenkey elle-même (paiement Stripe, L1-26)
  body text not null,
  created_at timestamptz not null default now()
);

-- Interventions du conseiller (DECISIONS.md 2026-11-23) : la demande d'un vendeur dont la formule en vend
-- (plans.advisor_interventions), suivie par l'équipe. Compte : une intervention faite (status = 'done'),
-- hors rendez-vous initial, depuis le début de la formule en vigueur ; une demande en cours en retient une.
-- Écrite par fonctions seulement ; annulée avec l'annonce supprimée ou le compte fermé.
create table advisor_interventions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id),
  requested_by uuid not null references profiles(id),   -- le vendeur ; pour le rendez-vous initial, le propriétaire
  reason advisor_intervention_reason not null,          -- 'initial_meeting' : écrit par l'équipe, jamais demandé
  message text check (char_length(message) between 1 and 2000),   -- null : rendez-vous initial, compte anonymisé
  status advisor_intervention_status not null default 'requested',
  requested_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid references profiles(id),
  team_note text check (char_length(team_note) between 1 and 2000),  -- de l'équipe, jamais lue par le vendeur
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  check ((status = 'done') = (done_at is not null))
);

create table knowledge_base (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('seller','buyer','both')),
  category text not null,
  step_code text,
  question text not null,
  answer text not null,
  embedding vector(384),
  source_file text,
  updated_at timestamptz not null default now()
);
create index on knowledge_base using hnsw (embedding vector_cosine_ops);
create unique index on knowledge_base (source_file, category, question);  -- import idempotent des fiches

create table ai_conversations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  context text not null check (context in ('seller','buyer','admin')),
  property_id uuid references properties(id),
  -- L1-29 (DECISIONS 2026-11-02) : la conversation avec l'assistant, ou une suggestion journalisée
  -- L1-30d (DECISIONS 2026-11-12) : le motif de refus et la synthèse avant appel, contexte admin seulement
  kind text not null default 'chat' check (kind in ('chat','reply_suggestion','listing_description','rejection_reason','case_summary','listing_summary','document_analysis','daily_brief')),
  created_at timestamptz not null default now()
);

create table ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','tool')),
  content jsonb not null,
  model text, input_tokens int, output_tokens int,
  created_at timestamptz not null default now()
);

-- Alertes du budget mensuel du modèle (DECISIONS.md 2026-12-10) : une par mois et par seuil (50, 80, 100 $),
-- écrite par la tâche /api/cron/ai-budget (rôle de service), lue par l'équipe seulement (RLS)
create table ai_budget_alerts (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  threshold_usd int not null check (threshold_usd > 0),
  estimated_usd numeric(10,2) not null,
  sent_at timestamptz,                  -- vide : réservée, e-mail pas encore parti
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (month, threshold_usd)
);

-- Pause de l'assistant gratuit (DECISIONS.md 2026-12-13) : une ligne par mois quand l'estimation atteint 85 $,
-- écrite par la tâche /api/cron/ai-budget (rôle de service), lue par l'équipe seulement (RLS) ;
-- ai_free_paused() (security definer, tout appelant : un booléen) ; levée par admin_ai_free_pause_lift() (audit_log)
create table ai_free_pauses (
  id uuid primary key default gen_random_uuid(),
  month date not null unique check (extract(day from month) = 1),
  estimated_usd numeric(10,2) not null,
  paused_at timestamptz not null default now(),
  notified_at timestamptz,              -- e-mail à l'équipe parti
  lifted_at timestamptz,                -- « Rétablir pour ce mois » : plus de pause avant le mois suivant
  lifted_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  type text not null,                   -- ex: 'message.new', 'listing.published', 'offer.received'
  title text not null,
  body text,
  link text,
  channels notification_channel[] not null default '{in_app}',
  read_at timestamptz,
  email_sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- Application mobile (APP-01, DECISIONS.md 2026-11-29) : le push d'une
-- notification est traité une fois (envoyé, ou rien à envoyer), par /api/cron/send-push.
alter table notifications add column pushed_at timestamptz;

-- Appareils qui reçoivent les notifications push d'un compte : un jeton par
-- ligne, le jeton push Expo du téléphone rangé « expo:xxxx » (DECISIONS.md
-- 2026-12-25 : les crochets de « ExponentPushToken[xxxx] » ne passent pas la
-- contrainte, et aucune migration n'a été jouée). Écrits seulement par push_device_register
-- (un jeton repris par un autre compte passe à ce compte ; 10 par compte au
-- plus), push_device_unregister et push_devices_forget_others (mot de passe
-- changé : les autres téléphones) ; disabled_at posé par le serveur quand
-- le service de push ne connaît plus le jeton (DeviceNotRegistered d'Expo) ;
-- supprimés à la fermeture du compte ; exportés sans le jeton.
create table push_devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  token text not null unique,           -- 16 à 4 096 caractères [A-Za-z0-9_:.-]
  platform text not null check (platform in ('ios','android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  last_seen_at timestamptz not null default now(),
  disabled_at timestamptz
);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id),
  action text not null,                 -- ex: 'listing.validate', 'user.suspend'
  entity text not null,
  entity_id uuid,
  meta jsonb,
  created_at timestamptz not null default now()
);

-- Limites de débit par adresse (L1-38, DECISIONS.md 2026-11-08) : une ligne
-- par compteur, l'adresse connue par une empreinte HMAC (clé serveur), écrite
-- seulement par rate_limit_hit(), effacée après un jour (section 19).
create table rate_limits (
  bucket text not null check (bucket in ('signup','signin','reset','contact','report','estimate')),
  key text not null,                    -- empreinte hexadécimale (64)
  window_start timestamptz not null,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  primary key (bucket, key, window_start)
);
```

### Vue publique des annonces

Les pages publiques ne lisent jamais `properties` directement : elles passent par une vue `public_listings` qui expose uniquement les champs publics (pas d'adresse exacte, pas de `location` précise, pas d'`owner_id`, prénom du vendeur uniquement).

```sql
create view public_listings with (security_invoker = true) as
select l.id, l.slug, l.reference, l.title, l.description, l.price_cents, l.published_at,
       p.type, p.city, p.postal_code, p.district, p.public_location,
       p.surface_m2, p.rooms, p.bedrooms, p.floor, p.has_elevator, p.has_balcony,
       p.has_terrace, p.has_garden, p.has_parking, p.has_cellar, p.orientation,
       p.build_year, p.dpe_class, p.ges_class, p.charges_monthly_cents,
       p.property_tax_yearly_cents,
       pr.first_name as seller_first_name,
       s.plan
from listings l
join properties p on p.id = l.property_id
join profiles pr on pr.id = p.owner_id
left join sale_progress s on s.property_id = p.id
where l.status = 'published' and l.deleted_at is null and p.deleted_at is null;
```

### Storage

| Bucket | Accès | Contenu | URL |
|---|---|---|---|
| `photos` | privé, lecture via URL signée 1 h | photos redimensionnées : `{property_id}/{uuid}-{size}.webp`, tailles 400, 800, 1600 | signée |
| `documents` | privé | documents du dossier de vente (`{property_id}/…`), justificatifs de financement (`{buyer_id}/financing/…`) | signée 10 min |
| `offers` | privé | Réservé. Depuis L2-03, le PDF d'une offre est dessiné à la demande depuis l'offre figée (`DECISIONS.md` 2026-11-13) : rien n'y est déposé | — |
| `avatars` | privé | photos de profil | signée 1 h |

Les photos des annonces publiées sont servies via une route Next.js `/img/[...path]` qui vérifie que l'annonce est publiée puis redirige vers une URL signée, avec cache CDN de 50 minutes. Aucune URL permanente.

---

## 5. Permissions (RLS)

Principe : **tout est interdit par défaut**, chaque accès est une politique explicite. Fonctions utilitaires :

```sql
create function is_admin() returns boolean language sql stable security definer as $$
  select exists (select 1 from profiles where id = auth.uid() and 'admin' = any(roles));
$$;

create function owns_property(p uuid) returns boolean language sql stable security definer as $$
  select exists (select 1 from properties where id = p and owner_id = auth.uid());
$$;

create function has_buyer_relation(p uuid, b uuid) returns boolean language sql stable security definer as $$
  -- l'acquéreur b a contacté ou fait une offre sur le bien p
  select exists (select 1 from conversations c join listings l on l.id = c.listing_id
                 where l.property_id = p and c.buyer_id = b)
      or exists (select 1 from offers o join listings l on l.id = o.listing_id
                 where l.property_id = p and o.buyer_id = b and o.status <> 'draft');
$$;
```

Matrice (L = lecture, E = écriture) :

| Table | Anonyme | Vendeur | Acquéreur | Admin |
|---|---|---|---|---|
| `profiles` | — | L/E soi | L/E soi | L tous, E `roles` |
| `buyer_profiles` | — | L des acquéreurs ayant une relation avec ses biens : `project`, `financing_status`, type et date de contrôle du justificatif uniquement, via la fonction `buyer_summary_for_seller()` ; jamais le justificatif ni les montants du profil (Q5) | L/E soi | L tous, E statut `document_checked` via `financing_document_check` |
| `financing_documents` | — | — (jamais) | L/E les siens (pas `check_note`, pas `checked_*`) | L tous, E contrôle via fonction SQL |
| `properties` | — (via vue) | L/E ses biens | — (via vue) | L tous, E |
| `estimations` | création via la fonction `estimation_record()` (`security definer`, appelée par `/api/estimate`) ; aucune lecture | L les siennes ; rattachement via `estimation_claim(token)` | L les siennes | L tous |
| `listings` | L si `published` | L/E ses annonces sauf si `suspended` (lecture seule) ; `status` uniquement via fonctions : `draft`↔`pending`, `published`↔`paused`, `→sold` ; jamais vers ou depuis `suspended` | L si `published` | L/E tous ; seul rôle autorisé à `→suspended` et `suspended→published/paused` |
| `photos` | via route `/img` | L/E ses biens | via route `/img` | L tous |
| `favorites` | — | L/E les siens (tout compte connecté enregistre des favoris ; `list_id` : seule colonne modifiable, vers une de ses listes ou aucune) | L/E les siens (idem) | L |
| `favorite_lists` | — | L/E les siennes (tout compte connecté ; création par un compte actif, 20 au plus ; seul `name` se modifie ; un compte suspendu renomme, supprime et range encore) | L/E les siennes (idem) | L |
| `plans` | L | L | L | L/E |
| `subscriptions` | — | L les siennes | — | L tous |
| `legal_acceptances` | — | L les siennes (écriture par fonction à l'inscription et à la commande) | L les siennes | L tous |
| `sale_*` | — | L ses biens, E `sale_task_status` sur tâches `owner in (seller,both)` | — | L/E |
| `conversations` | — | L participant (`listing` et `advisor` de ses biens) | L/E participant (création `listing` uniquement) | L tous, E sur `advisor` |
| `messages` | — | L/E participant | L/E participant | L tous ; E uniquement dans les conversations `advisor` |
| `reports` | — | E | E | L/E |
| `conversation_hides` | — | L les siennes ; écriture uniquement par `conversation_hide` (participant d'une conversation `listing`, pour lui-même) | idem | — (l'équipe lit toutes les conversations et leurs messages, jamais filtrées) |
| `offers` | — | L sur ses annonces **uniquement via la vue `offer_for_seller`** (aucune lecture directe de la table, qui exposerait les données personnelles avant acceptation), transitions `viewed/accepted/declined` via fonctions SQL | L les siennes, création, retrait (`submitted`/`viewed` → `withdrawn`) via fonction SQL | L, E `precontract_signed_at` et `withdrawal_period_start` |
| `offer_events`, `listing_revisions` | — | L ses biens | L les siennes (`offer_events`) | L |
| `plan_entitlements` | L | L | L | L/E |
| `upgrade_prompts` | — | L/E ses biens | — | L |
| `credit_notes` | — | L celles de ses formules | — | L toutes ; écriture par personne depuis un client : `credit_notes_record` (service role : webhook, ou action admin « Créer l'avoir », tracée dans `audit_log`) ; l'email du remboursement (`refund_email_claimed_at`, `refund_emailed_at`) écrit par `credit_note_email_claim`, `_sent`, `_release` et `credit_notes_emailed_elsewhere` (service role) ; renvoi par l'équipe et ouverture par l'équipe du document d'un vendeur tracés dans `audit_log` (`refund_email_resent`, `billing_document_opened`) ; `admin_refunds()` pour `/admin/remboursements` |
| `advisor_interventions` | — | L ses biens, sans `team_note` ni `done_by` (lecture par colonne) ; création par `advisor_intervention_request` | — | L tous par `admin_advisor_interventions` ; statut par `admin_advisor_intervention_set` et `admin_advisor_initial_meeting`, écrits dans `audit_log` |
| `identity_documents` | — | — (statut seul, par `buyer_identity_for_seller`, pour une invitation encore valable ou une visite non annulée) | L les siennes, sans `team_note` ni `decided_by` (lecture par colonne) ; dépôt et retrait par `identity_document_add` et `identity_document_remove` | L toutes par `admin_identity_documents` ; décision par `identity_document_check` et `identity_document_refuse` (tracées) |
| `visit_slots` | — | L/E ses biens | L si invitation valide | L |
| `visit_invitations` | — | L/E ses biens | L les siennes | L |
| `visits` | — | L ses biens, E feedback | L/E les siennes | L |
| `documents` | — | L/E ses biens | L si `document_shares` | L |
| `document_freshness_notices` | — | — | — | L (jamais E) ; écrite par la tâche `document-freshness` seule (rôle de service, `document_freshness_notify`) |
| `property_notaries` | — | L/E le notaire de ses biens (écriture pour un bien non supprimé, depuis un compte actif ; le bien ne change jamais) | — | L (jamais E) |
| `property_leases` | nature, loyer et échéance d'une annonce publiée, par `public_listing_occupancy` | L/E le bail de ses biens (écriture pour un bien non supprimé et « Loué », depuis un compte actif ; le bien ne change jamais) | idem visiteur | L (jamais E) |
| `notary_transmissions` | page du lien par `notary_transmission_by_token`, fichiers par `notary_transmission_files` (lien envoyé, ni coupé ni expiré ; fichiers lus par `leenkey/sale-file/notary-files.ts`, seule exception de la clé de service) | L ses biens sans `token_hash` ni `checked_by` (lecture par colonne) ; écriture par `notary_transmission_prepare`, `_request_review`, `_send`, `_revoke`, `_resend` | — | L tous ; `_check`, `_missing` (tracées dans `audit_log`) ; `admin_notary_transmissions` |
| `notary_transmission_openings` | écrites par les deux fonctions du lien | L ses biens | — | L |
| `document_shares` | — | L/E ses biens | L les siennes | L |
| `alerts` | — | — | L/E les siennes | L |
| `cases` / `case_notes` | — | L ses cases (sans notes internes) | L ses cases (sans notes internes) | L/E |
| `knowledge_base` | — | — | — | L/E (lecture par l'assistant via fonction serveur) |
| `ai_*` | — | L les siennes | L les siennes | L |
| `notifications` | — | L/E (`read_at`) les siennes | idem | L |
| `push_devices` | — | L/supprime les siens (écriture par `push_device_register` / `push_device_unregister` / `push_devices_forget_others`) | idem | — (pas de lecture : propriétaire seulement, exception à la lecture globale de l'admin, `DECISIONS.md` 2026-11-29) |
| `audit_log` | — | — | — | L |
| `rate_limits` | — | — | — | — (aucune politique : seule `rate_limit_hit()`, appelée par le serveur du site avec sa clé, y écrit) |

Les transitions de statut (annonces, offres) sont contrôlées par des **fonctions SQL** `security definer` appelées depuis les server actions (`listing_submit`, `listing_pause`, `listing_suspend`, `listing_unsuspend`, `offer_submit`, `offer_answer`…), pas par des `update` libres. Les politiques `update` directes sur `status` sont refusées. `listing_suspend` et `listing_unsuspend` vérifient `is_admin()`, exigent un motif pour la suspension et écrivent dans `audit_log` ; toutes les fonctions vendeur refusent une annonce `suspended`.

Les écritures que l'assistant fait au-delà des droits de l'utilisateur passent aussi par des fonctions `security definer` dédiées, jamais par la clé service role : `create_case(p_subject, p_summary, p_source, p_property_id)` vérifie que `auth.uid()` est le propriétaire du bien (ou un acquéreur sans bien, `p_property_id` nul), force `profile_id = auth.uid()`, limite la longueur des textes et le nombre de dossiers ouverts par utilisateur (5), puis notifie l'admin. Mise en œuvre (L1-31, `DECISIONS.md` 2026-11-10) : le bien est le dernier paramètre, facultatif ; sources `assistant_handoff` et `manual` seulement ; les dossiers d'une formule payée ne comptent pas dans les 5 ; `ai_create_case` écrit en plus le résultat de l'outil dans le journal de l'assistant, dans la même transaction.

Tests : `supabase/tests/rls_*.sql` avec les comptes de seed `seller_a`, `seller_b`, `buyer_c`, `buyer_d`, `admin`. Chaque ligne de la matrice a au moins un test positif et un test négatif.

---

## 6. Direction artistique « Façade »

Pour toute question d'UX, `docs/DESIGN.md` fait foi (décision du 2026-10-08) ; cette section donne les règles métier et les contenus.

Décidée le 2026-10-07 (remplace la direction « Plan d'architecte »), validée par Cédric le 2026-10-08. **Les valeurs exactes (couleurs, typographie, espacements, composants, écrans) sont dans `docs/DESIGN.md`, qui fait foi pour tout ce qui est visuel.** Cette section en donne l'esprit ; références visuelles : `docs/maquettes/png/`.

### Intention

Leenkey vend des logements, pas un logiciel. L'interface doit faire voir les biens d'abord et s'effacer derrière eux : grandes photos, chiffres lisibles, le bleu Leenkey en aplats francs pour les moments qui comptent (en-têtes, action principale), des neutres couleur pierre pour le reste. Pas de décor qui fasse « interface générée » : pas de dégradés, pas d'ombres douces, pas d'étiquettes en capitales, pas de numérotation décorative.

### Les quatre signatures

**1. La photo d'abord.** Sur l'annonce, la recherche, les cartes de bien et l'accueil acquéreur, la photo occupe la plus grande place possible (galerie pleine largeur en mobile, mosaïque 1 grande + 4 petites en desktop). Une annonce sans photo affiche le dessin `facade.svg` sur aplat pierre, jamais un bloc gris avec « Photo ».

**2. Le bleu en aplat.** `--lk-blue` s'utilise en surfaces pleines : en-tête de l'accueil connecté et des écrans de fin de parcours, bouton principal, sélection active, marqueur de prix sélectionné sur la carte. Jamais en dégradé, jamais en ombre colorée. Le navy sert aux en-têtes sombres (dashboard vendeur, back office).

**3. La typographie élargie.** Une seule famille, **Archivo**, dont on utilise l'axe de largeur : titres, prix et chiffres clés en Archivo élargie (`font-stretch: 116%`, 700, interlettrage -0,02 em) ; tout le reste en Archivo normale. Les étiquettes restent en casse normale (« Prochaine action », jamais « PROCHAINE ACTION »).

**4. Des formes nettes.** Angles de 4 px (boutons, champs, vignettes) et 6 px (cartes, panneaux) ; pastilles arrondies réservées aux statuts, compteurs, avatars et marqueurs de carte ; les filtres et puces sont des rectangles à angles de 4 px. Pas d'ombre portée sur les cartes : une bordure 1 px `--lk-line` suffit. Seuls les éléments flottants (marqueurs de carte, bouton assistant, menus) ont une ombre courte et neutre.

**Le dessin de marque.** Un dessin au trait d'une façade de maison (traits 1,5 px, toit, fenêtres, porte, une ligne de cote en haut avec sa valeur), fichier unique `public/brand/facade.svg`. Utilisé : en-tête de l'accueil connecté (blanc à 55 % sur aplat bleu), états vides, annonce sans photo, page 404, image Open Graph par défaut. C'est le seul clin d'œil au plan d'architecte qui reste.

### Ce qu'on s'interdit

- Dégradés de couleur, ombres colorées ou diffuses sur les cartes.
- Étiquettes en majuscules espacées, police monospace dans l'interface, numérotation décorative (« 01 · … ») hors étapes réelles d'un parcours.
- Séparateurs « · » empilés dans un même libellé (deux au maximum, par exemple « 3 pièces · 68 m² »).
- Icônes de maison ou de clé en dehors du logo et du dessin de marque.
- Illustrations 3D, isométriques, personnages.
- Photos de banque d'images dans l'interface marketing (couple souriant, main qui tend des clés). Les photos de l'interface sont celles des vendeurs, sauf la photo de maison du hero de l'accueil (L1-46, demande de Younes, `DECISIONS.md` 2026-10-20).
- Emoji dans l'interface.
- Bordure colorée sur un seul côté d'une carte.

### Le ton

Direct, clair, rassurant, sans jargon et sans ton commercial. Vouvoiement. Phrases courtes. Nous disons ce qui se passe et ce qui vient ensuite.

Règles éditoriales du site existant, applicables à tous les textes V2 (interface, emails, PDF, prompts) : voir `CLAUDE.md` section 16. En particulier :
- Leenkey parle à la première personne du pluriel : **« nous »**, jamais « on ». Les phrases de Cédric qui contiennent « on » sont en attente de reformulation (`DECISIONS.md`, Q18) et ne sont pas modifiées d'ici là.
- **« Analyse de valeur » / « valorisation »**, pas « estimation » seul dans les libellés visibles (prudence loi Hoguet). Lien de navigation : « Valoriser mon bien » (libellé du site actuel), pas « Estimer mon bien » comme sur les maquettes. Le mot reste permis dans le code (`estimation_id`, `/estimer`) et dans « estimation indicative des frais d'acquisition », qui ne porte pas sur la valeur du bien.
- Paiement « à la souscription », jamais « au succès ».
- Pas de mention « Prix ferme ».

La phrase de marque : **« Vous gardez les clés. »** Elle apparaît au maximum une fois par parcours (hero, écran de fin de publication), jamais en slogan répété.

| Situation | À écrire | À éviter |
|---|---|---|
| Annonce envoyée | « C'est envoyé. Nous relisons votre annonce sous 24 h et vous prévenons par email. » | « Félicitations !!! Votre annonce a été soumise avec succès » |
| Annonce publiée | « C'est en ligne. On vous prévient au premier contact. » | « Votre annonce est maintenant visible par des milliers d'acheteurs » |
| Aucun contact | « Pas encore de contact. Une annonce complète et bien illustrée reçoit ses premiers messages plus vite : vérifiez vos photos et votre description. » | « Aucun résultat » |
| Offre reçue | « Une offre est arrivée. Prenez le temps de la lire avant de répondre : la synthèse vous aide à repérer les points importants. » | « Nouvelle offre ! Répondez vite ! » |
| Refus d'annonce | « Votre annonce n'a pas été publiée. Voici ce qu'il faut corriger : … » | « Annonce refusée » |
| Financement non renseigné | « Renseignez votre financement pour pouvoir faire une offre. Le vendeur voit le statut de votre dossier ; vos montants n'apparaissent que dans les offres que vous envoyez. » | « Profil incomplet » |
| Statut de financement (vendeur) | « Justificatif vérifié. Leenkey a contrôlé la présence du document et sa cohérence apparente ; cela ne garantit pas l'obtention du financement. » | « Financement validé », « Acquéreur solvable » |
| Montée en gamme | « Vous avez reçu une offre de 327 000 € pour un prix affiché de 340 000 €. Vous pouvez la traiter vous-même ou demander à un conseiller Leenkey de l'analyser avec vous. » | « Passez à Accompagné pour débloquer… », « Offre limitée » |
| Erreur | « Ça n'a pas fonctionné. Réessayez dans un instant ; si le problème continue, écrivez-nous. » | « Erreur 500 » |

Tous les textes d'interface sont centralisés dans `lib/i18n/fr.ts`.

---

## 7. Design system : tokens, typographie, composants

### Tokens et typographie

Définis dans `docs/DESIGN.md` sections 2 et 3 (fichier `app/globals.css` complet en Tailwind 4, chargement d'Archivo avec l'axe de largeur, échelle typographique, formatage des nombres). Ne pas redéfinir ici.

Badges DPE : couleurs dans `docs/DESIGN.md` section 2.1.

### Composants

Liste de référence ci-dessous ; anatomie, dimensions, variantes et états de chaque composant dans `docs/DESIGN.md` section 10.

Tous dans `components/shared/`, construits sur shadcn/ui quand un primitif existe. Chaque composant a une story de démonstration sur la page interne `/design` (accessible uniquement quand `NEXT_PUBLIC_ENV !== 'production'`), qui sert de catalogue vivant.

| Composant | Rôle | Spécification |
|---|---|---|
| `Button` | Action | Variantes `primary` (bleu plein), `secondary` (contour `--lk-blue-line`, texte bleu), `outline-ink` (contour et texte `--lk-ink`, actions de page publique), `ghost`, `on-dark` (fond `--lk-ink`), `success` (validation admin), `danger` (contour et texte `--lk-danger`), `inverse` (blanc à texte bleu, sur aplat bleu uniquement). Tailles `sm` 36–40 px, `md` 44–48 px, `lg` 52 px. Rayon 4 px (`docs/DESIGN.md` 10.1). Toujours ≥ 44 px de zone tactile. |
| `Input`, `Select`, `Textarea` | Saisie | Hauteur 48 px (44 px dans la barre de filtres desktop), bordure 1,5 px `--lk-field`, focus bordure bleue + halo 3 px `--lk-blue-line`, erreur bordure `--lk-danger` + message sous le champ. Label toujours visible au-dessus. |
| `UnitInput` | Saisie avec unité | Input + suffixe (`m²`, `€`, `%`) dans le champ. |
| `ChipToggle` | Sélection multiple | Rectangle à angles de 4 px, hauteur 40 px (36 px dans la barre de filtres mobile), sélectionné : fond `--lk-blue-tint`, bordure et texte bleus. |
| `SegmentedPicker` | Choix unique court | Utilisé pour le DPE (A à G) : boutons égaux, sélectionné en bleu plein. |
| `StatusBadge` | Statut | Mappage fixe statut → couleurs (voir ci-dessous). Pastille arrondie, 11 px, 600. |
| `DpeBadge` | Classe énergie | Couleurs du tableau DPE. |
| `FinancingBadge` | Statut de financement | Libellés exacts de la section 4 : « Financement non renseigné » (fond `--lk-stone-2`), « Informations déclarées » (fond `--lk-warning-bg`), « Justificatif fourni » (fond `--lk-blue-tint`), « Justificatif vérifié » (fond `--lk-success-bg`) ; couleurs exactes dans `docs/DESIGN.md` 10.2. Jamais « validé ». Icône d'information qui affiche la mention obligatoire. |
| `UpgradePrompt` | Proposition de formule | Encart `--lk-blue-tint`, bordure 1 px `--lk-blue-line`, rayon 6 px (`docs/DESIGN.md` 10.4) : titre, phrase contextuelle chiffrée, action `ghost` « Voir l'accompagnement » vers la page formules, bouton de fermeture `X` (masque ce déclencheur pour ce bien). Toujours placé après le contenu utile. Jamais de modale bloquante, jamais devant une action essentielle. |
| `SaleRecap` | Bilan de vente | Écran « Vente terminée » sur `BrandPanel` : prix de vente, durée de commercialisation, contacts, visites, offres reçues. |
| `KeyFigures` | Chiffres clés | 4 tuiles en mobile (surface, pièces, chambres, étage), 6 tuiles en desktop : valeur en Archivo élargie 700, libellé dessous en secondaire, sur tuiles `--lk-stone-2` (`docs/DESIGN.md` 10.2). |
| `BrandPanel` | Aplat de marque | Conteneur en aplat `--lk-blue` (variante `navy`), dessin `facade.svg` en option. Pour les en-têtes d'accueil et les écrans de fin de parcours. |
| Titre de section | Titre de section (pas un composant) | Titre de section (H3, `docs/DESIGN.md` 3.2) : Archivo 600, casse normale, 16–17 px. Pas de majuscules, pas de numéro. |
| `PropertyCard` | Carte de bien | Variantes `compact` (recherche mobile, photo 110 × 96), `wide` (recherche desktop, photo 200 × 140) et `tile` (accueil, biens similaires, photo 120 px de haut) (`docs/DESIGN.md` 10.3). Contenu : photo (obligatoire, sinon `facade.svg`), prix (Archivo élargie), type · pièces · surface, lieu, 2 à 3 atouts en puces, badge DPE, mention « Dossier complet » si ≥ 5 documents du dossier et diagnostics complets. Toute la carte est un lien. Survol desktop : bordure `--lk-ink-3` (pas d'ombre). Favori : bouton séparé 44 × 44 en haut à droite de la photo. |
| `Gallery` | Galerie | Mobile : une photo pleine largeur 280 px, défilement à l'aimant, compteur `1 / 12` en bas à droite, boutons retour et favori en haut ; toucher = plein écran. Desktop : mosaïque 1 grande + 4 petites, dernière avec « + N photos » ; clic = visionneuse plein écran (fond `--lk-ink` 95 %, flèches 44 px, compteur, `Échap` pour fermer, focus piégé, clavier et swipe) (`docs/DESIGN.md` 10.3). |
| `PriceBlock` | Prix | Prix en Archivo élargie ; dessous, sur une seule ligne en secondaire : « 5 147 € / m², sans commission ». |
| `KeyFactsTable` | Ce qu'on sait avant de visiter | Lignes libellé / valeur (valeur en 600, chiffres tabulaires), séparateurs 1 px. |
| `StepProgress` | Avancement de vente | Segments horizontaux (un par étape), étape courante en bleu, « Étape 3 sur 6 » et titre de l'étape en titre de section (H3, `docs/DESIGN.md` 3.2). Version compacte (barre seule) et étendue (liste verticale des étapes avec état). |
| `TaskList` | Tâches | Case ronde : faite = pastille verte avec coche, à faire = cercle bleu, future = cercle gris. Tâche faite barrée et grisée. Chevron vers l'action. |
| `NextActionCard` | Prochaine action | Icône dans un carré teinté, titre, explication, 1 ou 2 boutons. Toujours en tête du dashboard. |
| `StatTile` | Indicateur | Chiffre Archivo élargie 22 px, libellé 11 px secondaire. |
| `MessageBubble` | Message | Largeur max 82 %, rayon 6 px. Reçu : fond blanc, bordure `--lk-line`, coin inférieur gauche 2 px. Envoyé : fond `--lk-blue`, texte blanc, coin inférieur droit 2 px. Auteur et heure en dessous (« Thomas · 9:12 », « Vous · 9:40 »). Séparateur de date centré. Message système (offre, visite) : pleine largeur, fond `--lk-stone-2`, icône à gauche, lien d'action (`docs/DESIGN.md` 10.5). |
| `ConversationHeader` | En-tête de conversation | Retour, vignette du bien 44 × 44, titre du bien tronqué, sous-titre, menu (`docs/DESIGN.md` 10.5). Variante conseiller : avatar « LK » fond `--lk-blue` à la place de la vignette, titre « Mon conseiller Leenkey », formule du bien, mention « Réponse sous 24 h ». Messages Leenkey signés « L'équipe Leenkey » avec le prénom de l'admin qui répond. |
| `AssistantSuggestion` | Suggestion IA | Encart `--lk-blue-tint`, bordure `--lk-blue-line`, icône `Sparkles`, titre « Réponse suggérée par l'assistant » pour une suggestion de réponse en messagerie, « Proposition de l'assistant » pour une proposition de description d'annonce (second libellé ajouté à `docs/DESIGN.md` 10.5 avec L1-29), texte, boutons Utiliser / Modifier / Ignorer. **C'est la seule forme d'une proposition de l'IA dans l'interface.** |
| `AssistantPanel` | Chat assistant | Mobile : page plein écran `/assistant`, ouverte depuis l'onglet ou le bouton d'en-tête. Desktop : panneau latéral droit 400 px, ouvert depuis le bouton flottant `AssistantFab` en bas à droite (`docs/DESIGN.md` 10.5). Suggestions de départ sous forme de pastilles. Actions proposées par l'IA affichées en carte de confirmation (section 12). |
| `ConfirmActionCard` | Action IA à confirmer | Résumé de l'action (« Remplacer la description de l'annonce »), aperçu avant / après si texte, boutons Confirmer / Annuler. |
| `EmptyState` | État vide | Dessin `facade.svg`, titre, phrase utile, action. |
| `BottomNav` | Navigation mobile | 5 onglets (4 pour l'admin), icônes au trait 22 px, libellé 11 px, actif en bleu. Vendeur : Ma vente, Dossier, Acheter, Messages (dont le conseiller), Compte. Acquéreur : Chercher, Favoris, Vendre, Messages, Compte. Admin : Annonces, Dossiers, Utilisateurs, Assistant. Un même compte achète et vend : l'onglet du milieu mène à l'autre côté (`DECISIONS.md` 2026-10-19). |
| `TopNav` | Navigation desktop | 72 px, logo, liens ; à droite « Vendre mon bien » (`primary`), cloche de notifications, favoris, avatar (ou « Mon compte » si non connecté) (`docs/DESIGN.md` 10.6). L'assistant s'ouvre par `AssistantFab`, pas depuis la barre. |
| `AdminShell` | Coque back office | Barre latérale 240 px fond `--lk-ink`, lien actif fond `--lk-blue`, compteurs en pastilles, zone principale fond `--lk-bg`. |
| `DataTable` | Tableaux admin | En-têtes 12 px 600 casse normale sur `--lk-stone-2`, lignes 56 px min, actions de ligne alignées à droite sous la ligne. |
| `Toast` | Retour d'action | Mobile : en bas au centre, au-dessus de la `BottomNav`. Desktop : en bas à droite. Fond `--lk-ink`, texte blanc, 5 s, `role="status"`. |
| `Dialog`, `Sheet` | Modales | shadcn. `Sheet` du bas sur mobile pour les filtres. Confirmations : dialogue centré 520 px en desktop, écran plein en mobile ; les confirmations à portée juridique (acceptation d'offre) sont toujours des écrans pleins (`docs/DESIGN.md` 10.8). |

Mappage `StatusBadge` :

| Statut | Fond | Texte | Libellé |
|---|---|---|---|
| `draft` | `--lk-stone-2` | `--lk-ink-2` | Brouillon |
| `pending` | `--lk-warning-bg` | `--lk-warning-fg` | En attente de validation |
| `published` | `--lk-success` | blanc | En ligne |
| `paused` | `--lk-blue-tint` | `--lk-blue` | En pause |
| `suspended` | `--lk-danger-bg` | `--lk-danger-fg` | Suspendue par Leenkey |
| `sold` | `--lk-ink` | blanc | Vendu |
| `rejected` | `--lk-danger-bg` | `--lk-danger-fg` | À corriger |

Les libellés ci-dessus sont ceux de la SPEC (« En ligne », « En attente de validation ») ; les couleurs sont celles de `docs/DESIGN.md` 10.2.

Icônes : **Lucide** uniquement (déjà dans shadcn), trait 2 px, jamais remplies ; l'assistant est représenté par l'icône Lucide `Sparkles` (`docs/DESIGN.md` 6).

### Mouvement

- Transitions de 140 à 220 ms, courbe `--ease-out-lk`, sur couleur, ombre, opacité, transformation. Jamais sur la hauteur ou la largeur (`docs/DESIGN.md` 9).
- Aucune animation d'entrée des listes ni des sections. Seul moment orchestré : l'écran de fin de parcours (« C'est envoyé », « C'est activé »), avec `facade.svg` en fondu.
- `prefers-reduced-motion` : toutes les animations désactivées.

### Maquettes de référence

Les maquettes du dossier `docs/maquettes/` (sources `.dc.html` ; versions HTML autonomes dans `docs/maquettes/html/` ; captures dans `docs/maquettes/png/`) appliquent la direction « Façade » (section 6) : elles font référence pour la structure, le contenu, la hiérarchie **et** le style (photos, aplats, Archivo, angles de 4 et 6 px). Ordre de priorité en cas d'écart : `docs/DESIGN.md` > captures `docs/maquettes/png/` > sources `.dc.html` ; les écarts connus sont listés dans `docs/DESIGN.md` section 17. Les photos sont des exemples libres de droits.

| Maquette | Écran |
|---|---|
| `Main.dc.html` | Planche du design system (couleurs, champs, boutons, statuts, carte de bien) |
| `Inscription.dc.html` | Inscription mobile |
| `Bien.dc.html` | Fiche du bien, étape 2 |
| `Annonce.dc.html` | Page annonce mobile |
| `Recherche.dc.html` | Recherche mobile |
| `Messagerie.dc.html` | Conversation mobile avec suggestion IA |
| `Dashboard.dc.html` | Dashboard vendeur mobile |
| `Formule.dc.html` | Choix de formule |
| `AdminAnnonces.dc.html` | Back office mobile |
| `RechercheDesktop.dc.html` | Recherche desktop |
| `AnnonceDesktop.dc.html` | Page annonce desktop |
| `AdminDesktop.dc.html` | Back office annonces desktop |
| `AccueilDesktop.dc.html` | Accueil acquéreur connecté `/acquereur` (desktop) : reprise de la dernière recherche, dossier acquéreur, nouveaux biens de l'alerte, visites et offres en cours, services |
| `Notifications.dc.html` | Panneau de notifications ouvert depuis la cloche : liste filtrée (Toutes, Mes recherches, Visites et offres) et état vide |
| `PlanEcrans.dc.html` | Plan de tous les écrans V2 |

Captures PNG de chaque maquette dans `docs/maquettes/png/` (à regarder en priorité, elles s'ouvrent sans navigateur).

---

## 8. Écrans : spécification détaillée

Pour toute question d'UX, `docs/DESIGN.md` fait foi (décision du 2026-10-08) ; cette section donne les règles métier et les contenus.

Pour chaque écran : route, contenu dans l'ordre, états (chargement, vide, erreur), règles. Tous les écrans sont conçus d'abord à 390 px (largeur des maquettes) puis étendus à 768 et 1280 px.

### 8.1 Accueil `/` (refait en V2, puis en direction C)

Depuis la refonte du 2026-10-26 (`docs/DECISIONS.md`, maquettes de `docs/design-handoff/`, mise en page en `docs/DESIGN.md` 13.1), l'accueil suit la direction C. Il remplace l'accueil dans la direction de la V1 (L1-41, L1-49), dont les sections « Où en êtes-vous », les deux sections sombres, le comparatif et la carte d'exemple sont retirés. Dans l'ordre :
- Photo d'une maison (droits confirmés par Younes, Q57), la pastille du slogan « Parce que le lien, c'est la clé » (2026-11-04), le titre « Leenkey vous donne les clés de votre vente. » et son sous-titre.
- Carte de recherche à trois onglets, « Valoriser mon bien » ouvert d'abord :
  - Valoriser : l'adresse choisie dans les suggestions de la Base Adresse Nationale ouvre `/estimer` avec elle (`?adresse=&cp=&ville=`, lus une fois, le département déduit du code postal), comme si elle avait été choisie à l'étape « Localisation » ; une adresse tapée sans suggestion choisie en demande une.
  - Vendre : l'adresse tapée ouvre la création du bien (`/vendeur/biens/nouveau?adresse=`, cherchée à l'étape 1), après l'inscription vendeur sans session.
  - Acheter : commune de la zone, type de bien, budget maximal, puis la recherche `/acheter` avec ces filtres (sur téléphone, un bouton vers la recherche).
- Accès directs (valoriser, déposer une annonce, formules), puis « Que voulez-vous faire ? » (quatre raccourcis).
- « Combien vous économisez avec Leenkey » : quatre prix de vente au choix ; frais d'agence pris à 5 % du prix, hypothèse dite sur la page (Q61), comparés au prix d'Accompagné lu dans `plans` (section absente si la table ne se lit pas) ; l'économie n'est jamais négative.
- « Biens à vendre près de chez vous » : les annonces en ligne à 10 km d'Épinay-sur-Orge, les plus récentes d'abord, filtrées par catégorie (tous, maisons, appartements, avec jardin, avec parking, terrains), le badge « Nouveau » pour une annonce en ligne depuis moins de 7 jours, « Voir les N biens » avec le nombre réel vers la recherche ; masqué sans annonce.
- Les trois étapes, les formules (noms et prix lus dans `plans`, Accompagné mis en avant, Q60), les trois questions de la V1 et le bandeau final, avec leurs textes de Cédric.
- Le formulaire de contact n'est plus sur l'accueil : il est sur `/contact`, mêmes champs et même envoi vers `/api/contact`.

### 8.2 Inscription `/inscription`

Maquette : `Inscription.dc.html`.
- Choix « Je vends » / « J'achète » en deux grandes cartes (préselectionné selon `?role=` ou la page d'origine).
- Champs : prénom et nom, email, téléphone (facultatif), mot de passe (8 caractères min., indicateur de robustesse discret).
- Case CGU + confidentialité obligatoire.
- Email de confirmation Supabase (template personnalisé, section 18).
- Après confirmation : vendeur → `/vendeur/biens/nouveau` (ou reprise de l'estimation si `?estimation=`), acquéreur → `/acquereur/profil`, ou retour à l'action d'origine (`?next=`).
- Mention en bas : « Vos données restent confidentielles. Aucune diffusion à des tiers. »

### 8.3 Création et fiche du bien `/vendeur/biens/nouveau` puis `/vendeur/biens/[id]`

Maquette : `Bien.dc.html`.

Création en 4 étapes (ordre de `docs/DESIGN.md` 12.2), `ProgressBar` « Étape 2 sur 4 · Caractéristiques » :
1. **Adresse** : autocomplétion Mapbox (France uniquement). Géocodage → `location`, calcul de `public_location` (décalage aléatoire stable de 150 à 250 m, graine = id du bien).
2. **Caractéristiques et photos** : type de bien, surface (`UnitInput` m²), Carrez, pièces, chambres, étage / nombre d'étages, année, DPE et GES (`SegmentedPicker`), chauffage, atouts (`ChipToggle`), charges courantes de copropriété par an (en euros entiers : montant moyen annuel de la quote-part du budget prévisionnel, stocké par mois dans `charges_monthly_cents`, `DECISIONS.md` 2026-12-20), taxe foncière, nombre de lots. Photos (`PhotoUploader`) : glisser-déposer ou sélection, 15 max, 10 Mo max chacune, JPEG/PNG/WebP (pas de HEIC, décision du 2026-10-08). Conversion serveur en WebP 400/800/1600. Réordonnancement par glisser. Choix de la photo principale. Légende optionnelle.
3. **Prix et description** : prix (`UnitInput` €), rappel de l'analyse de valeur (fourchette + valeur) avec écart en pourcentage, description (1 200 caractères max, compteur), bouton « Rédiger avec l'assistant » qui génère une proposition dans un `AssistantSuggestion`. Titre généré automatiquement (« Appartement 3 pièces 68 m² · Savigny-sur-Orge ») et modifiable.
4. **Aperçu** : prévisualisation exacte de la page annonce, puis « Envoyer en validation ».

Préremplissage depuis l'estimateur : `InfoNote` « Repris de votre analyse de valeur du [date]. Vérifiez et complétez. »

DPE (L1-65, réponse de Cédric du 2026-11-09, `DECISIONS.md`) : à l'étape 2, un bloc « Diagnostic de performance énergétique (DPE) » : classes énergie et climat, date du DPE, fourchette des dépenses annuelles d'énergie (€ / an) et année de référence des prix ; ou « Mon bien n'est pas soumis au DPE » et le motif (Q77). Facultatif dans un brouillon ; exigé pour « Envoyer en validation » pour tous les types sauf le terrain (pour un logement, DPE du 1er juillet 2021 au plus tôt et de moins de 10 ans ; règles de `dpe_rules`, L1-66). L'aperçu le signale avant l'envoi, avec « Compléter le DPE ». Une fois l'annonce envoyée, un DPE complet le reste, et seule l'équipe déclare une exemption ou le passage en terrain (le vendeur nous écrit).

Reprise du DPE à l'ADEME (L1-66, réponses de Cédric du 2026-11-10) : le vendeur saisit le numéro du DPE (13 caractères, « N° ADEME ») ; « Récupérer les informations de mon DPE » interroge les données ouvertes de l'ADEME et remplit les classes, la date, la consommation (kWh/m²/an) et les émissions (kg CO₂/m²/an), qu'il vérifie ; il saisit la fourchette des dépenses et l'année des prix, que le registre ne donne pas. Numéro inconnu, registre injoignable, DPE enregistré pour un autre code postal : dit, sans bloquer la saisie. Pour un « Autre bien », le vendeur choisit le type de DPE : logement, ou tertiaire (local professionnel : ni dépenses ni année des prix, consommation et émissions recommandées). Ce qui est exigé pour l'envoi suit la règle du type de DPE (`dpe_rules`) : le numéro toujours ; pour un logement, la consommation, les émissions, les dépenses et l'année des prix. Les motifs d'exemption proposés viennent de `dpe_exemption_reasons`. Le cinquième caractère du numéro dit le type de DPE (T : tertiaire) : un numéro de l'autre type est refusé. Une fois l'annonce envoyée, le type de DPE, comme l'exemption, est déclaré par l'équipe.

Documents avant l'envoi (Cédric, `DECISIONS.md` 2026-11-27) : « Envoyer en validation » demande aussi les diagnostics que les règles bloquent à l'envoi (`diagnostic_rules`, par défaut le rapport du DPE, ou un DDT qui le contient ; un bien non soumis au DPE et un terrain : rien). L'aperçu les nomme dans « Les documents à déposer avant l'envoi » et permet de les déposer sans quitter l'étape (le rapport, ou le DDT en une fois), avec « Pourquoi déposer votre DDT au plus tôt » ; sans eux, `listing_submit` refuse l'envoi (LKD01). Le DPE saisi à l'étape 2 reste exigé comme avant. Une annonce déjà envoyée ou en ligne n'est jamais retirée par une règle.

Occupation, bail et résidence (`DECISIONS.md` 2026-12-05, avenant n° 2) : à l'étape 2 et dans « Modifier les caractéristiques », pour tout type sauf le terrain, « À la vente, le bien sera : » (`SegmentedPicker` Libre / Loué) et « Pour vous, ce bien est : » (Résidence principale, Résidence secondaire, Bien locatif ; jamais publique). « Loué » ouvre le bloc « Le bail en cours » : nature du bail, début, prochaine échéance (facultative), loyer hors charges, charges locatives et dépôt de garantie (facultatifs), paiement des loyers (À jour / Retards / Impayés) ; enregistré avec les caractéristiques (`property_leases`). Un bail commencé doit être complet (nature, début, loyer, paiement) ; aucune de ces réponses n'est exigée pour l'envoi en validation. Jamais le nom du locataire.

Sauvegarde automatique à chaque étape (statut `draft`). Bouton « Enregistrer » explicite en haut.

Fin : « Envoyer en validation » → statut `pending`, écran de fin sur `BrandPanel` : « C'est envoyé. Nous relisons votre annonce sous 24 h et vous prévenons par email. »

Fiche du bien (après création) : depuis l'avenant n° 2, les rubriques de « Ma vente » (section 8.7, `DECISIONS.md` 2026-12-08) : **Informations du bien** (`/infos`), **Annonce et photos**, **Documents** (L3), **Visites** (L3), **Offres** (L2) et les autres. Récapitulatif en tête avec `KeyFigures` (surface, pièces, étage, prix/m²) et `StatusBadge`. Actions selon statut : modifier, mettre en pause, remettre en ligne, marquer vendu (confirmation), supprimer le brouillon ; **supprimer l'annonce** (DECISIONS.md 2026-11-22) en relecture, à corriger, en ligne ou en pause, après confirmation : fonction `listing_delete`, suppression logique de l'annonce et du bien, visites à venir annulées, documents du dossier de vente plus partagés et demandes d'accès en attente supprimées, conversations gardées, pas de remboursement ; refusée pour une annonce suspendue ou vendue, avec une offre acceptée ou des offres en attente de réponse ; elle attend la fin du délai de renonciation d'une formule payante non renoncée (L1-40), la confirmation menant à « Renoncer au contrat ». Une demande de mise en conformité de l'équipe (motif, date limite) est affichée en tête de la fiche. Toute modification d'une annonce publiée (prix, description, titre, photos) **la laisse en ligne** (décision client), enregistre une ligne dans `listing_revisions` et crée une notification admin « annonce modifiée » pour contrôle a posteriori. L'historique des modifications, notamment du prix, est visible par le vendeur (onglet Annonce) et par l'admin. Il n'est pas affiché publiquement en V2.

### 8.4 Recherche `/acheter`

Maquettes : `Recherche.dc.html`, `RechercheDesktop.dc.html`.

- Barre de recherche : ville ou code postal (autocomplétion Mapbox), rayon (2, 5, 10, 20 km).
- Filtres : type, budget min/max, surface min/max, pièces min, chambres min, extérieur (balcon, terrasse, jardin), stationnement, ascenseur, DPE max, « Dossier complet uniquement ». Mobile (`docs/DESIGN.md` 10.3 et 12.5) : `SearchBar` (champ + bouton filtres avec le nombre de filtres actifs), `Sheet` du bas pour tous les filtres, bouton « Voir N biens ». Desktop : `FilterBar`, une barre arrondie « Où ? · Type de bien · Budget · Pièces » dont chaque partie ouvre un panneau arrondi (tuiles, curseur de budget, pilules), puis « Filtres » (L1-54, L1-61). Depuis L1-61 (façon Airbnb, `DECISIONS.md` 2026-10-28) : sous la barre, à toutes les largeurs, les catégories (« Tous les biens », « Maisons », « Appartements », « Avec jardin », « Avec parking », « Terrains »), chacune un filtre gardé avec les autres ; sur téléphone, dessous, les filtres actifs qu'aucune catégorie ne montre, en puces qu'un appui retire.
- Tri : plus récents (défaut), prix croissant, prix décroissant, surface, prix au m².
- Filtres sérialisés dans l'URL (`?ville=savigny-sur-orge&rayon=5&budget_max=400000&pieces_min=3`), schéma Zod `SearchFilters` partagé avec les alertes.
- Liste : `ShowcaseCard` à photos qui tournent (L1-55, `docs/DESIGN.md` 10.3), pagination par 20 avec « Voir plus ».
- Carte Google Maps (`DECISIONS.md` 2026-10-26, `docs/DESIGN.md` 8), chargée sans clic (L1-63, `DECISIONS.md` 2026-10-28) : avec la page à côté de la liste en desktop, à l'ouverture de « Carte » sur téléphone ; marqueurs en pastille de prix (« 350 k€ »), marqueur de l'annonce survolée ou choisie dans le dégradé de la charte, grisé une fois vu ; un marqueur choisi montre son bien sur la carte (L1-62, façon Airbnb : photos, prix, lien ; boutons de zoom de Leenkey ; `docs/DESIGN.md` 8). Mobile et tablette : bouton flottant « Carte » qui l'ouvre en plein écran. Desktop : liste 620 px à gauche, carte à droite sur le reste de la largeur. Regroupement au dézoom (au-delà de 3 pastilles qui se chevauchent, pastille ronde avec le nombre) et « Rechercher dans cette zone » au déplacement, qui limite la liste à la zone vue (`bbox=sud,ouest,nord,est` dans l'adresse, combinée aux filtres) : L1-16b (`DECISIONS.md` 2026-11-24, `docs/DESIGN.md` 8).
- Bouton « Créer une alerte » (L3 ; en L1, bouton masqué).
- Requête : fonction SQL `search_listings(filters jsonb, bbox, sort, page)` qui lit `public_listings`, avec index GIST sur `public_location` et index sur `price_cents`, `surface_m2`, `rooms`, `city`.
- Vide : « Aucun bien ne correspond. Élargissez le rayon ou le budget, ou créez une alerte pour être prévenu. »

### 8.5 Page annonce `/annonce/[slug]`

Maquettes : `Annonce.dc.html`, `AnnonceDesktop.dc.html`.

Ordre du contenu (mise en page mobile et desktop : `docs/DESIGN.md` 12.7 et 12.8) :
1. `Gallery`. Boutons retour, partage et favori (partage ajouté par Younes le 2026-10-28, L1-60 : partage de l'appareil, sinon lien copié ; `DECISIONS.md`).
2. En mobile, prix (`PriceBlock`) et `DpeBadge` en premier, puis titre, lieu (quartier, ville), `StatusBadge` si non publiée (aperçu vendeur), pastille « Dossier complet » si applicable. En desktop, le prix est dans la colonne de droite.
3. **`KeyFigures`** : surface, pièces, chambres, étage (6 tuiles en desktop), juste sous la galerie photo.
4. Vendeur (`ContactCard`) : prénom, « Vente accompagnée par Leenkey » si formule payante, « Répond en général sous 24 h » uniquement si le temps de réponse médian réel est < 24 h (sinon rien).
5. Description (repliée à 6 lignes sur mobile).
6. **« Ce que vous savez avant de visiter »** : une seule `KeyFactsTable` qui regroupe les caractéristiques complètes et les informations utiles avant visite : charges de copropriété par an avec leur équivalent par mois (« 1 800 € / an (soit 150 € / mois) », `DECISIONS.md` 2026-12-20), taxe foncière, lots, travaux votés et procédures (issus de l'analyse des documents en L3 ; « Non renseigné » sinon), documents disponibles avec « Demander l'accès ». En desktop, la carte vient sous la `KeyFactsTable`, sur la largeur de la colonne (`docs/DESIGN.md` 12.8, L1-16).
6 bis. Occupation (`DECISIONS.md` 2026-12-05) : une ligne « Occupation » des caractéristiques, « Libre à la vente » ou « Vendu loué · nature du bail · loyer hors charges · échéance », lue par `public_listing_occupancy` ; rien tant que le vendeur n'a pas répondu ; jamais le dépôt de garantie, la situation des paiements ni la résidence du vendeur.
7. Carte avec la zone approximative (cercle de 400 m de rayon autour de `public_location`), jamais l'adresse, et « Voir la rue » (Street View le plus proche du point public), chargée quand le bloc approche de l'écran, sans clic (L1-16, L1-63).
7 bis. **Informations réglementaires** (L1-65, L1-66), sous les caractéristiques : « Non soumis au DPE (motif : …). » (le motif relu par l'équipe), ou, pour un logement, « Logement à consommation énergétique excessive. » (classes de `dpe_rules` : F et G) et la fourchette des dépenses annuelles d'énergie avec l'année des prix (« abonnements compris ») ; un local professionnel (DPE tertiaire) n'a ni l'une ni l'autre ; pour toutes les annonces, terrain compris : « Les informations sur les risques auxquels ce bien est exposé sont disponibles sur le site Géorisques : www.georisques.gouv.fr » (lien). La consommation (kWh/m²/an) et les émissions (kg CO₂/m²/an) ne figurent à côté de leur classe (« D · 215 kWh/m²/an ») que si la règle du type de DPE le dit (`dpe_rules.figures_public`, désactivé : avec le code postal, ces deux chiffres désignent un seul DPE, ou quelques-uns, dans les données ouvertes de l'ADEME, donc l'adresse ; Q78). La date et le numéro du DPE ne sont jamais publics : avec la commune et les classes, les données ouvertes de l'ADEME donnent l'adresse du bien.
8. Résumé de l'assistant (L2) : 2 phrases factuelles générées à la publication, stockées, régénérées à chaque modification. `AssistantNote` (encart `--lk-blue-tint`) ; en desktop, sous la `PriceColumn`. Mise en œuvre (L2-05, `DECISIONS.md` 2026-11-15) : écrit par une tâche planifiée toutes les 5 minutes (jamais par le vendeur), à partir de ce que le public lit de l'annonce ; retiré dès qu'une modification en demande un nouveau ; lu par `public_listing_summary`.
9. Barre d'action : mobile, `ActionBar` fixée en bas (« Contacter le vendeur » + bouton visite) ; desktop, `PriceColumn` collante à droite avec `PriceBlock`, `ContactCard` et les boutons « Contacter le vendeur », « Demander une visite », « Faire une offre » (L2).

Règles d'accès aux actions :
- Non connecté → inscription avec `?next=` vers l'action.
- « Contacter » : compte acquéreur requis.
- « Demander une visite » : envoie une demande dans la conversation ; la réservation se fait via invitation du vendeur (L3).
- « Faire une offre » : financement au moins `declared` (L2). Sinon renvoi vers le profil avec explication.

SEO : `generateMetadata` (titre « Appartement 3 pièces 68 m² à Savigny-sur-Orge · 350 000 € · Leenkey »), données structurées `RealEstateListing` + `Offer`, image Open Graph générée (`/api/og/[slug]`) avec photo principale, prix et surface en Archivo élargie sur bandeau bleu. Compteur de vues incrémenté côté serveur une fois par visiteur et par jour (cookie), hors vendeur et admin.

### 8.6 Messagerie `/messages`, `/messages/[id]`

Maquette : `Messagerie.dc.html`.

- Liste : une ligne par conversation, vignette du bien, interlocuteur, dernier message, heure, pastille non lu. Vendeur : regroupement par bien si plusieurs biens.
- Conversation : en-tête `ConversationHeader` avec vignette, titre du bien et sous-titre « Avec [prénom] · [libellé exact du statut de financement] » ; le statut de financement de l'acquéreur n'est affiché qu'au vendeur (l'acquéreur voit « Avec [prénom] »), toujours avec le libellé exact de `FinancingBadge`, jamais « validé ». Bulles, séparateurs de date, messages système (visite confirmée, offre reçue).
- Côté vendeur, bouton « Suggérer une réponse » → `AssistantSuggestion` au-dessus de la zone de saisie. « Utiliser » remplit le champ (n'envoie pas) ; « Modifier » idem avec focus ; « Ignorer » ferme. Le message envoyé porte `ai_suggested = true` si issu d'une suggestion.
- Côté vendeur, bouton calendrier → inviter cet acquéreur à réserver une visite (L3).
- Signaler la conversation (menu).
- Supprimer la conversation (menu, 2026-12-10, `DECISIONS.md` 2026-12-09) : un participant retire une conversation `listing` de **sa** liste, après confirmation (« Supprimer cette conversation ? »). Ce n'est pas une suppression : l'autre participant la garde avec tous ses messages, l'équipe Leenkey continue de tout lire (modération, signalements, litiges ; offres et visites y sont tracées) ; elle est comptée comme lue pour celui qui la retire (plus de pastille ni de notification), et elle revient dans sa liste dès qu'un message arrive après ce moment. Jamais pour la conversation conseiller. Table `conversation_hides`, fonction `conversation_hide`, filtre dans `conversation_summaries` (migration `20261211100000_conversation_hide.sql`).
- Temps réel : Supabase Realtime sur `messages` filtré par `conversation_id`. Mise à jour de `*_last_read_at` à l'ouverture.
- Le premier message d'un acquéreur crée la conversation (limite : 1 conversation par acquéreur et par annonce).
- Anti-abus : 20 messages / heure / utilisateur, 5 nouvelles conversations / jour / acquéreur.

**Conversation conseiller (`kind = 'advisor'`)**
- Créée automatiquement par le webhook Stripe à l'activation d'Accompagné ou Sérénité, une par bien, avec un premier message système signé « L'équipe Leenkey » : « Bonjour, je suis votre conseiller Leenkey pour la vente de votre bien. Écrivez-moi ici à tout moment : je vous réponds sous 24 h. »
- Côté vendeur : épinglée en tête de `/messages` avec `ConversationHeader` (variante conseiller, avatar « LK »), et accessible depuis le dashboard (bouton « Écrire à mon conseiller »).
- Côté Leenkey : `/admin/messages` (boîte partagée, non-lus en tête) et onglet « Messages » du dossier client. Tout admin peut répondre ; le message affiche le prénom de l'admin.
- L'assistant IA du vendeur dispose de l'outil `contact_advisor` : il poste dans cette conversation un résumé de la question (type `assistant_handoff`) après confirmation du vendeur.
- En Autonomie, pas de conversation conseiller : à la place, la carte du conseiller grisée, « Accessible avec la formule Accompagné », avec « Voir les formules » (décision du 2026-11-12).
- Interventions du conseiller (`DECISIONS.md` 2026-11-23, section 11 bis) : avec une formule qui en vend, la carte « Mon conseiller Leenkey » de « Ma vente » et une ligne au-dessus du champ de la conversation disent « 2 interventions utilisées sur 4 » et mènent à « Demander une intervention » (`/vendeur/biens/[id]/intervention`) ; la demande est aussi un message du vendeur dans cette conversation (« Demande d'intervention : Prix et stratégie », puis ses mots). Écrire au conseiller n'est jamais une intervention et n'est jamais bloqué.
- Mise en œuvre (L1-34, `DECISIONS.md` 2026-11-09) : ouverte par la base dès que la formule en vigueur comprend le droit `advisor` (déclencheur différé sur `subscriptions`, `advisor_conversation_ensure`), fermée en écriture sans ce droit ; accueil selon le démarrage immédiat (Q76) ; carte « Mon conseiller Leenkey » ou invitation « Échanger avec un conseiller Leenkey » sur le tableau de bord ; `/admin/messages` et `/admin/messages/[id]` (cadre de la messagerie), lien « Écrire au vendeur » depuis le dossier à la place d'un onglet ; `contact_advisor` passe par `ai_advisor_handoff`.

### 8.7 Dashboard vendeur `/vendeur`

Maquette : `Dashboard.dc.html`.

- En-tête `SellerHeader` (fond `--lk-navy`, `docs/DESIGN.md` 10.4) : salutation, bouton assistant, carte du bien (vignette, titre, prix, date de publication, `StatusBadge`), `StepProgress` compact avec « Étape 3 sur 6 · Contacts et visites » et le nom de la formule.
- Plusieurs biens : sélecteur de bien sous la salutation.
- **Prochaine action** (`NextActionCard`) : calculée par une fonction `getNextAction(property)` selon des priorités fixes : 1) annonce refusée à corriger ; 2) offre reçue non lue ; 3) message du conseiller non lu ; 4) visite à confirmer ; 5) message acquéreur sans réponse depuis plus de 24 h ; 6) première tâche non faite de l'étape en cours ; 7) sinon, conseil de l'étape. Le dashboard a la même logique pour les trois formules : seules les tâches et le libellé de qui agit changent.
- `StatTile` × 3 : vues sur 7 jours, contacts, acquéreurs qualifiés (financement ≥ `declared`).
- « À faire » : `TaskList` de l'étape en cours, lien « Toutes les étapes » vers la vue étendue.
- Conversations récentes (3), lien vers `/messages`.
- Offres (L2) : dernières offres avec montant, écart au prix, statut.
- Visites à venir (L3).
- Formule payante : bouton « Écrire à mon conseiller » et dernier message du conseiller.
- `UpgradePrompt` : au plus un à la fois, placé après le contenu utile, choisi par `getUpgradePrompt(property)` (section 11 bis). Jamais en Sérénité.
- Bien vendu : le dashboard est remplacé par `SaleRecap`.
- Brouillon non publié : le dashboard est remplacé par une invitation à terminer la fiche.
- Aucun bien : `EmptyState` « Publiez votre premier bien » → estimateur ou création directe.

**Espace vendeur à deux niveaux** (avenant n° 2, `DECISIONS.md` 2026-11-27 et 2026-12-08, maquettes `EspaceVendeur.dc.html` et `MaVente.dc.html`, notes `docs/maquettes/EspaceVendeur-NOTES.md`). Ce qui précède décrit le tableau de bord d'**un** bien ; il vit désormais dans « Ma vente » de ce bien.

- **Mon espace vendeur** `/vendeur` : « Bonjour [prénom] », « Mon espace vendeur » ; `StatTile` biens en ligne, biens vendus (quand il y en a), actions à faire (une par bien : sa prochaine action quand elle attend le vendeur, un brouillon à terminer compris) ; « Mes ventes » et « Vendre un bien » ; onglets « En cours », « Brouillons », « Terminées » (`?onglet=`, un onglet vide n'apparaît pas, « En cours » toujours) ; une carte par vente : photo, nom, type et surface, adresse, prix, `StatusBadge`, formule, `StepProgress`, prochaine action (ou « Vente terminée le … »), compteurs non nuls (conversations non lues, offres à traiter, visites à venir, documents manquants, documents à actualiser ; jamais les vues), bouton « Gérer ma vente » (« Reprendre la création » pour un brouillon, « Voir le bilan de ma vente » pour une vente terminée) ; « Mes dernières notifications » (les quatre dernières de la cloche). Les compteurs de tous les biens sont lus en une fois, jamais une requête par bien. Un vendeur qui n'a qu'un bien est redirigé vers « Ma vente » de ce bien ; `/vendeur?bien=<id>` vers « Ma vente » de ce bien s'il est au vendeur ; `/vendeur/dossier` vers `/vendeur`. Aucun bien : l'`EmptyState` ci-dessus.
- **Ma vente** `/vendeur/biens/[id]` : en-tête du bien sur la nuit (photo, « Ma vente », nom du bien en titre de la page, prix et date de publication, adresse, statut, `StepProgress` avec la formule), puis la rubrique. Rubriques : **Tableau de bord** (la page elle-même : prochaine action, offres à traiter, « Démarches en attente » — offres, visites à venir, conversations non lues, demandes d'intervention en cours —, « À faire », « Documents » — pièces du dossier notaire à fournir, « Points à vérifier », « Documents à actualiser ou à compléter » —, chiffres, conseiller, conversations, proposition de formule ; la pause, la suspension et la demande de mise en conformité de l'annonce y sont dites), **Étapes** `/etapes`, **Informations du bien** `/infos` (chiffres clés, référence, adresse, caractéristiques, avis de valeur), **Annonce et photos** `/annonce` et `/photos` (statut de l'annonce et actions selon le statut, puis deux sous-onglets), **Contacts** `/contacts` (les conversations des acquéreurs de ce bien, ouvertes dans `/messages/[id]`), **Visites** `/visites`, **Offres** `/offres`, **Documents** `/documents`, **Conseiller Leenkey** `/conseiller` (carte du conseiller ou invitation aux formules, compteur des interventions), **Formule** (lien vers `/vendeur/formule?bien=`, absent pour une vente terminée). À partir de 1 024 px, colonne du bien à gauche (« Mon espace vendeur », « Changer de bien » avec « Toutes mes ventes », rubriques avec le nombre de conversations non lues, de visites à venir et d'offres à traiter) ; en dessous, retour et « Changer de bien » dans l'en-tête, rubriques en onglets défilants sous l'en-tête. Un seul bien : ni retour ni « Changer de bien », « Vendre un autre bien » dans la colonne. Une vente terminée s'ouvre en lecture (bilan, documents, offres).
- **Navigation** : BottomNav vendeur « Mes ventes », « Acheter », « Messages », « Compte » ; colonne de l'espace (hors « Ma vente ») « Mon espace vendeur », « Messages », puis « Acheter », « Mon compte ».

### 8.8 Formule `/vendeur/formule`

Maquette : `Formule.dc.html` (contenu à mettre à jour selon la section 11 bis).

- Titre « Un forfait fixe par bien. Jamais de commission. »
- Trois cartes, contenu lu depuis `plans` : nom, phrase d'accroche, prix, liste des inclusions. Autonomie : formule actuelle par défaut. Sérénité mise en avant « Le plus complet ».
- Sous les cartes : le tableau comparatif de la section 11 bis (18 lignes, coches et tirets), repliable sur mobile.
- Formule actuelle marquée d'une coche verte. Formule inférieure : non sélectionnable. Passage Accompagné → Sérénité : bouton « Passer à Sérénité pour 510 € ».
- Si la page est ouverte depuis un déclencheur (`?from=offer_received`), rappel du contexte en tête : « Vous avez reçu une offre de 327 000 €… ».
- Rassurance : « Paiement sécurisé par carte via Stripe. Reçu envoyé par email. Forfait payé une fois, pour ce bien. Sans abonnement. »
- Retour de Stripe : `/vendeur/formule?paiement=ok` (écran de confirmation sur `BrandPanel` : « C'est activé. Votre conseiller Leenkey vous écrit sous 24 h. Vous pouvez déjà lui écrire. ») ou `?paiement=annule`.

### 8.9 Espace acquéreur `/acquereur`, `/acquereur/profil`

- Accueil (maquette `AccueilDesktop.dc.html`, mise en page `docs/DESIGN.md` 12.10) : `BrandPanel` avec salutation, carte « Reprendre votre dernière recherche » avec le nombre de nouveaux biens, complétude du dossier acquéreur (si financement non renseigné ou sans justificatif, bloc en tête ; pas de ligne « Identité vérifiée », aucune vérification d'identité n'étant prévue : `DECISIONS.md` Q25), favoris, conversations, visites à venir (L3), offres envoyées avec leur statut et leur historique (L2), alertes (L3). Le carrousel « Nouveaux biens dans votre alerte » n'apparaît qu'à partir du lot 3. « Nos services » : premier bouton « Valoriser mon bien » (→ `/estimer`) ; « Calculer mon budget » et « Prix au m² de la zone » en attente de `DECISIONS.md` Q25.
- Profil : projet (`SegmentedPicker`), villes ciblées, budget max, apport, besoin de prêt et montant, situation (texte court). Passe le statut à `declared` dès que projet, budget, apport et besoin de prêt sont renseignés.
- Justificatif (L2) : type (liste des justificatifs acceptés), date du document, fichier PDF ou image (5 Mo). Statut `document_provided`. Avertissement non bloquant si le document a plus de 3 mois.
- Mise en œuvre (L2-02, `DECISIONS.md` 2026-11-13) : section « Justificatif de financement » sous le formulaire du projet ; une image de plus de 3,5 Mo est réduite dans le navigateur, un PDF de plus de 3,8 Mo refusé (limite de 4,5 Mo par requête de l'hébergeur) ; fichier ouvert par `/documents/financement/{id}` (URL signée de 10 minutes, acquéreur et équipe seulement) ; « Remplacer » et « Retirer » ; troisième étape du dossier acquéreur.
- Encart explicatif permanent : « Le vendeur voit le statut de votre dossier de financement (déclaré, justificatif fourni, justificatif vérifié). Il ne voit ni votre justificatif ni les montants de votre profil. Les montants figurent uniquement dans les offres que vous choisissez d'envoyer. » (à ajuster selon la réponse de Cédric sur l'accès au justificatif, voir `DECISIONS.md`.)

### 8.10 Offre d'achat `/offres/nouvelle`, `/offres/[id]` (lot 2)

Voir section 13.

### 8.11 Visites (lot 3)

Voir section 14.

### 8.12 Documents (lot 3)

Voir section 15.

### 8.13 Assistant `/assistant` et panneau

Voir section 12.

Mise en œuvre (L2-06, `DECISIONS.md` 2026-11-15) : `/assistant` ouvre l'assistant acquéreur avec `?annonce=<id>` (l'annonce consultée) ou `?contexte=acquereur`, pour un compte qui achète ; sinon l'assistant vendeur pour un compte qui vend (`?bien=<id>`). Entrées côté acquéreur : `AssistantFab` de son espace à partir de 768 px, bouton à côté de la cloche de son accueil sur téléphone, pied du panneau des notifications, lien « Demander à l'assistant » sur la page d'une annonce pour un compte acquéreur connecté.

### 8.14 Compte `/compte`

Informations personnelles, email (changement avec confirmation), mot de passe, préférences de notification (messages, offres, alertes), rôles (ajouter « Je vends » / « J'achète »), export de mes données (JSON, RGPD), suppression du compte (confirmation par saisie de l'email ; suppression logique immédiate, anonymisation sous 30 jours par cron ; biens publiés dépubliés). *Livré en L2-10 (`docs/DECISIONS.md` 2026-11-16) : confirmation par le mot de passe et une case à cocher, suppression refusée pendant une vente en cours et pour un compte admin, offres en attente retirées ou refusées.* *2026-12-10 (`DECISIONS.md`) : « Mes données » mène à `/compte/donnees`, qui affiche lisiblement tout ce que renvoie `account_export` (rubriques Identité et compte, Vente, Achat, Échanges, Assistant, Technique) et s'enregistre en PDF ; le JSON n'y est qu'un lien discret en bas de page.*

### 8.15 Back office

Voir section 17.

---

## 9. Moteur d'étapes de vente

### Principe

Chaque bien a un parcours de vente fait d'étapes, elles-mêmes faites de tâches. Le modèle d'étapes dépend de la formule. Les tâches se cochent soit manuellement (par le vendeur ou par Leenkey), soit automatiquement sur un événement.

### Les six étapes (validées par le client)

Fichier `supabase/seed/02_sale_steps.sql`. Une ligne `sale_steps` par étape **et par formule** : même code et même titre, tâches et `owner` qui varient. Les déclencheurs automatiques sont entre parenthèses.

| # | Code | Titre affiché | Objectif |
|---|---|---|---|
| 01 | `prepare` | Préparer ma vente | Déterminer la valeur du bien et préparer tout ce qui est nécessaire avant la commercialisation |
| 02 | `publish` | Créer et publier mon annonce | Créer une annonce attractive et mettre le bien en vente sur Leenkey |
| 03 | `contacts_visits` | Gérer mes contacts et mes visites | Centraliser les acquéreurs intéressés et organiser les visites |
| 04 | `offers` | Recevoir et négocier mes offres | Recevoir des offres structurées et décider de façon éclairée |
| 05 | `notary` | Préparer ma vente avec le notaire | Préparer un dossier complet pour que le notaire prenne le relais |
| 06 | `closing` | Finaliser ma vente | Suivre la transaction jusqu'à la signature définitive |

Tâches par étape et par formule (A = Autonomie, C = Accompagné, S = Sérénité ; « vendeur » ou « Leenkey » = qui coche) :

**01 Préparer ma vente**
- A, C, S : Analyse de valeur faite (`estimation.linked`) · Fiche du bien complète (`property.complete`) · Photos ajoutées, 6 minimum (`photos.min6`) · Documents à préparer identifiés (`documents.checklist_viewed`) · Diagnostics nécessaires identifiés (`documents.diagnostics_listed`).
- C, S en plus : Définir mon prix de mise en vente (vendeur depuis le 2026-12-13, `listing.price_confirmed` : l'annonce envoyée avec son prix ; une fois cochée : « Prix de mise en vente fixé par le vendeur », colonne `sale_step_tasks.done_title` ; libellé de Cédric du 2026-12-10, audit UX P-04, `DECISIONS.md`).
- S en plus : Dossier de vente ouvert (Leenkey) · Pièces disponibles contrôlées (Leenkey) · Pièces manquantes listées (Leenkey).

**02 Créer et publier mon annonce**
- A, C, S : Annonce rédigée (`listing.draft_complete`) · Annonce envoyée (`listing.submitted`) · Annonce en ligne (`listing.published`).
- C, S en plus : Annonce relue et optimisée par le conseiller (Leenkey) · Prix revu avec le conseiller (Leenkey).

**03 Gérer mes contacts et mes visites**
- A, C, S : Premier contact reçu (`conversation.created`) · Créneaux de visite ouverts (`visit_slot.created`, L3) · Première visite effectuée (`visit.done`, L3).
- C, S en plus : Point sur les retours de visite avec le conseiller (Leenkey).

**04 Recevoir et négocier mes offres**
- A, C, S : Offre reçue (`offer.submitted`, L2) · Offre acceptée (`offer.accepted`, L2).
- C, S en plus : Offre analysée avec le conseiller (Leenkey).
- S en plus : Transmission du dossier vers le notaire préparée (Leenkey).

**05 Préparer ma vente avec le notaire**
- A, C, S : Notaire choisi (`notary.chosen` : le notaire indiqué dans « Votre notaire », à faire de nouveau s'il est retiré) · Dossier notaire complet (`documents.notary_ready`, L3) · Dossier transmis au notaire (`notary.file_sent` : un envoi au notaire, même coupé ensuite ; vendeur en A et C, Leenkey en S) · Avant-contrat signé (`precontract.signed` : l'avant-contrat déposé par le vendeur, sa signature confirmée, ou la date de l'avant-contrat saisie sur l'offre acceptée ; vendeur ou Leenkey).
- S en plus : Pièces contrôlées et points de vigilance signalés (Leenkey) · Coordination avec le notaire en cours (Leenkey).

**06 Finaliser ma vente**
- A, C, S : Conditions suspensives levées (vendeur ou Leenkey) · Acte authentique signé (vendeur ou Leenkey → `listing.sold`).
- S en plus : Échéances suivies avec le notaire (Leenkey).

Fin de parcours : statut « Vendu », `SaleRecap` (prix de vente, durée de commercialisation en jours depuis `published_at`, contacts, visites, offres reçues). L'économie estimée par rapport à une commission d'agence est en attente de décision (`DECISIONS.md`) : ne pas l'afficher tant qu'elle n'est pas confirmée, mais stocker `sold_price_cents` (colonne à ajouter sur `listings`) pour pouvoir la calculer plus tard.

### Implémentation

- `core/steps/engine.ts` : `emitEvent(propertyId, event)` coche les tâches dont `auto_trigger` correspond, puis avance `current_step_code` si toutes les tâches obligatoires de l'étape sont faites. Appelé depuis les server actions et les webhooks concernés.
- `core/steps/next-action.ts` : `getNextAction` (règles de la section 8.7).
- Passage à une formule payante : bascule du modèle d'étapes en conservant les tâches déjà faites (correspondance par `code`).
- Toute progression d'étape crée une notification in-app.

> **Tâches cochées par les données et boutons d'action (`DECISIONS.md` 2026-12-13, retour de Cédric).** Le prix, le notaire, l'envoi au notaire et l'avant-contrat se cochent depuis ce que Leenkey tient déjà (`sale_sync_tasks`, déclencheurs sur `listings`, `property_notaries`, `notary_transmissions.status`, `documents` et le changement de formule, `supabase/migrations/20261214120000_sale_tasks_auto.sql`) ; seule « Notaire choisi » se décoche, et seulement si la donnée l'avait cochée (jamais une tâche cochée par une personne). Le vendeur ne les coche plus à la main ; l'équipe marque encore « Dossier transmis au notaire » (Sérénité) et « Avant-contrat signé » depuis un dossier. Le notaire, l'envoi et le prix ne font jamais avancer la vente jusqu'à leur étape (un notaire est souvent connu tôt). Dans « À faire », « Toutes les étapes » et « Prochaine action », une tâche de ce type montre un bouton qui mène là où elle se fait, à la place de « Fait » ou « C'est fait » (`leenkey/properties/task-buttons.ts`) : « Choisir » (formulaire « Votre notaire », `#notaire`), « Transmettre » (`#dossier-notaire`), « Déposer » (dépôt, type avant-contrat choisi, case « Je confirme que cet avant-contrat est signé par toutes les parties »), « Définir mon prix » (champ du prix de l'annonce, `#prix`), « Compléter » (pièces du dossier notaire à fournir, `?etape=manquantes`), et pour les autres tâches à événement : photos, fiche, annonce, documents, créneaux, vente.

> **Mise en œuvre (L1-23, `DECISIONS.md` 2026-10-26).** La base coche les tâches elle-même, depuis les événements qu'elle tient (déclencheurs sur `properties`, `photos`, `listings`, `messages`, `supabase/migrations/20261026100000_sale_engine.sql`), et tient l'étape en cours : la plus avancée de la première étape qui a une tâche obligatoire à faire et de l'étape qu'un événement a atteinte ; les tâches sautées restent à faire, une tâche cochée par un événement ne se décoche plus. `declareSaleEvent` (`leenkey/properties/sale-events.ts`, à la place de `core/steps/engine.ts` : un événement de vente est du métier) déclare les événements qu'un écran seul connaît (documents, L3-04). La formule de la vente suit l'abonnement actif du bien ; elle reprend les tâches faites par leur code. Une étape atteinte crée la notification `step.advanced` (dans l'application). `getNextAction` : règles 6 et 7 dans `core/steps/next-action.ts`, les autres dans `leenkey/properties/next-action.ts` ; les règles 2 à 4 arrivent avec les offres, la conversation conseiller et les visites.

---

## 10. Messagerie et notifications

### Notifications

Fonction unique `notify(profileId, type, payload)` dans `core/notifications/`. Elle crée la ligne `notifications` et, si le canal email est actif pour ce type et que la préférence de l'utilisateur l'autorise, programme l'email.

> **Mise en œuvre (L1-22, `DECISIONS.md` 2026-10-24).** `notify()` est la fonction SQL `notification_add` (rôle de service seulement) : la base l'appelle elle-même pour les événements qu'elle tient (déclencheurs sur `messages` et `listings`), les webhooks et les crons par `core/notifications/notify.ts`. Une ligne garde les faits de l'événement (`data`) ; son libellé est écrit depuis son type (`lib/i18n/fr.ts`). L'email attend dans la table (`email_after`) et part avec `/api/cron/send-notification-emails`, regroupé ; la préférence est lue au moment de l'envoi. Types en place : `message.new`, `listing.pending`, `listing.published`, `listing.rejected` ; les autres arrivent avec leurs événements.

| Type | In-app | Email | Regroupement |
|---|---|---|---|
| `message.new` | oui | oui | Un email maximum par conversation toutes les 15 min ; si l'utilisateur a lu entre-temps, pas d'email |
| `listing.published` | oui | oui | — |
| `listing.rejected` | oui | oui | — |
| `listing.compliance_requested`, `listing.compliance_reminder`, `listing.deleted` (vendeur, DECISIONS.md 2026-11-22) | oui | oui | — |
| `listing.pending` (admin) | oui | oui | Digest si > 3 en 1 h (au plus 3 emails par heure, les annonces en attente regroupées, L1-22) |
| `offer.received` | oui | oui | — |
| `offer.answered` | oui | oui | — |
| `offer.expired` | oui | oui | — |
| `offer.received_team` (admin) | oui | oui | Ajouté le 2026-11-21 : offre reçue sur une vente dont la formule comprend un conseiller, emails groupés |
| `financing.checked` | oui | oui | Ajouté le 2026-11-21 : à l'acquéreur, quand son justificatif est contrôlé |
| `report.handled` | oui | oui | Ajouté le 2026-11-21 : à l'auteur d'un signalement, quand il est clos |
| `visit.invited` | oui | oui | — |
| `visit.booked` | oui | oui | — |
| `visit.reminder` | oui (L3-02, `DECISIONS.md` 2026-11-18) | oui | J-1 à partir de 8 h, heure de Paris |
| `visit.cancelled` | oui | oui | Ajouté en L3-02 : à la partie qui n'a pas annulé |
| `visit.feedback_requested` | oui | oui | Ajouté en L3-03 : le lendemain d'une visite qui a eu lieu, une fois, à l'acquéreur et au vendeur |
| `document.shared` | oui | oui | Un email par bien et par jour |
| `document.access_requested` | oui | oui | — |
| `document.needs_attention` | oui | oui | Ajouté en L3-05 : document illisible, incomplet ou du mauvais type ; un email par bien pour ceux relevés dans l'heure |
| `document.to_refresh` | oui | oui | Ajouté le 2026-12-08 (avenant n° 2) : un document du dossier à actualiser (fin passée, ou dans 30 jours) ou le dossier à compléter (PV d'AG), une fois par document et par événement ; un email par bien pour ceux relevés ensemble, toujours envoyé (son propre dossier, comme `document.needs_attention`) |
| `case.created` (admin) | oui | oui | — |
| `advisor.message` | oui | oui | Même regroupement que `message.new` |
| `advisor.message_from_client` (admin) | oui | oui | Aussi pour une demande d'intervention du conseiller (2026-11-23) : « Demande d'intervention de … », lien vers `/admin/messages/interventions` |
| `offer.withdrawn` | oui | oui | — |
| `offer.viewed` | oui | non | Ajouté en L2-04a : à l'acquéreur, à la première ouverture de son offre par le vendeur (SPEC 13) |
| `listing.revised` (admin) | oui | non | — |
| `listing.team_edited` (vendeur) | oui | oui | Ajouté le 2026-11-24 (L1-30e) : annonce modifiée par l'équipe depuis le back office, avec le motif |
| `account.created` (admin) | oui | oui | À la confirmation de l'adresse email ; emails regroupés sur 20 minutes (`DECISIONS.md` 2026-11-08) |
| `plan.activated` | oui | oui | — |
| `alert.match` | non | oui | Digest quotidien |
| `step.advanced` | oui | non | — |

**Notifications push (application mobile, APP-01, `DECISIONS.md` 2026-11-29).** À chaque notification non lue de moins d'une heure d'un compte qui a un appareil (`push_devices`), le déclencheur `notifications_push` appelle `/api/cron/send-push` (pg_net, `site_url` et `cron_secret` du Vault, comme les tâches de la section 19) ; la route réclame la notification (`pushed_at`), puis l'envoie en une demande au service de push d'Expo pour tous les appareils actifs de son destinataire (`core/notifications/expo-push.ts`, `DECISIONS.md` 2026-12-25 ; Expo la remet à Firebase et à APNs), lit une fois les reçus d'Expo, et désactive les jetons qu'Expo dit ne plus être joignables (`DeviceNotRegistered`) ; tout autre refus est journalisé, l'appareil gardé. Contenu : le titre de la cloche, écrit depuis le type (« Nouveau message de Chloé »), jamais le détail (ni le texte d'un message, ni un montant, ni une adresse, ni le titre d'une annonce) ; données : le lien de la notification, ouvert par l'application. Pas de push pour les notifications de l'équipe (types « (admin) » du tableau ci-dessus). Pas de nouvel essai : la cloche et l'email restent.

Cloche de notifications dans `TopNav` (desktop) et en haut du dashboard (mobile), avec compteur de non lues (Realtime). Au clic : panneau `NotificationPanel` (maquette `Notifications.dc.html`, `docs/DESIGN.md` 10.7), latéral droit de 420 px en desktop, plein écran en mobile, regroupé par « Aujourd'hui » / « Cette semaine » / « Plus ancien », filtres par catégorie, « Tout marquer comme lu », état vide qui invite à créer une alerte (acquéreur) ou à compléter l'annonce (vendeur).

---

## 11. Paiement Stripe

### Produits

Créés par Younes dans Stripe (test puis live), identifiants reportés dans `plans.stripe_price_id` via seed et variables `STRIPE_PRICE_ACCOMPAGNE`, `STRIPE_PRICE_SERENITE`. Prix TTC : 990 € et 1 500 €. Un prix supplémentaire « Passage Accompagné → Sérénité » à 510 €, variable `STRIPE_PRICE_UPGRADE`.

### Flux

0. **Récapitulatif avant paiement** (vente conforme, L1-40, décision du 2026-10-15) sur `/vendeur/formule` : nom de la formule, bien concerné, liste exacte des prestations (fiche formule, Q30), prix TTC, durée de 12 mois sans renouvellement automatique, retour en Autonomie à l'échéance, droit de rétractation de 14 jours, coordonnées du médiateur (Q32). Deux cases **non précochées** : « J'ai lu et j'accepte les CGU et les CGV » (obligatoire, versions affichées) et « Je demande que les prestations commencent avant la fin du délai de rétractation de 14 jours… » (facultative, texte de `docs/juridique/`). Bouton : « Commander et payer 990 € TTC » (ou 1 500 €, 510 € pour le passage à Sérénité).
1. Server action `startCheckout(propertyId, plan, { acceptedTerms, earlyStart })` : refuse sans acceptation des CGU et CGV, vérifie la propriété, la formule actuelle, crée une Checkout Session (`mode: 'payment'`, `customer_email`, `metadata: { property_id, owner_id, plan, kind: 'new'|'upgrade', early_start, terms_version }`, `success_url`, `cancel_url`, `locale: 'fr'`, factures automatiques activées `invoice_creation.enabled = true`, `allow_promotion_codes: true`).
2. Redirection vers Stripe.
3. Webhook `checkout.session.completed` sur `/api/webhooks/stripe` :
   - vérification de la signature ;
   - insertion dans `stripe_events` (si déjà présent → 200 sans rien faire) ;
   - création de `subscriptions` avec `plan_snapshot` (fiche formule acceptée) et `early_start_requested_at` ; `ends_at` = début de l'accompagnement + 12 mois (`plan_term_start`, décision du 2026-12-13 : le jour du paiement avec démarrage immédiat, sinon le lendemain de la fin du délai de rétractation ; les outils de la formule, eux, sont actifs dès le paiement) ; en cas d'upgrade, `replaced_by` sur l'ancienne et les 12 mois repartent, du début de l'accompagnement de ce passage (son propre délai de rétractation, son propre choix de démarrage immédiat) ;
   - lignes `legal_acceptances` (CGU et CGV, contexte `checkout`, version acceptée) ;
   - mise à jour de `sale_progress.plan`, bascule du modèle d'étapes ;
   - création d'un `case` source `plan_purchase`, avec la date de premier contact : immédiate si démarrage immédiat demandé, sinon à partir du 15e jour ;
   - création de la conversation conseiller (`kind = 'advisor'`) si elle n'existe pas, avec le message d'accueil (section 8.6) ;
   - notifications vendeur (`plan.activated`) et admin (`case.created`) ;
   - **e-mail récapitulatif** (support durable) : formule, prix, bien, date, durée, début des prestations, fiche formule, CGV et CGU acceptées, informations et formulaire de rétractation (PDF joints ou liens durables).
4. Le retour sur `success_url` n'active rien : l'écran de confirmation lit l'état en base et affiche « Paiement en cours de confirmation » tant que le webhook n'est pas passé (rafraîchissement toutes les 2 s, 30 s max).
5. **Rétractation** : pendant 14 jours après la souscription, bouton visible « Renoncer au contrat » sur `/vendeur/formule` (et lien dans l'e-mail récapitulatif). Il enregistre `withdrawal_requested_at`, envoie un accusé de réception par e-mail, notifie l'admin et ajoute une note au dossier. Remboursement intégral par Cédric depuis Stripe sous 14 jours (valeur provisoire, Q31). **Depuis le 2026-11-26** (`DECISIONS.md`) : les prestations payantes s'arrêtent dès la demande, sans attendre le remboursement (le bien est en Autonomie pour tous les droits ; aucune étape de la vente n'est bloquée) ; après un passage d'Accompagné à Sérénité, le vendeur choisit de renoncer au passage seul (retour à Accompagné, 510 € remboursés, durée initiale et historique d'Accompagné conservés) ou aux deux commandes (retour à Autonomie, 1 500 €), tant que les deux délais courent ; délai d'Accompagné passé, seul le passage se renonce. Fonction `subscription_withdraw(abonnement, portée 'full' | 'upgrade')`, qui vérifie elle-même le dernier jour du délai (`withdrawal_last_day`, même calcul que `withdrawalEnds` ; la tolérance de 20 jours de L1-40 n'existe plus). Le dossier de la formule (`cases`, `plan_purchase`) suit : titre à jour à chaque changement de formule, « Rétractation · formule … » dès une rétractation de tout, clôture automatique avec une note une fois le remboursement intégral enregistré ; ni l'annonce, ni les documents, ni les échanges, ni l'avancement de la vente ne sont touchés.
6. **Échéance** : à `ends_at`, le bien repasse en Autonomie (`property_current_plan`) ; le cron quotidien met à jour `sale_progress.plan` et prévient le vendeur 30 jours avant.

Événements écoutés : `checkout.session.completed`, `charge.refunded` (formule marquée remboursée, les droits payants s'arrêtent, `case` note automatique ; pas de bascule automatique du modèle d'étapes : signalé à l'admin). Pour une rétractation (2026-11-26), les droits sont déjà arrêtés depuis la demande : `charge.refunded` enregistre le remboursement, dit ce qu'il reste à rembourser de la demande et clôture le dossier une fois tout remboursé.

Remboursements : faits par Cédric depuis le dashboard Stripe (hors application en V2).

Documents (`DECISIONS.md` 2026-11-26) : la page de paiement demande l'adresse de facturation ; la facture Stripe de la commande porte « Paiement : Facture acquittée » et « TVA non applicable, article 293 B du CGI. », et part en pièce jointe de l'email récapitulatif. Chaque remboursement donne un avoir Stripe (note « Remboursement suite à l'exercice du droit de rétractation. TVA non applicable, article 293 B du CGI. » après une rétractation, « Remboursement. … » sinon) et un email « Confirmation de votre remboursement » au vendeur, avoir joint, une fois par avoir (ceux que le code a créés ; un avoir fait à la main dans Stripe est envoyé par Stripe). Sans PDF, l'email part avec un lien. Un email non parti est renvoyé au passage suivant ou par « Renvoyer l'email » du back office. `/vendeur/formule` : « Mes factures et paiements » (tous les paiements du compte, statut, facture, avoirs), PDF servis par `/vendeur/formule/document` au propriétaire de la formule et à l'équipe (adresse de Stripe seulement, 30 par quart d'heure et par compte). Logo et identité de la société sur ces documents : tableau de bord Stripe (`docs/STRIPE-DOCUMENTS.md`).

Mise en œuvre (L1-26, `DECISIONS.md` 2026-11-03) : identifiants des prix lus dans `STRIPE_PRICE_*` (pas dans `plans.stripe_price_id`), montant vérifié contre la table `plans` à chaque commande ; écritures du webhook dans deux fonctions SQL idempotentes (`stripe_checkout_complete`, `stripe_charge_refunded`) ; la conversation conseiller au paiement arrive avec L1-34, l'email récapitulatif, la rétractation et l'échéance avec L1-40 ; au remboursement, la vente suit la formule en vigueur (déclencheurs de L1-23). Mise en œuvre de L1-40 (`DECISIONS.md` 2026-11-08) : bouton « Renoncer au contrat » au-dessus des formules pendant les 14 jours (dernier jour calculé comme le premier contact, `withdrawalEnds`), boîte de confirmation (formule, bien, date de la commande, adresse de l'accusé de réception), fonction `subscription_withdraw` (propriétaire seulement, une seule fois, refus au-delà de 20 jours en base), note et réouverture du dossier, notification et email à l'équipe ; email récapitulatif complet au paiement ; job `subscriptions-daily` (section 19). Le renouvellement en ligne est reporté (`BACKLOG-V3.md`) : le rappel invite à le demander par email.

Tests : Stripe CLI (`npm run stripe:listen`) en local, cartes de test documentées dans `docs/RECETTE.md`.

---

## 11 bis. Formules, droits et montée en gamme

> **Blocages réglementaires, pas freemium (`DECISIONS.md` 2026-11-27).** Les règles des diagnostics (`diagnostic_rules`) peuvent bloquer l'envoi en validation ou la première visite tant qu'un document obligatoire manque : c'est une exigence réglementaire et de qualité, identique pour les trois formules ; aucune règle ne lit la formule, et le dépôt est ouvert à toutes.

### Contenu des formules (texte client, à charger dans `plans`)

Textes de Younes du 2026-11-06 (`DECISIONS.md`), qui remplacent ceux du cahier des charges, relus par Cédric le 2026-12-13 (`DECISIONS.md` 2026-12-13 : IA par formule, limites de l'assistant, envoi au notaire, formulation des services du conseiller) et publiés le 14 décembre 2026 (`supabase/seed/01_plans.sql`, migration `20261214100000_plans_texts_2026_12.sql`, section 3 des CGV). Titre de la section des formules de l'accueil : « Les formules Leenkey », sous-titre « Vendez à votre rythme, avec l'accompagnement qui vous convient. »

**Autonomie, gratuit.** « Tous les outils pour gérer votre vente vous-même. »
Rapport de valeur de votre bien · Création et publication de votre annonce sur Leenkey avec l'aide de l'IA · Espace personnel et suivi de votre vente · Messagerie et gestion des demandes de visite · Réception des offres d'achat · Accès aux informations communiquées par les acquéreurs · Assistant IA pour vous guider à chaque étape : 10 questions par jour · Checklist et liste des documents à préparer, avec la lecture automatique du type et de la date de validité de chaque document déposé · Envoi sécurisé de votre dossier à votre notaire.
Gratuit, sans carte bancaire et sans obligation de passer à une formule payante. Pas d'appel avec un conseiller (le « call stratégique de 30 minutes » de la V1 n'est plus proposé).

**Accompagné, 990 €.** « Vous gérez votre vente, un conseiller vous accompagne à chaque étape. » Tout Autonomie, plus :
Un conseiller Leenkey dédié · Aide à la compréhension de votre rapport de valeur et des données du marché immobilier · Relecture et optimisation de votre annonce · Recommandations pour valoriser votre bien et préparer les visites · Suivi des performances de votre annonce et pistes d'amélioration · Outils et conseils méthodologiques pour organiser vos échanges avec les acquéreurs · Aide à la compréhension des informations figurant dans les offres reçues · Aide à la préparation et à l'organisation de vos documents · Assistant IA étendu : analyse complète de vos documents (synthèse, points d'attention, incohérences entre les pièces) et réponses aux questions des acquéreurs à partir des documents que vous partagez · Assistant IA : 100 questions par jour · 1 rendez-vous initial de 30 minutes et 4 interventions personnalisées de 20 minutes.
Forfait fixe par bien · 12 mois d'accompagnement.

**Sérénité, 1 500 €.** « Votre vente avance, nous vous accompagnons jusqu'à la signature. » Tout Accompagné, plus :
6 interventions personnalisées de 20 minutes au lieu de 4 · 2 vérifications de complétude de votre dossier documentaire, sans validation juridique · Préparation de votre dossier de vente : organisation des documents, diagnostics et identification des pièces manquantes · Relecture de vos documents par l'équipe Leenkey, en plus de l'analyse automatique · Vérification de votre dossier par l'équipe avant son envoi au notaire, en plus des 2 vérifications de complétude : vous validez ensuite l'envoi · Accompagnement administratif et organisationnel après l'acceptation de l'offre, comprenant le rappel des échéances importantes et une aide à la préparation des échanges avec le notaire, jusqu'à la signature de l'acte authentique, dans la limite de la durée du forfait souscrit.
Forfait fixe par bien · 12 mois d'accompagnement.

Formulation des services du conseiller (Cédric, 2026-12-13, loi Hoguet) : jamais « regard personnalisé sur le prix », « stratégie de vente », « préparer les échanges avec les acquéreurs », « explications sur les offres » ni « suivi jusqu'à la signature » pour décrire ce que fait le conseiller.

Ne jamais mentionner de « garantie juridique » ni de « relecture des actes » (exclu par le client), ni de photos professionnelles ou de visites réalisées par Leenkey (non proposées).

**Durée et fin de formule** (décision du 2026-10-15 ; valeurs provisoires en attendant la fiche contractuelle de Cédric, Q30) : une formule payante couvre un bien pendant 12 mois à compter du début de l'accompagnement du conseiller (le jour de la souscription avec démarrage immédiat, sinon le lendemain de la fin du délai de rétractation ; CGV article 7, `DECISIONS.md` 2026-12-13), renouvelables à l'échéance, jamais automatiquement : au tarif en vigueur, pour 12 nouveaux mois, proposé par le rappel 30 jours avant l'échéance, avec le choix de l'autre formule payante à son prix (2026-11-06, Q75). Sans renouvellement, le bien repasse en Autonomie : l'annonce reste en ligne, les prestations humaines s'arrêtent. Un passage d'Accompagné à Sérénité fait repartir les 12 mois ; le vendeur qui renonce au passage seul retrouve la durée initiale de sa formule Accompagné (2026-11-26). Les outils automatiques de la formule (assistant étendu, 100 questions par jour) sont disponibles dès la validation du paiement ; sans demande de démarrage immédiat à la commande, l'accompagnement du conseiller débute à la fin du délai de rétractation, avec un premier contact dans un délai d'un jour ouvré (section 11, CGV articles 6, 8 et 11, décision de Younes du 2026-12-13). Le client qui se rétracte sans démarrage immédiat ne doit rien pour les outils automatiques utilisés.
**Durée et fin de formule** (décision du 2026-10-15 ; valeurs provisoires en attendant la fiche contractuelle de Cédric, Q30) : une formule payante couvre un bien pendant 12 mois à compter du début de l'accompagnement du conseiller (décision de Younes du 2026-12-13, CGV article 4) : le jour du paiement quand le client a demandé un démarrage immédiat, sinon le lendemain de la fin du délai légal de rétractation ; les outils automatisés de la formule sont disponibles dès le paiement ; s'applique aux commandes passées à partir de la mise en ligne de cette règle, les formules déjà souscrites gardent leur échéance ; renouvelables à l'échéance, jamais automatiquement : au tarif en vigueur, pour 12 nouveaux mois, proposé par le rappel 30 jours avant l'échéance, avec le choix de l'autre formule payante à son prix (2026-11-06, Q75). Sans renouvellement, le bien repasse en Autonomie : l'annonce reste en ligne, les prestations humaines s'arrêtent. Un passage d'Accompagné à Sérénité fait repartir les 12 mois, à compter du début de l'accompagnement de ce passage (même règle) ; le vendeur qui renonce au passage seul retrouve la durée initiale de sa formule Accompagné (2026-11-26). Sans demande de démarrage immédiat à la commande, le conseiller ne contacte le client qu'à partir du 15e jour (délai de rétractation, section 11).

### Tableau comparatif (page formules)

Libellés alignés sur les fiches du 2026-11-06 et la formulation de Cédric du 2026-12-13 (`lib/i18n/sections/billing.ts`).

| Fonctionnalité | Autonomie | Accompagné | Sérénité |
|---|---|---|---|
| Analyse de valeur | ✓ | ✓ | ✓ |
| Espace vendeur / tableau de bord | ✓ | ✓ | ✓ |
| Assistant IA | ✓ | ✓ | ✓ |
| Création de l'annonce avec l'IA | ✓ | ✓ | ✓ |
| Publication sur Leenkey | ✓ | ✓ | ✓ |
| Messagerie acquéreurs | ✓ | ✓ | ✓ |
| Agenda / visites | ✓ | ✓ | ✓ |
| Réception d'offres structurées | ✓ | ✓ | ✓ |
| Checklist des documents et lecture rapide de chaque document | ✓ | ✓ | ✓ |
| Envoi sécurisé du dossier au notaire | ✓ | ✓ | ✓ |
| Conseiller dédié | — | ✓ | ✓ |
| Aide à la compréhension du rapport de valeur et des données du marché | — | ✓ | ✓ |
| Relecture et optimisation de l'annonce | — | ✓ | ✓ |
| Aide à la compréhension des informations figurant dans les offres reçues | — | ✓ | ✓ |
| Aide à la préparation et à l'organisation des documents | — | ✓ | ✓ |
| Assistant IA étendu : analyse complète des documents, 100 questions par jour par bien | — | ✓ | ✓ |
| Préparation du dossier de vente | — | — | ✓ |
| Relecture des documents par l'équipe Leenkey | — | — | ✓ |
| Vérification du dossier par l'équipe avant son envoi au notaire | — | — | ✓ |
| Accompagnement administratif jusqu'à la signature de l'acte authentique | — | — | ✓ |

### Droits (`plan_entitlements`)

| Feature | Autonomie | Accompagné | Sérénité | Effet dans l'application |
|---|---|---|---|---|
| `advisor` | | ✓ | ✓ | Conversation conseiller, bouton « Écrire à mon conseiller », outil IA `contact_advisor` |
| `human_price_strategy` | | ✓ | ✓ | Tâche « Définir mon prix de mise en vente » à l'étape 01 (du vendeur, cochée par l'envoi de l'annonce avec son prix depuis le 2026-12-13) |
| `human_listing_review` | | ✓ | ✓ | Tâches Leenkey de relecture à l'étape 02 ; badge admin « relecture humaine due sous 24 h » |
| `human_offer_analysis` | | ✓ | ✓ | Tâche Leenkey « offre analysée » ; bouton admin « Marquer comme analysée » |
| `negotiation_support` | | ✓ | ✓ | Affichage dans le dossier admin |
| `sale_file_building` | | | ✓ | Tâches Leenkey de constitution du dossier ; Leenkey peut déposer des documents sur le bien |
| `deep_document_review` | | | ✓ | Revue humaine des analyses IA : l'admin annote et marque les documents « revus par Leenkey » |
| `notary_coordination` | | | ✓ | Tâches Leenkey des étapes 05 et 06 ; vérification du dossier par l'équipe avant son envoi au notaire (`DECISIONS.md` 2026-12-10) |
| `closing_follow_up` | | | ✓ | Rappels d'échéances, suivi des conditions suspensives |
| `ai_extended` | | ✓ | ✓ | « Assistant étendu » (`DECISIONS.md` 2026-12-10) : analyse complète des documents du dossier de vente (sans lui, lecture rapide : type, date, validité) ; réponses de l'assistant d'un acquéreur à partir des documents partagés ; quand un bien gagne ce droit, ses documents lus rapidement reçoivent leur analyse complète automatiquement |

Tout le reste (annonce, messagerie acquéreurs, visites, offres, documents, checklist, assistant IA, aide à la rédaction de l'annonce, lecture rapide des documents, envoi du dossier au notaire par lien sécurisé) est ouvert aux trois formules. L'envoi au notaire fait partie de « finaliser » (`DECISIONS.md` 2026-12-10) : jamais réservé à une formule ; `notary_coordination` ajoute seulement la vérification du dossier par l'équipe avant l'envoi. Depuis le 2026-12-10 (`DECISIONS.md`), l'analyse complète des documents et les réponses aux acquéreurs à partir des documents partagés demandent `ai_extended` ; les analyses complètes faites avant restent visibles quelle que soit la formule, et un acquéreur consulte toujours les documents partagés (aucune étape essentielle de la vente n'en dépend).

### Interventions du conseiller (demande, motif, compteur)

Ajouté le 2026-11-23 (`DECISIONS.md`, demande de Cédric du 2026-11-19). Les formules payantes vendent un nombre d'interventions du conseiller par bien et un rendez-vous initial (textes des formules : « 1 rendez-vous initial de 30 minutes et 4 interventions personnalisées de 20 minutes », « 6 interventions […] au lieu de 4 »).

- **D'où vient le nombre** : `plans.advisor_interventions` (4 pour Accompagné, 6 pour Sérénité, vide pour Autonomie), donnée de référence de `supabase/seed/01_plans.sql`, à côté des droits. Le code ne compare jamais un nom de formule : il lit `advisor_intervention_summary(bien)` (le droit `advisor` de la formule en vigueur et son nombre). Une formule sans nombre : ni compteur ni demande.
- **Ce qui compte** : une intervention que l'équipe a marquée **faite**, depuis le début de la formule en vigueur (la première commande de la chaîne de ses passages, `subscriptions.replaced_by`). Une demande en attente, planifiée ou annulée ne compte pas ; le rendez-vous initial non plus. Une demande en cours (demandée ou planifiée) retient toutefois l'une des interventions restantes : il n'y a jamais plus de demandes en cours que d'interventions à donner. Après un passage à une formule supérieure, le nombre est celui de la nouvelle formule et les interventions déjà faites restent comptées ; une formule achetée de nouveau après son échéance repart de zéro.
- **La demande** (`advisor_intervention_request`, `security definer`) : le bien est au vendeur, son compte actif, la formule a le droit `advisor` et vend des interventions, il en reste. Motif obligatoire (Prix et stratégie, Annonce, Visites, Offre reçue, Documents, Autre) et message de 10 à 2 000 caractères. Elle est aussi le message du vendeur dans la conversation conseiller, ce qui prévient tous les comptes admin (cloche et email groupé de l'équipe).
- **Demandes en cours** : quand les interventions faites et les demandes en cours atteignent le nombre de la formule, une nouvelle demande est refusée et la page dit « Vos demandes en cours couvrent déjà les interventions restantes. » avec « Écrire à mon conseiller ». Une demande en cours est annulée avec l'annonce supprimée ou le compte fermé ; quand la formule arrive à échéance ou est remboursée, elle ne tient plus (l'équipe ne la voit plus dans « À traiter », elle ne retient plus d'intervention) et reste lisible dans « Vos demandes ».
- **Avant la fin du délai de rétractation** (commande sans démarrage immédiat, section 11) : la page dit « Votre accompagnement commence le … : nous vous répondons à partir de cette date », jamais « sous 2 jours ouvrés » ; le back office dit « Accompagnement à partir du … (fin du délai de rétractation) » sur ce qui attend.
- **À la limite** : la demande est refusée, la page dit « Les 4 interventions de votre formule sont utilisées. Vous pouvez toujours écrire à votre conseiller dans votre conversation. » avec « Écrire à mon conseiller » ; s'il existe une formule en vente, plus chère, qui vend plus d'interventions (lue dans `plans`), « La formule Sérénité en comprend 6. » et « Voir les formules » (le passage existant de `/vendeur/formule`). La messagerie n'est jamais fermée pour cela, aucune étape essentielle de la vente n'en dépend.
- **Rendez-vous initial** : affiché à part (« Rendez-vous initial : à planifier / planifié / fait »), jamais compté ; l'équipe le planifie ou le marque fait depuis le back office (`admin_advisor_initial_meeting`).
- **Écran du vendeur** `/vendeur/biens/[id]/intervention` (G5) : le compteur et sa barre, le rendez-vous initial, « Votre demande » (motif, message, « Envoyer ma demande », « Nous vous répondons sous 2 jours ouvrés, du lundi au vendredi »), « Vos demandes » (motif, message, « En attente », « Planifiée », « Faite », « Annulée »). La note interne de l'équipe n'est jamais montrée au vendeur.

### Déclencheurs de montée en gamme

`core/billing/upgrade-prompts.ts` : `getUpgradePrompt(property)` renvoie au plus un déclencheur, le premier de la liste dont la condition est vraie, qui n'a pas été masqué pour ce bien et dont la formule cible est supérieure à la formule actuelle. Seuils dans `plans`-like config `lib/config/upgrade.ts`, modifiables sans migration.

| Code | Condition | Cible | Texte |
|---|---|---|---|
| `offer_accepted` | Offre acceptée, formule < Sérénité | Sérénité | « Votre offre est acceptée. La prochaine étape consiste à constituer et transmettre votre dossier au notaire. Vous pouvez continuer seul ou confier à Leenkey la préparation et le suivi de votre dossier jusqu'à la signature. » (Accompagné : « Passer à Sérénité : +510 € ») |
| `offer_received` | Offre `submitted` ou `viewed` en attente, formule Autonomie | Accompagné | « Vous avez reçu une offre de {prix} pour un prix affiché de {prix affiché}. Vous pouvez la traiter vous-même ou demander à un conseiller Leenkey de l'analyser avec vous et de vous accompagner dans votre négociation. » |
| `visits_no_offer` | ≥ 3 visites effectuées, 0 offre | Accompagné | « Plusieurs visites ont déjà eu lieu sans offre. Un conseiller Leenkey peut analyser avec vous les retours et votre positionnement. » |
| `contacts_no_visit` | ≥ 5 contacts, 0 visite, publiée depuis ≥ 21 jours | Accompagné | « Vous recevez des contacts mais peu de demandes de visite. Faisons le point sur votre annonce et votre stratégie. » |
| `low_contacts` | < 3 contacts, publiée depuis ≥ 14 jours | Accompagné | « Votre annonce génère peu de demandes. Faites le point sur votre prix et votre stratégie avec un conseiller Leenkey. » |
| `file_incomplete` | Étape 05 atteinte ou ≥ 3 pièces obligatoires manquantes après 30 jours de publication | Sérénité | « Plusieurs documents sont encore nécessaires pour préparer votre vente. Leenkey peut constituer et suivre votre dossier avec vous jusqu'au notaire. » |
| `listing_ready` | Annonce complète, juste avant « Envoyer en validation » | Accompagné | « Votre annonce est prête. Vous souhaitez faire vérifier votre prix, votre présentation et votre annonce par un conseiller Leenkey ? » |
| `valuation_done` | Bien créé depuis l'estimation, étape 01 | Accompagné | « Vous connaissez maintenant la valeur de votre bien. Besoin d'aide pour définir votre prix et votre stratégie de mise en vente ? » |

Les seuils (3, 5, 14, 21, 30) sont des propositions en attente de validation par Cédric (`DECISIONS.md`).

Règles :
- Jamais de modale, jamais à la place ou devant un bouton d'action essentiel (accepter une offre, publier, répondre).
- Le traitement d'une offre reçue est identique pour les trois formules ; le déclencheur s'affiche à côté, pas avant.
- Un déclencheur masqué (bouton de fermeture `X` de l'`UpgradePrompt`) ne réapparaît pas pour ce bien ; `offer_received` et `offer_accepted` peuvent réapparaître pour une nouvelle offre.
- Mesure : `shown_at`, `clicked_at`, `dismissed_at` et la conversion (subscription créée dans les 7 jours suivant `clicked_at`) sont visibles dans le tableau de bord admin.

Mise en œuvre (L2-09, `DECISIONS.md` 2026-11-16) : module dans `leenkey/billing/upgrade-prompts.ts` (ses conditions connaissent offres et contacts), seuils dans `lib/config/upgrade.ts`. Une proposition par offre pour `offer_received` et `offer_accepted` (`upgrade_prompts.subject_id`). `contacts_no_visit`, `visits_no_offer` et `file_incomplete` attendent que visites et dossier soient comptés (lot 3) ; `low_contacts` et `contacts_no_visit` s'éteignent dès qu'une offre est reçue ; aucune proposition tant qu'une formule payante n'est pas commandable (Q32). Emplacements : tableau de bord, aperçu avant envoi (`listing_ready`), étape du prix (`valuation_done`), page de l'offre.

Dans l'application mobile (`DECISIONS.md` 2026-12-23) : aucune proposition n'est affichée (`propertyUpgradePrompt` ne rend rien quand la demande vient de l'application), une formule ne s'y achetant pas ; le site dans un navigateur est inchangé.

## 12. Assistant IA

### Principes

1. L'assistant **agit** sur les données de la plateforme, pas seulement en conversation.
2. Toute action qui modifie quelque chose passe par une **confirmation explicite** de l'utilisateur (`ConfirmActionCard`).
3. Il répond à partir de la **base de connaissances de Leenkey** (l'expertise de Cédric), pas de connaissances générales sur l'immobilier quand une fiche existe.
4. Il ne donne **aucun avis juridique ou fiscal engageant**. Il explique, il oriente, il renvoie vers Cédric ou le notaire.
5. Il peut **passer la main à un humain** à tout moment.
6. **Aucun justificatif de financement ni aucune pièce d'identité n'est envoyé au modèle** (décision du 2026-10-15). L'analyse IA de documents (L3-05) porte uniquement sur les documents du dossier de vente ; le contrôle des justificatifs de financement reste humain (admin).

### Contextes

| Contexte | Où | Outils disponibles |
|---|---|---|
| `seller` | Espace vendeur, panneau et `/assistant` | voir ci-dessous |
| `buyer` | Espace acquéreur, page annonce (L2) | voir ci-dessous |
| `admin` | Back office | voir ci-dessous |

### Outils

Chaque outil : `core/ai/tools/<nom>.ts` exportant `{ name, description, input: ZodSchema, requiresConfirmation, contexts, execute(input, ctx) }`. `execute` utilise le client Supabase **avec la session de l'utilisateur** (RLS appliquée), **jamais le service role**. Quand l'écriture dépasse les droits de l'utilisateur (`create_case`), l'outil appelle en RPC une fonction SQL `security definer` dédiée (section 5).

| Outil | Contexte | Écrit ? | Description |
|---|---|---|---|
| `search_knowledge` | tous | non | Recherche sémantique dans `knowledge_base` filtrée par audience ; renvoie 5 fiches max |
| `get_my_properties` | seller | non | Liste des biens du vendeur avec statut, formule, étape |
| `get_property_details` | seller | non | Détail d'un bien du vendeur (caractéristiques, annonce, estimation) |
| `get_sale_progress` | seller | non | Étape en cours, tâches faites et à faire, prochaine action |
| `get_listing_stats` | seller | non | Vues, contacts, conversations, offres |
| `draft_listing_description` | seller | non | Produit une proposition de description, pas écrite : rendue à l'assistant, qui la propose avec `update_listing_description` et sa confirmation (décision du 2026-11-02) ; à l'étape « Prix et description », la même rédaction s'affiche en `AssistantSuggestion` |
| `update_listing_description` | seller | **oui** | Remplace la description (confirmation avec avant / après) |
| `update_listing_price` | seller | **oui** | Modifie le prix (confirmation, rappel de l'écart à l'estimation) |
| `summarize_offer` | seller | non | Répond aux questions du vendeur sur une offre reçue à partir de sa `synthesis`, dans la conversation avec l'assistant (L2). Pas de bouton « Expliquer cette offre » en V2 (V3). Depuis L2-07 : les 10 offres les plus récentes d'un bien, avec la synthèse calculée à la lecture (gabarits, `offers.synthesis` reste vide) ; de l'acquéreur, le prénom et la ville seulement ; jamais un conseil d'accepter, de refuser ou de négocier. |
| `summarize_contacts` | seller | non | Résume les contacts reçus : qui, statut de financement, dernière activité |
| `create_case` | seller, buyer | **oui** | Crée un `case` avec résumé de la conversation (Autonomie et acquéreurs), via la fonction SQL `create_case` (`security definer`). Vendeur : L1-31 (objet et résumé relus avant l'envoi ; refusé pour un bien dont la formule comprend un conseiller, renvoyé vers `contact_advisor`) ; acquéreur : L2-06 |
| `contact_advisor` | seller (`advisor`) | **oui** | Poste un résumé de la question dans la conversation conseiller du bien |
| `get_upgrade_context` | seller | non | Renvoie la formule, les droits et le déclencheur actif, pour que l'assistant sache ce qui est inclus |
| `search_listings` | buyer | non | Traduit une demande en `SearchFilters` (Zod) et renvoie 5 biens + le lien de recherche (L2). Mise en œuvre (L2-06) : le modèle écrit la demande dans 14 champs, le code en fait une recherche lue comme la page `/acheter` lit son adresse ; les biens s'affichent en cartes dans la conversation, avec le lien vers la recherche ; le lieu est une commune ou un code postal de 5 chiffres |
| `get_listing_public` | buyer | non | Détails publics d'une annonce (L2) : ce que montre sa page, jamais l'adresse |
| `summarize_shared_documents` | buyer | non | Résume les documents partagés avec cet acquéreur pour ce bien (L3). Mise en œuvre (L3-07, `DECISIONS.md` 2026-11-22) : entrée `listingId` (une annonce, ou vide pour tous les documents partagés avec lui) ; rend les analyses de L3-05 déjà écrites (nom, type, date, résumé acquéreur, points clés, points d'attention ; 25 documents au plus), lues avec sa session par `shared_document_answers`, sans nouvel appel au modèle ; la réponse cite le document de chaque information et ne certifie rien ; les documents lus s'affichent sous la réponse (« Documents consultés pour cette réponse »), avec le lien vers « Documents partagés ». Depuis le 2026-12-10 (`DECISIONS.md`) : seulement les documents d'un bien qui a `ai_extended` (contrôlé en SQL) ; sinon l'outil dit à l'assistant combien de documents partagés il ne peut pas lire (`shared_document_answers_withheld`) et l'assistant dit en une phrase qu'il ne peut pas répondre à partir des documents de cette annonce, que l'acquéreur peut les consulter lui-même ou poser la question au vendeur, sans parler de formule |
| `create_alert` | buyer | **oui** | Crée une alerte à partir des filtres (L3) |
| `prefill_offer` | buyer | **oui** | Ouvre le formulaire d'offre prérempli (redirection, pas d'envoi) (L2). Mise en œuvre (L2-06) : le prix seulement, écrit dans le brouillon après confirmation (fonction SQL `ai_prefill_offer`, `security invoker`) ; le reste du formulaire est rempli par l'acquéreur ; jamais un conseil de prix |
| `propose_visit_slot` | seller | **oui** | Propose à un acquéreur ayant une conversation sur le bien un ou plusieurs créneaux existants du vendeur, ou en crée un ponctuel : après confirmation, crée l'invitation (`visit_invitations`) et poste le message `visit_invite` dans la conversation (L3, exigé par le cahier des charges) |
| `admin_daily_brief` | admin | non | Annonces à valider, dossiers ouverts, offres du jour, signalements |
| `admin_review_listing` | admin | non | Pré-analyse d'une annonce (complétude, cohérence prix / estimation, qualité photos par nombre et résolution) |
| `admin_case_summary` | admin | non | Synthèse d'un dossier avant un appel |
| `admin_draft_message` | admin | non | Brouillon de message de refus, relance ou suivi |

### Prompts

Fichiers versionnés dans `core/ai/prompts/` : `base.md` (commun), `seller.md`, `buyer.md`, `admin.md`, `listing-description.md`, `document-analysis/<type>.md`, `listing-summary.md`, `reply-suggestion.md`.

Contenu obligatoire de `base.md` :
- Identité : « Tu es l'assistant de Leenkey, une plateforme de vente immobilière entre particuliers accompagnée par des conseillers. »
- Ton : vouvoiement, phrases courtes, direct, rassurant, pas de jargon, pas d'emoji, pas de superlatifs commerciaux.
- Sources : utiliser `search_knowledge` avant de répondre à une question de méthode, de délai ou de démarche ; si aucune fiche ne correspond, le dire et proposer un conseiller.
- Limites : pas d'avis juridique, fiscal ou financier engageant ; pas d'estimation de prix nouvelle (renvoyer vers l'estimation existante) ; pas d'information sur d'autres utilisateurs que celles fournies par les outils.
- Actions : ne jamais annoncer qu'une action est faite avant la confirmation de l'utilisateur et le retour de l'outil.
- Passage à l'humain : en formule payante, proposer `contact_advisor` quand une intervention humaine apporte de la valeur ; en Autonomie, répondre normalement sans faire du payant la réponse par défaut, et proposer `create_case` seulement si l'utilisateur le demande ou si le sujet est conflictuel.

Règles métier impératives, fournies par le client (à reprendre dans `base.md`) :
- Répondre en priorité à partir des informations réellement présentes dans le dossier du bien et de l'utilisateur : formule, étape en cours, tâches faites et à faire, documents présents et manquants, offres et leur statut. La FAQ est la base métier, le dossier est le contexte. Exemple : un vendeur Sérénité qui demande « que dois-je faire maintenant ? » alors qu'une offre vient d'être acceptée et que trois documents manquent reçoit la prochaine étape précise, pas une explication générale des formules.
- Ne jamais inventer une information manquante.
- Distinguer clairement une information déclarée, un document fourni et un élément vérifié par Leenkey.
- Expliquer simplement les termes immobiliers.
- Ne jamais prendre une décision à la place du vendeur ou de l'acquéreur ; ne jamais dire s'il faut accepter une offre.
- Ne jamais présenter l'analyse de valeur, l'analyse d'une offre ou la vérification d'un document comme une garantie.
- Ne jamais se présenter comme notaire, avocat, diagnostiqueur, courtier ou expert immobilier.
- Question juridique, fiscale, financière ou technique nécessitant une analyse individualisée : orienter vers le professionnel compétent.
- Ne jamais bloquer ni décourager une étape indispensable de la vente pour pousser à une formule payante.
- Ne jamais qualifier juridiquement l'activité de Leenkey (« agence », « mandataire »…).
- Ne jamais présenter comme disponibles des services qui ne le sont pas : photos professionnelles, visites par un professionnel, diffusion sur d'autres portails, garantie juridique, relecture d'actes.
- Retrait d'une offre : avant acceptation, le retrait est possible depuis l'espace acquéreur ; après acceptation, ne donner aucune conclusion juridique, informer et orienter vers le vendeur et le notaire ; après signature d'un avant-contrat, expliquer le délai légal applicable uniquement à partir de la date de départ enregistrée dans le dossier, et sinon renvoyer vers le notaire pour connaître cette date.

### Mise en œuvre

- Route `/api/ai/chat` (route handler, streaming SSE). Entrée : `conversationId?`, `context`, `propertyId?`, `quotaPropertyId?` (bien payant choisi pour le compteur, `DECISIONS.md` 2026-12-17), `message`. Vérifie la session, le quota, charge l'historique (20 derniers messages), appelle l'API Anthropic avec les outils du contexte, exécute les outils non confirmables, renvoie au client les appels d'outils confirmables sous forme d'événement `confirm_required`.
- Confirmation : le client appelle une server action `confirmToolCall(conversationId, toolCallId)` qui exécute l'outil et relance la génération avec le résultat.
- Prompt caching : `cache_control` sur le prompt système et les définitions d'outils.
- Quota : plafonds définis dans `core/ai/quotas.ts`, sans colonne de plafond en base. **Par bien sous formule payante** (`DECISIONS.md` 2026-12-17) : chaque bien dont la formule a le droit `ai_extended` a son propre compteur de 100 questions par jour (`ai_property_quotas`), indépendant des autres biens, ni transférable ni reporté. **Compteur du compte** (`profiles.ai_messages_today`) pour tout le reste : acquéreur 20 messages / jour ; vendeur 10 pour l'ensemble de ses biens en Autonomie (30 jusqu'au 2026-12-10) ; admin illimité ; un compte à plusieurs rôles reçoit le plafond le plus élevé. Compteur d'un message (`leenkey/ai/quota-counter.ts`) : le bien de la conversation s'il est payant ; sans bien, le seul bien payant du vendeur, ou celui qu'il choisit dans l'assistant s'il en a plusieurs (`quotaPropertyId`, vérifié par `ai_quota_consume`) ; sinon le compteur du compte. Valeurs provisoires, à ajuster après la recette selon la consommation réelle. L'assistant fait partie d'Autonomie : le quota gratuit doit permettre de vendre réellement. **Pause de l'assistant gratuit** (`DECISIONS.md` 2026-12-13) : quand l'estimation du mois atteint 85 $ (`AI_MONTHLY_BUDGET.freePauseUsd`, `core/ai/budget.ts`), la conversation avec l'assistant (et les suggestions) est mise en pause jusqu'au 1er du mois suivant pour les visiteurs du site et les messages comptés sur le compteur du compte (`pausedByBreaker`) ; messages comptés sur un bien payant (2026-12-17), équipe, analyses et lectures rapides des documents continuent. Message : « L'assistant est momentanément indisponible. Il revient le 1er du mois prochain, ou plus tôt si nous le rétablissons. » (réponse 503 `paused`, le message n'est pas décompté). L'équipe peut la lever pour le mois (« Rétablir pour ce mois », Consommation de `/admin/assistant`). Message à la limite : « Vous avez atteint la limite de messages de l'assistant pour aujourd'hui. Elle se renouvelle à minuit. Besoin d'aide maintenant ? Écrivez à l'équipe Leenkey. » avec bouton `create_case` (« Écrire à l'équipe Leenkey » ; décision du 2026-11-11 : Autonomie ne comprend pas de conseiller, la demande à l'équipe est un service après-vente). Le conseiller est montré avec le message : actif (« Écrire à mon conseiller », vers la conversation) quand la formule du bien en comprend un, grisé avec « Accessible avec la formule Accompagné » (vers les formules) sinon. Mise en œuvre (L1-31) : le bouton ouvre un champ où la personne écrit sa demande elle-même (le modèle ne peut plus la résumer) ; elle devient un dossier de source `manual`, sur le bien de la conversation, lu par l'équipe, qui répond par email (Q79) ; si la formule de ce bien comprend un conseiller, le vendeur est renvoyé vers sa conversation avec lui. Messages restants (`DECISIONS.md` 2026-12-13, Cédric) : sous le champ de l'assistant (panneau et page), en petit, « 7 messages restants aujourd'hui » (le compteur que le prochain message utilisera : plafond du rôle moins `ai_messages_today` du jour, `remainingToday` de `core/ai/quotas.ts`, ou 100 moins le compteur du jour du bien payant, avec le nom du bien quand le compte en a plusieurs, 2026-12-17), un de moins à chaque tour accepté ; à 0, le message de la limite ci-dessus d'emblée ; rien pour l'admin (illimité).
- Journalisation : chaque message et appel d'outil dans `ai_messages`, avec modèle et tokens.
- Assistant acquéreur (L2-06) : le dossier donné au modèle avec chaque message contient le prénom, le projet d'achat (type, villes, budget maximum déclaré), le libellé du statut du dossier de financement, les offres de l'acquéreur avec leurs dates et l'annonce consultée ; jamais l'apport, le montant du prêt ni le justificatif. Un outil qui lit peut montrer son résultat à la personne (événement `shown` du flux) : les biens d'une recherche en cartes. Critère « filtres corrects sur 10 requêtes » : `tests/fixtures/search-requests.ts`, vérifié en code par les tests unitaires et contre le vrai modèle par `npm run ai:eval-search`.
- Suggestions de réponse en messagerie : appel non-streamé `MODELS.fast` avec `reply-suggestion.md`, contexte = 10 derniers messages + connaissance du bien + fiches KB pertinentes. Max 80 mots. « Bonjour » au premier message du jour seulement (`DECISIONS.md` 2026-11-26) : le code calcule, sur le calendrier de Paris, si le vendeur a déjà écrit à cet acquéreur aujourd'hui et le dit au modèle en une ligne (`leenkey/ai/reply-greeting.ts`).
  - Connaissance du bien (`DECISIONS.md` 2026-11-27, `leenkey/ai/property-knowledge.ts`), lue avec la session du vendeur : ses déclarations (fiche publique du bien et annonce, source `A`) et les documents de son dossier de vente (`documents`, sources `D1`, `D2`…) avec leur type, leur titre, leur date de dépôt (jamais pour un DPE ni un DDT) et, pour une analyse L3-05 terminée et lisible, son résumé pour l'acquéreur (`summary_buyer`), ses faits relevés et ses points signalés, filtrés en code : jamais la date ni la validité d'un DPE (DPE et DDT), ni un numéro de DPE, une référence cadastrale ou fiscale, un email, un téléphone, une personne nommée ; d'un titre de propriété, seulement sa présence et son titre. Un document sans analyse lisible est nommé « déposé, non analysé », sans contenu. Bornes, balises comprises : 1 400 caractères par document, 12 000 pour tous, 30 documents nommés, les suivants comptés (`<autres_documents>`) ; les diagnostics d'abord (DDT, diagnostics, audit énergétique), puis l'ordre de la liste des pièces, le plus récent d'abord. Jamais le fichier ni son texte extrait, jamais `identity_documents` ni les justificatifs de financement, jamais un autre bien. Le bloc est une donnée balisée, jamais une consigne.
  - Sortie : `<reponse>`, `<sources>` (une liste de références, sinon aucune) et, si une information manque, est incertaine ou se contredit pour la même période, `<note_vendeur>` (`leenkey/ai/reply-output.ts`) ; sans `<reponse>`, ou si le message contient une balise, une référence entre parenthèses ou une partie de la note, aucune suggestion (« indisponible »). L'écran montre sous le texte « Sources : … » (libellés du serveur, jamais des mots du modèle), un avertissement dès que le contenu d'un document non partagé avec l'acquéreur de la conversation a été donné au modèle (`document_shares`), un autre pour chaque document cité non partagé, et la note pour le vendeur, jamais envoyée. Évaluation contre le vrai modèle hors CI : `npm run ai:eval-replies` (`docs/ai-eval-reply-suggestions.md`).
- Description d'annonce : `MODELS.fast` avec `listing-description.md`, entrée = caractéristiques + atouts + notes libres du vendeur. Règles : factuel, 800 à 1 100 caractères, pas de superlatifs (« exceptionnel », « rare », « coup de cœur »), pas d'information inventée.
- Pré-analyse admin : calculée à la soumission (`listing.submitted`), stockée dans `listings` (colonne `review jsonb` à ajouter) : `{ completeness: 0-100, price_gap_pct, photos_count, issues: string[], verdict: 'ok'|'check' }`. Les règles de complétude et d'écart sont **calculées en code**, le modèle ne rédige que la phrase de synthèse.

### Assistant du site public

Ajout du 2026-11-07 (`DECISIONS.md`), hors cahier des charges : un visiteur sans compte (non connecté) pose ses questions depuis « Une question ? » (accueil, `/tarifs`, `/faq`, `/concept`, `/vendre`) et l'assistant l'aide à choisir sa formule et à souscrire. Prompt `core/ai/prompts/visitor.md`, puis la commande des formules payantes selon `paidPlansOrderable()`, les formules lues dans `plans` et toute la FAQ ; aucun outil, `MODELS.fast`, 1 500 tokens au plus par réponse. Route `/api/ai/visitor` (streaming, sans session, requêtes de ce site seulement) ; fonctions SQL réservées au serveur du site (clé dérivée de `CRON_SECRET`, `ai_visitor_server`) ; limites du jour : 10 questions par visiteur, 30 par adresse (IPv6 par /64), 100 pour le site au lancement (`AI_VISITOR_LIMITS`, contrôlées par `ai_visitor_ask`) ; conversations journalisées sans compte (`ai_conversations.context = 'visitor'`), empreinte de l'adresse effacée le lendemain, conversations supprimées après 30 jours (`ai_visitor_purge`, section 19).

### Base de connaissances

- Source principale : `supabase/seed/knowledge/faq-cedric-v2.md`, rédigée par le client (73 fiches). Une fiche par section `## Question`, métadonnées en commentaire HTML sur la ligne suivante (`audience`, `category`, `step_code`).
- Import : `npm run kb:import` découpe, calcule les embeddings (Edge Function `embed`) et fait un upsert par question.
- La recherche filtre par `audience` (le contexte de l'assistant indique s'il parle à un vendeur ou à un acquéreur) et favorise les fiches dont `step_code` correspond à l'étape en cours du bien.
- Les réponses des fiches sont génériques et mentionnent les trois formules : l'assistant ne cite que la partie qui concerne la formule de l'utilisateur, sauf s'il demande la comparaison.
- Admin `/admin/assistant` : liste des fiches, recherche test, import. Édition en ligne : V3.

## 13. Offre d'achat et qualification acquéreur (lot 2)

Source : modèle d'offre transmis par Cédric le 2026-10-05, conservé tel quel dans `docs/client/modele-offre-cedric-2026-10-05.md`. Les textes entre guillemets sont à reprendre **mot pour mot** (centralisés dans `lib/i18n/fr.ts`, clé `offer.*`).

Principe directeur : **l'offre est un document, la qualification est une analyse Leenkey.** Les deux sont séparées. Le PDF de l'offre ne contient jamais de statut de qualification (ni « justificatif vérifié », ni « financement validé »). Le tableau de bord vendeur, lui, affiche la qualification.

### Qualification

- `declared` dès que projet, budget, apport et besoin de prêt sont renseignés.
- `document_provided` quand un justificatif accepté est déposé (type + date + fichier).
- `document_checked` uniquement par un admin, depuis la fiche utilisateur, après contrôle de la présence du document, de son type, de sa date et de sa cohérence apparente avec les informations déclarées. Tracé dans `audit_log`, date stockée dans `buyer_profiles.financing_checked_at`. Bouton : « Marquer le justificatif comme vérifié ». Jamais « Valider le financement ».
- Affichage côté vendeur : `FinancingBadge` + lignes de détail « Justificatif de financement fourni » puis « Contrôlé par Leenkey le JJ/MM/AAAA ».
- Le texte « financement validé » est interdit partout (test automatique sur `lib/i18n/fr.ts` et sur le gabarit PDF).

### Statuts

`draft` (Brouillon) → `submitted` (Envoyée) → `viewed` (Consultée) → `accepted` (Acceptée) / `declined` (Refusée) / `expired` (Expirée) / `withdrawn` (Retirée). `superseded` (Remplacée) est interne : offre remplacée par une nouvelle version. `counter_offer` est prévu en V3, **ne pas le créer en V2**.

### Formulaire d'offre `/offres/nouvelle?listing=`

Prérequis : compte acquéreur, `financing_status ≥ declared`, annonce `published`, pas d'offre `submitted` ou `viewed` en cours du même acquéreur sur ce bien. Le brouillon est enregistré à chaque étape (`draft`), la référence `LK-AAAA-NNNNN` est créée avec lui.

Formulaire en 7 étapes (`ProgressBar` « Étape N sur 7 · … », par exemple « Étape 3 sur 7 · Mon offre » ; mise en forme `docs/DESIGN.md` 13.3), dans cet ordre :

**1. L'acquéreur.** Nom, prénom, date de naissance, adresse complète, e-mail, téléphone, préremplis depuis le profil et modifiables. Bouton « Ajouter un co-acquéreur » (mêmes champs, jusqu'à 3). Acquisition envisagée : « En nom propre », « À deux / indivision », « SCI », « Autre » (champ texte). Si SCI : dénomination, état (« SCI déjà constituée » / « SCI en cours de constitution »), SIREN (obligatoire si constituée, masqué sinon), adresse du siège social, représentant.

**2. Le bien concerné.** Lecture seule, prérempli depuis l'annonce : adresse, type, surface déclarée, annexes comprises (parking, garage, cave, terrain…), référence de l'annonce Leenkey. L'acquéreur ne ressaisit rien. Ces données sont photographiées dans `property_snapshot` à l'envoi.

**3. Mon offre.** Prix proposé (`UnitInput` €), montant en toutes lettres affiché sous le champ et généré en code. Encart d'interface uniquement (jamais dans le PDF) : « Prix affiché », « Offre », « Écart » (en € et en %, couleur neutre).

**4. Financement.** « Comment financez-vous votre acquisition ? » : « Sans recours à un prêt immobilier » / « Avec recours à un prêt immobilier ». Pas de troisième catégorie : apport + prêt correspond à « avec recours à un prêt ». Si prêt : apport personnel, montant prévisionnel du prêt, durée envisagée, taux maximal envisagé, établissement bancaire ou courtier (facultatif). Situation du financement : « Projet non encore présenté », « Simulation réalisée », « Courtier consulté », « Accord de principe obtenu », « Autre ». Justificatif : reprend celui du profil s'il existe, sinon « Ajouter un document » (même règles que le profil, statut `document_provided`).
- Encart **Budget global estimé du projet** conservé : prix + frais d'acquisition indicatifs (7,5 % ancien, taux du neuf si `is_new_build`, Q3). « Estimation indicative des frais d'acquisition. Le montant exact dépend du bien et du régime applicable : votre notaire vous le précisera. » Comparaison neutre : « Votre apport et votre prêt représentent X € pour un budget global estimé à Y €. » **Jamais de verdict, jamais de blocage.**
- Deux libellés distincts à l'écran : « Déclaré par l'acquéreur » pour les montants, « Justificatif vérifié par Leenkey » pour le statut, uniquement si `document_checked`.

**5. Conditions de l'offre.** La mention de financement (« Offre formulée avec recours à un prêt immobilier. » ou « Offre formulée sans recours à un prêt immobilier. ») est **déduite de l'étape 4**, affichée en lecture seule, pas redemandée. Puis « Autres éléments à porter à la connaissance du vendeur » : « Vente préalable d'un autre bien », « Obtention d'une autorisation particulière », « Autre situation à préciser », et un champ « Précisions » (500 caractères). Aucune clause juridique libre. Encart affiché dès l'arrivée sur l'étape :

> « Attention : les conditions juridiques définitives de la vente seront déterminées avec le ou les notaires lors de la préparation de l'avant-contrat. Une information renseignée ici ne remplace pas la rédaction d'une condition suspensive adaptée par le professionnel chargé de l'acte. »

Si prêt : ajouter « Pour un achat financé par prêt, la condition suspensive de financement devra notamment être correctement reprise dans l'avant-contrat. »

**6. Durée de validité.** « La présente offre est valable jusqu'au : JJ/MM/AAAA à HH:MM ». 5 jours par défaut, réglable de 2 à 10 jours.

**7. Déclarations et envoi.** Encart très visible, en tête de l'étape :

> **Avant d'envoyer votre offre**
> « Une offre d'achat n'est pas une simple manifestation d'intérêt. Elle formalise votre volonté d'acquérir le bien aux conditions indiquées et peut produire des effets juridiques lorsqu'elle est acceptée par le vendeur.
> Leenkey facilite la création, la transmission et la compréhension de l'offre mais ne se substitue pas au notaire ou à un professionnel du droit.
> Aucun versement n'est demandé ou encaissé par Leenkey au titre de cette offre d'achat. »

Visite (choix obligatoire) : « Je confirme avoir visité le bien » ou « Je formule mon offre sans visite préalable ». Puis quatre cases obligatoires :
- « Je confirme l'exactitude des informations que j'ai renseignées. »
- « J'ai vérifié le prix proposé et les modalités de financement indiquées. »
- « J'ai compris que cette offre constitue une démarche susceptible de produire des effets juridiques en cas d'acceptation. »
- « J'ai lu les informations relatives au fonctionnement de l'offre d'achat sur Leenkey. » (lien vers la fiche FAQ correspondante)

Bouton « Relire mon offre » (actif seulement quand tout est coché) → aperçu du document tel que le vendeur le recevra → bouton « Envoyer mon offre au vendeur ». Jamais un simple bouton « Envoyer ».

Envoi (fonction `offer_submit`, transaction unique) → statut `submitted`, `submitted_at`, photographies (`buyer_identity`, `property_snapshot`, `financing_status_at_submit`), gel par trigger, `offer_events`, génération du PDF, synthèse, notification vendeur, message système dans la conversation.

### PDF de l'offre

`@react-pdf/renderer`, charte Leenkey, titre « OFFRE D'ACHAT LEENKEY ». Contient : référence, version, date et heure d'émission ; sections 1 à 7 ci-dessus (acquéreur et co-acquéreurs, acquisition envisagée, bien, prix en chiffres et en lettres, financement **déclaré**, situation du financement, conditions et précisions, validité, déclarations cochées avec horodatage) ; l'encadré « Avant d'envoyer votre offre ». Ne contient pas : l'écart au prix affiché, le statut de qualification, la synthèse, le message au vendeur. Depuis L2-03 (`DECISIONS.md` 2026-11-13) : dessiné à la demande depuis l'offre figée par `/offres/[id]/pdf`, pour son acquéreur ou l'équipe (le vendeur après acceptation, L2-04), sans cache ; aucun fichier n'est stocké (archivage : Q84). Avant : « Stocké dans le bucket privé `offers`, URL signée de courte durée. »

### Synthèse pour le vendeur

Depuis L2-04a (`DECISIONS.md` 2026-11-13) : calculée à chaque lecture depuis l'offre figée (`leenkey/offers/synthesis.ts`), `offers.synthesis` reste vide (avant : « Stockée dans `offers.synthesis` »). **Tout est calculé en code à partir de gabarits**, y compris le paragraphe « Analyse Leenkey » : pas d'appel au modèle pour la synthèse vendeur en V2 (plus fiable, sans risque d'invention, sans coût). En V2, le vendeur peut poser des questions sur l'offre à l'assistant (outil `summarize_offer`, `MODELS.fast`), qui répond à partir des seules données de l'offre, sans recommander d'accepter ou de refuser, en reprenant le libellé exact du statut de financement. Le bouton dédié « Expliquer cette offre » est reporté en V3 (`BACKLOG-V3.md`).

```json
{
  "asking_price_label": "350 000 €",
  "offer_price_label": "338 000 €",
  "price_gap_label": "−12 000 € / −3,4 %",
  "financing_declared": ["Apport : 90 000 €", "Prêt envisagé : 275 000 €"],
  "financing_status": "document_checked",
  "financing_lines": ["Document fourni", "Contrôlé par Leenkey le 30/09/2026"],
  "conditions": ["Vente préalable d'un autre bien"],
  "validity_until": "2026-10-09T18:00:00+02:00",
  "analysis": [
    "L'offre est inférieure de 3,4 % au prix demandé.",
    "L'acquéreur déclare financer l'acquisition avec 90 000 € d'apport et un prêt. Un justificatif de financement a été fourni et contrôlé par Leenkey.",
    "L'offre mentionne également une vente préalable d'un autre bien.",
    "Avant de prendre votre décision, vérifiez notamment le prix proposé, les modalités de financement et les conditions indiquées."
  ]
}
```

Gabarits de l'analyse (une phrase par ligne, ignorée si sans objet) : écart (« supérieure de », « égale au », « inférieure de X % au prix demandé ») ; financement selon `financing_mode` et `financing_status_at_submit` ; conditions cochées ; dernière phrase toujours présente. Jamais de recommandation d'accepter ou de refuser. La synthèse est identique pour les trois formules ; en Autonomie, l'`UpgradePrompt` `offer_received` s'affiche à côté, jamais avant.

### Côté vendeur

Pas de PDF envoyé directement : le tableau de bord affiche une carte « Nouvelle offre reçue » (`docs/DESIGN.md` 13.3) : en-tête avec le titre et la durée de validité en compte à rebours (« 4 jours et 7 heures restantes », en pastille), puis, dans cet ordre : Prix demandé, Offre reçue, Écart, Financement déclaré, Justificatif financement, Analyse Leenkey. Puis « Voir l'offre complète » (page `/offres/[id]` : le document à l'écran, données personnelles masquées avant acceptation ; le PDF n'est téléchargeable par le vendeur qu'après acceptation, voir « Confidentialité des données de l'offre ») et trois actions :
- **« Accepter l'offre »** → écran intermédiaire (voir ci-dessous).
- **« Refuser l'offre »** (message facultatif).
- **« Discuter avec l'acquéreur »** → ouvre la conversation du bien dans la messagerie. Pas de contre-offre structurée en V2.

Première ouverture par le vendeur → `viewed`, `viewed_at` (« Consultée »), notification à l'acquéreur. Offre expirée : plus aucun bouton « Accepter », mention « Offre expirée le … ».

Onglet « Offres » de la fiche du bien : **historique complet** (retirées, expirées, remplacées comprises) avec le journal `offer_events`.

### Acceptation par le vendeur

Jamais d'acceptation en un clic. « Accepter l'offre » ouvre l'écran `/offres/[id]/accepter` :

> **Vous êtes sur le point d'accepter cette offre**
> Récapitulatif en `KeyFactsTable` (`docs/DESIGN.md` 13.3), une ligne par élément : Prix proposé (338 000 €), Acquéreur (Jean Dupont), Financement (prêt + apport), Validité (jusqu'au JJ/MM à HH:MM).
> « L'acceptation d'une offre d'achat peut produire des conséquences juridiques. Prenez connaissance de l'intégralité de l'offre avant de confirmer.
> En cas de doute, contactez votre notaire ou un conseiller Leenkey avant de poursuivre. »

Case obligatoire « J'ai lu l'intégralité de l'offre et souhaite confirmer mon acceptation. », puis bouton « Confirmer mon acceptation ». Le lien « conseiller Leenkey » ouvre la conversation conseiller si la formule le permet, sinon la page des formules. Enregistrement dans `seller_acceptance` et `offer_events`. Contrôle serveur : refus si l'offre est expirée, retirée ou remplacée au moment du clic.

Après acceptation : tâche cochée, `UpgradePrompt` `offer_accepted`, notification au conseiller si formule payante (aussi dès la réception de l'offre depuis le 2026-11-21, `offer.received_team`). Le récapitulatif d'acceptation montre les conditions de l'offre (condition suspensive de financement, cases cochées, précisions). Les autres offres en cours restent visibles ; le vendeur est invité à y répondre.

Avant-contrat : le vendeur (ou Leenkey en Sérénité, depuis le back office) enregistre la date de signature de l'avant-contrat et, s'il la connaît, la date de départ du délai légal de rétractation (`withdrawal_period_start`). Saisie côté vendeur et côté admin (Q7). Leenkey n'affiche une date de fin de délai que si `withdrawal_period_start` est renseignée, avec la mention « Date indicative calculée à partir de la date que vous avez renseignée. Votre notaire fait foi. »

### Ce que Leenkey conserve

Pour chaque offre, sans modification rétroactive possible : identifiant, référence, version, date et heure de création, identité de l'acquéreur et des co-acquéreurs, données du bien au moment de l'offre, prix, financement déclaré, conditions, documents associés, date et heure d'envoi, durée de validité, statut, date et heure de consultation par le vendeur, acceptation ou refus, historique des événements. Une correction = une nouvelle offre.

### Côté acquéreur : suivi et retrait de l'offre

Trois états, textes à reprendre exactement :

**Offre envoyée** (`submitted` ou `viewed`)
- Bouton **« Retirer mon offre »**.
- Confirmation : « Vous êtes sur le point de retirer votre offre. Le vendeur en sera immédiatement informé et votre retrait sera enregistré dans Leenkey. »
- Après confirmation : statut **« Offre retirée »** avec date et heure, notification au vendeur, message système, `offer_events`.
- Pour modifier un élément : « Faire une nouvelle offre » duplique le contenu dans un nouveau brouillon (`version` + 1) ; à l'envoi, l'ancienne passe en `superseded` avec `superseded_by`.

**Offre acceptée** (`accepted`)
- Le bouton « Retirer mon offre » disparaît.
- À la place, un encart : « Vous souhaitez renoncer à votre projet ? Votre offre a déjà été acceptée par le vendeur. Les conséquences dépendent de votre situation et de l'avancement de la transaction. Contactez le vendeur et votre notaire avant toute démarche. »
- Aucun bouton de rétractation, aucune conclusion juridique.

**Avant-contrat signé** (`precontract_signed_at` renseignée)
- Si `withdrawal_period_start` est renseignée : rappel du délai légal de rétractation calculé à partir de cette date (10 jours calendaires ; s'il expire un samedi, un dimanche ou un jour férié, prorogé au premier jour ouvrable suivant), avec la mention « Date indicative. Votre notaire fait foi. »
- Sinon : « Le point de départ de votre délai de rétractation dépend de la date de notification ou de remise de l'avant-contrat. Votre notaire peut vous l'indiquer. » Ne jamais calculer « 10 jours après la signature ».
- Ne jamais écrire que l'acquéreur doit signer un avant-contrat pour pouvoir se rétracter.

Expiration automatique à `validity_until` (cron) → `expired`, `expired_at`, notifications, statut clairement affiché « Offre expirée ».

Mise en œuvre (L2-04b, `DECISIONS.md` 2026-11-13) : retrait et nouvelle offre sur la page de l'offre (`leenkey/offers/buyer-actions.ts`) ; « Faire une nouvelle offre » reprend le contenu sauf la durée de validité, la visite et les déclarations ; le champ saisi par le vendeur pour `withdrawal_period_start` est la « date de notification ou de remise de l'avant-contrat à l'acquéreur », et la fin indicative du délai est cette date + 10 jours, reportée au premier jour ouvrable (`leenkey/offers/withdrawal.ts`, Q86) ; `offer.expired` va à l'acquéreur et au vendeur, `offer.withdrawn` au vendeur ; section « Vos offres » sur l'accueil acquéreur.

### Confidentialité des données de l'offre

Avant acceptation, le vendeur voit le nom, le prénom et la ville de l'acquéreur, le financement déclaré et la qualification. Date de naissance, adresse complète, téléphone et e-mail ne lui sont visibles qu'après acceptation (vue `offer_for_seller` qui masque ces champs selon le statut ; avant acceptation, le vendeur consulte l'offre complète à l'écran avec ces champs masqués, le PDF n'est téléchargeable par lui qu'après acceptation). Validé par Cédric le 2026-10-05.

## 14. Visites (lot 3)

### Principe

Personne ne réserve une visite sans y avoir été invité par le vendeur. Le vendeur ouvre des créneaux ; il invite un acquéreur précis ; l'acquéreur réserve un créneau.

### Vendeur : onglet « Visites »

- Créneaux : ajout ponctuel uniquement (date, heure de début, durée 30 / 45 / 60 min). Pas de séries en V2 (V3). Capacité 1 par défaut.
- Invitations : depuis une conversation (bouton calendrier) ou depuis la liste des contacts. Crée `visit_invitations` avec un jeton (validité 7 jours) et un message système dans la conversation avec le lien.
- Liste des visites à venir et passées, avec `FinancingBadge`.
- Avant la première visite (Cédric, `DECISIONS.md` 2026-11-27) : tant qu'un diagnostic que les règles bloquent à la première visite manque (par défaut, les diagnostics du DDT qui concernent le bien ; un terrain : son ERP), l'onglet les nomme avec « Déposer mes diagnostics » (onglet « Documents ») et ne propose ni créneau ni invitation ; `visit_slot_add`, `visit_invite`, `visit_open_slots` et `visit_book` refusent (LKD02) ; l'acquéreur invité lit « La réservation n'est pas encore ouverte ». Les créneaux déjà ouverts restent, une visite réservée n'est jamais annulée. Une fois une visite réservée ou faite (non annulée), plus rien n'est redemandé.
- Après la visite (J+1) : demande de retour au vendeur et à l'acquéreur (formulaire court : intérêt 1 à 5, commentaire).

### Acquéreur : `/visites/reserver/[token]`

- Vérifie jeton, expiration, compte.
- Affiche les créneaux libres en grille de `ChipToggle` groupés par date (date en titre de groupe), en mobile comme en desktop (`docs/DESIGN.md` 13.1).
- Réservation → `visits` (`confirmed`), message système, notifications, fichier `.ics` joint à l'email.
- Annulation possible jusqu'à 2 h avant.

> **Mise en œuvre (L3-02, `DECISIONS.md` 2026-11-18).** Onglet « Visites » de la fiche du bien (`/vendeur/biens/[id]/visites`) ; invitation depuis le bouton calendrier de la conversation, la liste des contacts ou l'assistant ; message `visit_invite` avec « Réserver un créneau » (acquéreur) ou « Gérer les créneaux » (vendeur) ; page de la visite `/visites/[id]` et son fichier `/visites/[id]/ics` ; un créneau se réserve au plus tard 2 h avant son début ; `visit.cancelled` prévient l'autre partie. Les retours de visite (J+1) : L3-03.

> **Mise en œuvre (L3-03, `DECISIONS.md` 2026-11-21).** Le lendemain d'une visite qui a eu lieu (non annulée, créneau terminé), l'acquéreur et le vendeur sont sollicités une fois (`visit.feedback_requested`, cloche et email, tâche `visit-feedback` de `pg_cron`). Sur `/visites/[id]`, pendant 7 jours après la visite : l'acquéreur donne son intérêt de 1 à 5 et un commentaire ; le vendeur les lit tels quels (page de la visite, visites passées de l'onglet « Visites ») et écrit une note que l'acquéreur ne lit jamais (`visit_seller_note`, droits par colonne). Ni moyenne ni classement. Étapes de vente : le premier créneau ouvert émet `visit_slot.created`, une visite qui a eu lieu émet `visit.done` (avec la demande du lendemain).

### Pièce d'identité avant la visite

Ajouté le 2026-11-23 (`DECISIONS.md`, règles provisoires, Q101).

- **Dépôt** : l'acquéreur dépose une pièce d'identité (carte d'identité, passeport ou titre de séjour ; PDF ou image, limites du justificatif de financement) depuis « Mon projet d'achat » (`/acquereur/profil#identite`) ou depuis `/visites/reserver/[token]` quand elle manque. Statuts : « Pièce d'identité non déposée », « Pièce d'identité déposée », « Identité vérifiée par Leenkey » ; jamais « validé ».
- **Réservation** : `visit_book` demande une pièce **déposée** (déposée ou vérifiée), jamais vérifiée : le délai de l'équipe ne bloque pas une visite. Sans pièce, la page de réservation affiche le dépôt à la place des créneaux. Une visite déjà réservée n'est jamais annulée. Aucun lien avec une formule.
- **Contrôle** : dans le back office (section 17), « Marquer comme vérifiée » ou « Refuser » avec un motif lu par l'acquéreur ; il est prévenu par la cloche et par email. Le fichier est supprimé dès la décision, dès le retrait ou le remplacement par l'acquéreur, et à la fermeture du compte ; restent le statut, le type et les dates. Rien n'est lu de la pièce. Aucun fichier ne reste derrière : dossier vidé avant chaque dépôt, entrée « À traiter » du back office, tâche planifiée (section 19).
- **Vendeur** : dans l'onglet « Visites », un libellé pour les acquéreurs dont l'invitation est encore valable ou dont une visite n'est pas annulée (« Identité vérifiée par Leenkey », « Pièce d'identité déposée, en cours de vérification », « Pièce d'identité non déposée »), jamais le fichier ni le type.
- **IA** : la pièce n'est jamais transmise à l'assistant ni à l'analyse des documents (sections 12 et 21).

### Fiche technique du bien

Ajouté le 2026-11-24 (`DECISIONS.md`, demande de Cédric, règles provisoires, Q103).

- **Document** : un PDF « Fiche technique du bien » à `/visites/[id]/fiche-technique`, dessiné à la demande comme le PDF d'une offre (section 13) ; rien n'est stocké.
- **Lecteurs** : l'acquéreur d'une visite réservée et non annulée, le vendeur du bien, l'équipe. Tout autre compte : 404. Non connecté : renvoi vers la connexion. Le droit est celui de la ligne de `visits` (RLS).
- **Contenu** : ce que la page publique de l'annonce montre, et rien d'autre : titre, référence, prix, commune, caractéristiques renseignées (surfaces, pièces, étage, année, chauffage, classes DPE et GES, leurs chiffres si `dpe_rules.figures_public`, charges, taxe foncière, lots), mentions réglementaires de l'annonce, date et heure de la visite. Jamais le numéro ni la date du DPE. L'adresse exacte seulement pour qui la lit sur la page de la visite (voir « Adresse »).
- **Disponibilité** : tant que l'annonce est en ligne ; sinon 404 et lien masqué.
- **Liens** : « Fiche technique du bien (PDF) » sur la page de la visite de l'acquéreur et dans son email « Visite confirmée » (lien vers le site, jamais une pièce jointe).

### Adresse

L'adresse exacte n'est communiquée qu'à l'acquéreur qui a une visite confirmée : dans l'email de confirmation, sur la page de la visite, dans son fichier d'agenda et sur la fiche technique du bien (lue une fois connecté, tant que la visite est confirmée). Jamais ailleurs.

---

## 15. Documents et analyse IA (lot 3)

### Dossier de vente

Onglet « Documents » de la fiche du bien :
- Checklist par catégorie, selon le type de bien : Diagnostics (DPE, amiante, plomb, électricité, gaz, termites, ERP, Carrez), Propriété (titre, taxe foncière), Copropriété (PV des 3 dernières AG, règlement, appels de charges), Travaux (factures). Chaque ligne : déposé / manquant, date, bouton déposer.
- Dépôt : PDF, JPEG, PNG, 20 Mo max, type choisi à l'envoi (préselectionné par le nom de fichier si possible).
- Indicateur « Dossier notaire : 12 / 15 pièces ». Déclencheur `documents.notary_ready` quand toutes les pièces obligatoires sont présentes. Liste des pièces obligatoires par type de bien dans `lib/config/documents.ts` (décision du 2026-10-08) :
  - **Appartement en copropriété (15)** : DPE, amiante (permis avant 1997), plomb (avant 1949), électricité et gaz (installations de plus de 15 ans), ERP, termites (zone concernée), mesurage Carrez, titre de propriété, taxe foncière, 3 derniers PV d'AG, règlement de copropriété et état descriptif de division, appels de charges (2 dernières années), carnet d'entretien de l'immeuble, fiche synthétique de la copropriété, pré-état daté.
  - **Maison (11)** : DPE, amiante, plomb, électricité, gaz, ERP, termites, assainissement (non collectif ou contrôle de raccordement), titre de propriété, taxe foncière, factures des travaux de moins de 10 ans.
  - **Terrain (4)** : ERP, titre de propriété, taxe foncière, certificat d'urbanisme ou bornage si disponible.
  - Les diagnostics conditionnels (amiante, plomb, gaz, termites) sont marqués « non concerné » par le vendeur quand ils ne s'appliquent pas ; ils comptent alors comme présents. Le badge « Dossier complet » n'est affiché qu'à partir du lot 3.
  - **Diagnostics personnalisés** (amendement de L3-04 proposé par Cédric le 2026-11-09, Q77 ; ajout de périmètre au lot 3, **à arbitrer par Younes** avant L3-04) : la liste des diagnostics se calcule à partir de six réponses du vendeur (type de bien, année de construction ou du permis, installation électrique et son âge, gaz et son âge, assainissement collectif ou non, adresse et classe énergie). Chaque diagnostic a l'un de trois statuts : « Document fourni », « À fournir », « Non concerné » (coché par le vendeur). Règles : DPE (sauf terrain) ; audit énergétique pour une maison ou un immeuble en monopropriété classé F ou G, et E depuis 2025 ; amiante (permis de construire avant le 1er juillet 1997) ; plomb (construction avant 1949) ; électricité et gaz (installation de plus de 15 ans) ; termites et mérule (zones arrêtées par la préfecture) ; ERP (tous) ; assainissement non collectif ; bruit (zone d'un plan d'exposition au bruit d'aérodrome). Autres pièces proposées selon le type : mesurage Carrez (lot de copropriété), surface Boutin (bien loué), étude de sol G1 (terrain constructible en zone d'aléa argile), DTA, DPE collectif, DTG, PPPT, carnet d'information du logement, rapport structurel. Libellé : « potentiellement obligatoire selon vos réponses, à confirmer par votre diagnostiqueur certifié » ; Leenkey n'affirme jamais qu'un diagnostic est ou n'est pas obligatoire. Contrôle Géorisques à partir de l'adresse : `BACKLOG-V3.md` (2026-11-09). Précisions de Cédric du 2026-11-10 : « Non concerné » se donne avec une justification ; ces diagnostics s'ajoutent progressivement, sans jamais bloquer la publication (seul le DPE, ou son exemption vérifiée, la conditionne). Le DPE se dépose en PDF, ainsi que l'attestation de nouvelle étiquette énergétique d'un DPE actualisé (2024, 2026) : le back office les montre à côté du contrôle ADEME de L1-66.
- Partage : par document ou par lot (« Partager les diagnostics »), à un acquéreur ayant une relation avec le bien. Demandes d'accès des acquéreurs listées en tête avec Accorder / Refuser.
  - Depuis le 2026-12-09 (Cédric, `DECISIONS.md`) : partage sélectif explicite, le vendeur coche les documents (par catégorie, « Tout le dossier » et « Les diagnostics » comme sélections rapides) et confirme, aussi pour accorder une demande d'accès ; il voit pour chaque acquéreur la liste de ce qui est partagé et retire un partage document par document.

- Envoi au notaire (`DECISIONS.md` 2026-12-10, toutes les formules) : bloc « Envoyer le dossier à votre notaire » ; le vendeur coche les pièces (même boîte de dialogue que le partage sélectif), voit le destinataire (nom, étude, email du notaire enregistré, obligatoire) et les pièces, puis envoie : le notaire reçoit un email (« Dossier de vente — {adresse} », réponse vers contact@leenkey.fr) avec un lien sécurisé de 30 jours vers `/notaire/[jeton]` (sans compte : pièces une par une, ZIP jusqu'à 100 Mo, « Une pièce manque ? Écrivez-nous à contact@leenkey.fr. » ; non indexée, sans mesure d'audience, limitée par adresse). Le vendeur voit « Ouvert par l'étude le … », « Couper l'accès », « Renvoyer » (nouveau lien, l'ancien coupé). Avec le droit `notary_coordination` (Sérénité) : « Faire vérifier par l'équipe », l'équipe marque « Dossier vérifié » ou « Pièce manquante » (note) depuis la page de l'annonce du back office ou « À traiter », puis le vendeur envoie ; une sélection modifiée repart en vérification. L'équipe est notifiée de chaque envoi, sans copie de l'email.
- Dossier notaire, version 2 (`DECISIONS.md` 2026-12-13) : **pièces nommées** par leur numéro dans l'ordre du dossier, le libellé du type et la date lue par l'analyse quand elle est connue (« 01-Titre-de-propriete.pdf », « 05-DPE-2025-03-14.pdf », ASCII), les mêmes sur la page, les téléchargements, le ZIP et les emails, jamais le nom de stockage ni le titre saisi par le vendeur ; **offre acceptée** du bien en pièce 1 « Offre d'achat acceptée » avec sa date d'acceptation (PDF dessiné à la demande depuis l'offre figée, comme `/offres/[id]/pdf`, route `/notaire/[jeton]/offre` et en tête du ZIP ; il dit l'envoi par l'acquéreur et l'acceptation par le vendeur sur Leenkey, sans parler de signature électronique qualifiée) ; **récapitulatif de la vente** sur la page et dans les emails au notaire (bien, prix accepté, financement déclaré, conditions suspensives, parties avec nom, prénom, téléphone et email — vendeur, acquéreurs, co-acquéreurs, SCI —, notaire du vendeur ; sans offre acceptée : le bien, le vendeur et « Aucune offre acceptée à ce jour. ») ; **« Ajouter des pièces »** sur un envoi en cours : documents pas encore envoyés, remplacement facultatif d'une pièce par un document du même type (l'ancienne quitte le lien, la nouvelle prend son numéro), même lien prolongé de 30 jours, email « Votre dossier a été complété » (il renvoie au lien du premier email), sans nouvelle vérification en Sérénité, l'équipe notifiée (`notary.completed`).

> **Mise en œuvre (L3-04, `DECISIONS.md` 2026-11-18).** Onglet `/vendeur/biens/[id]/documents` ; appartement 16 pièces (électricité et gaz comptés séparément) ; « Non concerné » avec motif (`document_exemptions`) ; dépôt par adresse d'envoi signée, contrôle du contenu par le serveur ; partage par acquéreur (tout le dossier, les diagnostics, plus rien) ; demandes d'accès avec délai de 7 jours après un refus ; page `/acquereur/documents` ; fichier ouvert par `/documents/vente/[id]` (URL signée 10 minutes). Diagnostics personnalisés (Q77) : non faits, en attente d'arbitrage.

> **Catégories et étapes (demande de Cédric du 2026-11-22, `DECISIONS.md` 2026-11-23).** La liste est rangée en trois catégories, qui remplacent celles du premier point : « Documents du bien » (titre de propriété, diagnostics du DDT un par ligne, mesurage loi Carrez en copropriété, certificat d'urbanisme ou bornage pour un terrain, taxe foncière, factures et justificatifs de travaux), « Documents de copropriété » (règlement de copropriété et état descriptif de division, PV des assemblées générales des 3 dernières années, fiche synthétique de copropriété, carnet d'entretien, plan pluriannuel de travaux, informations financières et charges de copropriété, pré-état daté) et « Documents pour le notaire » (état daté fourni par le syndic ; documents complémentaires, facultatifs). Chaque pièce porte son étape : « Dès la mise en vente » (titre, diagnostics, Carrez, certificat d'urbanisme), « Avant le compromis » (taxe foncière, factures de travaux, copropriété), « Avant la signature » (état daté, compléments) ; répartition à confirmer (Q99). L'onglet montre l'avancement de chaque catégorie et de chaque étape (« 3 sur 9 pièces »), nomme d'abord les pièces à déposer de l'étape en cours (trois au plus, puis « et N autres »), et filtre la liste par étape (`?etape=`). Pièces demandées : appartement 19, maison 11 (20 en copropriété : nombre de lots renseigné sur la fiche du bien), terrain 4. « Dossier notaire : x / y pièces » et `documents.notary_ready` comptent les pièces des deux premières étapes (appartement : 18) ; l'état daté ne les retient pas. Les pièces d'identité et la situation des vendeurs ne se déposent pas : un encart « À préparer pour votre notaire ». Catégories, étapes et listes : `lib/config/documents.ts` ; logique : `leenkey/sale-file/checklist.ts`.
>
> **Copropriété et audit énergétique (`DECISIONS.md` 2026-11-26).** Les pièces de copropriété (mesurage Carrez, règlement, PV d'AG, fiche synthétique, carnet d'entretien, plan pluriannuel de travaux, charges, pré-état daté, état daté) sont demandées pour un appartement, et pour une maison ou un autre bien dont le vendeur répond « Oui » à « Ce bien est-il en copropriété ? » à l'étape 2 (`properties.is_coownership`) ; jamais sinon. À l'étape 2, « Non » (par défaut) retire les charges, les lots et la surface Carrez, qui ne sont pas conservés ; la taxe foncière reste. L'audit énergétique (`audit_energetique`) est une ligne des « Documents du bien », dès la mise en vente : demandée pour une maison ou un autre bien hors copropriété dont le DPE de logement est classé E, F ou G (règle proposée, à valider par Cédric), « Facultatif » sinon, absente pour un terrain ; « Non concerné » possible avec un motif ; elle ne bloque jamais la publication (section 11 bis).
>
> **Bien vendu loué : documents locatifs (`DECISIONS.md` 2026-12-05, avenant n° 2).** Pour un bien dont le vendeur répond « Loué » à « À la vente, le bien sera : » (étape 2, `properties.occupancy`), la liste ajoute une catégorie « Location », entre la copropriété et le notaire : « Bail et avenants » (`bail`, dès la mise en vente), « Dernières quittances de loyer » (`quittances_loyer`) et « État des lieux d'entrée » (`etat_des_lieux`), avant le compromis. Elles sont demandées par le code (`RENTAL_DOCUMENTS` de `lib/config/documents.ts`, `rented` de la propriété de la liste), pas par une règle des diagnostics : elles ne bloquent aucune transition, ne sont jamais « Non concerné » (le vendeur change sa réponse) et comptent dans « Dossier notaire : x / y ». « Libre » ou sans réponse : elles ne sont pas demandées (un bail déposé quand même reste une ligne, non comptée). L'analyse lit le bail avec ses propres règles (`bail.md` : nature, date d'effet, durée, loyer, charges, dépôt, révision, clauses ; jamais le nom du locataire ; aucun fait public), les quittances et l'état des lieux avec les règles génériques.
>
> **DDT déposé en une fois, niveau A (demande de Cédric et go de Younes du 2026-11-23, `DECISIONS.md` 2026-11-23).** Dans « Documents du bien », les diagnostics forment un groupe « Diagnostics » dont la première action est « Déposer mon DDT (un seul fichier) » : le vendeur dépose une fois le fichier unique remis par son diagnostiqueur (type `ddt`, nommé « Dossier de diagnostics (DDT) ») et coche les diagnostics qu'il contient, parmi les lignes de diagnostic demandées pour ce bien (cochées au départ, sauf les lignes « Non concerné » ou un DPE dont le bien est dispensé ; une au moins). Chaque ligne cochée compte comme fournie (« Fourni dans votre DDT », avec le lien vers le fichier) dans tous les comptes : catégorie, étape, « Dossier notaire : x / y », tâche « Dossier notaire complet », proposition `file_incomplete`. Le DDT n'est jamais une ligne et ne change aucun total. Le vendeur peut toujours déposer un diagnostic seul sur sa ligne, modifier les diagnostics couverts (« Modifier les diagnostics couverts ») ou retirer le DDT : ses lignes reviennent à leur état d'avant (« À déposer » ou « Non concerné »). Un seul DDT par bien à la fois (index `documents_one_ddt`, refus clair de l'écran) : pour le remplacer, le vendeur le retire et dépose le nouveau. Un DDT entier déposé sur la ligne d'un seul diagnostic et reconnu comme tel par l'analyse est signalé « à vérifier », avec le renvoi vers « Déposer mon DDT ». Le groupe apparaît dès que le bien a au moins deux lignes de diagnostic. Données : `documents.covers document_type[]`, réservé au type `ddt` (contrainte `documents_covers`), écrit par `document_add` (au dépôt, mêmes contrôles qu'un dépôt) et `document_coverage_set` (vendeur du bien), jamais par un client ; l'export du compte (`account_export`) donne `covers` ; un document ne devient pas un DDT, ni l'inverse, par changement de type. Partage : le DDT est un seul document, partagé et demandé comme les autres (« Partager les diagnostics » le comprend) ; l'acquéreur le lit sous le nom « Dossier de diagnostics (DDT) » avec « Diagnostics indiqués par le vendeur : … » (c'est sa déclaration, non vérifiée ; `shared_documents().covers`, et la colonne `covers` lisible seulement pour un document partagé avec lui). Analyse : le DDT est lu comme un seul document avec les règles génériques (limites inchangées : 100 pages, taille, plafonds de la file ; un DDT plus long compte comme fourni mais n'a pas d'aide à la lecture) ; aucune lecture par diagnostic (niveau B, `BACKLOG-V3.md`). « À actualiser » ne s'applique pas à une ligne couverte par le seul DDT (la date lue est celle du dossier, pas de chaque diagnostic). Aucun fait public n'est tiré d'un DDT : rien ne s'affiche sur l'annonce à partir de lui (`document_public_facts_set` le refuse, `public_document_facts` l'écarte). Ouvert aux trois formules. Le coche des diagnostics est déclaratif : Leenkey ne vérifie pas ce que contient le fichier (Q102).

>
> **Règles des diagnostics (Cédric, `DECISIONS.md` 2026-11-27, phase 1).** Ce que la liste demande pour chaque bien (obligatoire, facultatif, non applicable), la validité (« À actualiser ») et l'étape qu'un document manquant bloque ne sont plus écrits dans le code : ils viennent de `diagnostic_requirements` (tables `diagnostics` et `diagnostic_rules`, section 4), modifiables par l'équipe dans `/admin/diagnostics` (section 17). L'onglet « Documents », l'aperçu, l'onglet « Visites » et la proposition de formule les lisent (`leenkey/sale-file/requirements.ts`). Les règles d'origine donnent exactement la liste ci-dessus. La lecture à une date passée est approchée : les règles et les dépôts sont ceux de cette date, mais les caractéristiques du bien et ce que couvre un DDT sont lus tels qu'aujourd'hui. Seuls les types de `diagnostics.exemptible` peuvent être « Non concerné » (déclencheur sur `document_exemptions`).

### Analyse IA

Déclenchée après dépôt (tâche en arrière-plan via route interne appelée sans attendre, ou `after()` de Next.js) :
1. Extraction du texte : `unpdf` pour les PDF avec couche texte. Si le texte extrait fait moins de 200 caractères (scan), envoyer le PDF directement à l'API Anthropic en bloc `document` (lecture native des PDF), 100 pages max ; au-delà, analyser les 100 premières et le signaler.
2. Analyse avec `MODELS.smart` et le prompt du type (`document-analysis/pv_ag.md`, etc.), sortie JSON validée par Zod :

```json
{
  "type_detected": "pv_ag",
  "date": "2026-03-14",
  "key_facts": [{"label": "Travaux votés", "value": "Ravalement de façade, 42 000 € pour l'immeuble, appel en 2027"}],
  "points_of_attention": [{"level": "info|attention", "text": "…"}],
  "summary_seller": "…",
  "summary_buyer": "…",
  "public_facts": {"travaux_votes": "Ravalement 2027", "procedures": "Aucune"}
}
```

3. Stockage dans `documents.analysis`. Les `public_facts` alimentent le bloc « Ce que vous savez avant de visiter » de l'annonce **uniquement après validation par le vendeur** (bouton « Afficher sur l'annonce »).

Consignes par type :

| Type | À extraire |
|---|---|
| DPE | Classes énergie et GES, consommation, date, validité, recommandations principales |
| Amiante, plomb, termites, électricité, gaz | Présence ou absence, anomalies, date, validité |
| ERP | Risques recensés |
| Carrez | Surface, comparaison avec la surface déclarée (écart signalé si > 5 %) |
| PV d'AG | Date, travaux votés (nature, montant, échéance), procédures, impayés de la copropriété, questions à venir |
| Règlement de copropriété | Destination de l'immeuble, restrictions d'usage (location courte durée, activité professionnelle, animaux), parties communes à usage privatif |
| Appel de charges | Montant, périodicité, fonds travaux |
| Taxe foncière | Montant, année |
| Titre de propriété | Date d'acquisition, servitudes mentionnées |

Mention permanente sous chaque résumé : « Aide à la lecture générée automatiquement. Elle ne remplace ni le diagnostiqueur ni le notaire. »

> **Mise en œuvre (L3-05, `DECISIONS.md` 2026-11-21).** L'analyse est écrite par une tâche planifiée (`/api/cron/analyze-documents`, toutes les 5 minutes, rôle de service), jamais par un client, et non par `after()` : un vendeur ne peut pas écrire une « analyse » lue par les acquéreurs. Le fichier est envoyé tel quel au modèle (PDF en bloc `document`, JPEG ou PNG en bloc `image`) : pas d'`unpdf`, `extracted_text` reste vide ; nos limites avant envoi : 100 pages, 20 Mo pour un PDF, 3,75 Mo pour une image. Au JSON ci-dessus s'ajoutent `quality` (`ok`, `illegible`, `incomplete`, `wrong_type`) et `quality_note` ; `type_detected` est une valeur de `document_type`. **`public_facts` n'est jamais un texte du modèle** : une liste fermée de clés par type de document, chacune une valeur d'une liste fermée ou un nombre avec son unité (`lib/validations/document-analysis.ts`), revérifiée à chaque affichage ; le DPE n'en donne aucun (l'annonce affiche les classes déclarées). Trois tentatives, puis « Relancer l'analyse » (3 par jour et par document) ; 25 documents analysés au plus par bien ; sur 24 heures glissantes, 40 envois par bien, 60 par propriétaire, 500 pour le site. Lecture par fonctions : `document_analyses` (vendeur), `shared_document_summaries` (acquéreur, sur `/acquereur/documents`, documents lus sans réserve seulement), `public_document_facts` (annonce en ligne, après « Afficher sur l'annonce »). Document « à vérifier » : notification et email `document.needs_attention`. Pièces « À actualiser » : durées de `lib/config/documents.ts` (provisoires, Q93). Les documents déposés avant L3-05 ne sont analysés que sur demande du vendeur. La revue Sérénité (« revue par Leenkey ») et l'outil `summarize_shared_documents` (L3-07) ne sont pas dans cette tâche.

> **Détection des incohérences (avenant n° 2, `DECISIONS.md` 2026-12-06).** L'analyse donne en plus, pour certains types, des **faits de contrôle** `checked_facts`, **jamais publics** : jamais sur l'annonce, jamais montrés à un acquéreur ni lus par son assistant ; une liste fermée de clés par type, chacune une valeur d'une liste fermée, un nombre ou une date, jamais un texte du modèle (`CHECKED_FACT_SCHEMAS` de `lib/validations/document-analysis.ts`, revérifiés à chaque lecture, la clé absente des analyses antérieures). DPE, et DDT qui contient un DPE : `classe_energie`, `classe_ges` (A à G), `conso_kwh_m2`, `emissions_kg_m2`, `surface_m2`. Bail : `nature` (`vide`, `meuble`, `commercial`, `professionnel`, `autre`), `loyer_mensuel` et `depot_garantie` (euros), `date_effet` (AAAA-MM-JJ). Le moteur `leenkey/sale-file/consistency.ts` compare ces faits et les faits publics aux réponses du vendeur (étape 2, bail en cours) : classes du DPE (exactes) ; consommation et émissions (5 %) ; surface habitable et surface du DPE (5 % et au moins 2 m²) ; surface Carrez déclarée et mesurage (1 % et au moins 0,5 m²) ; charges mensuelles et appel de charges ramené au mois (trimestre / 3, an / 12 ; 15 %) ; taxe foncière (10 %) ; pour un bien « Loué », nature du bail, loyer hors charges (2 %, « À vérifier (révision du loyer ?) »), dépôt de garantie et date d'effet (exacts) ; bien dit « Libre » avec un bail déposé ; bien dit hors copropriété avec un PV d'AG, un règlement ou un appel de charges déposé ; litige dans la copropriété (règle du 2026-12-04, reprise telle quelle). Rien quand un côté manque ; pour une valeur, le document le plus récent qui la donne fait référence. Chaque écart est un « point à vérifier », jamais une faute : carte « Points à vérifier » de l'onglet « Documents » du vendeur (avec « Modifier ma réponse »), prochaine action du tableau de bord quand le vendeur n'a pas d'autre tâche, outil `get_property_details` de l'assistant du vendeur, et page d'une annonce du back office (lecture seule). Aucune table, aucune migration, aucun email.

> **Documents périmés ou incomplets (avenant n° 2, `DECISIONS.md` 2026-12-08).** Pour chaque ligne du dossier, à partir de la date lue par l'analyse dans le document le plus récent de la ligne (qualité « ok » seulement ; rien sans date) : la fin est calculée une fois (`leenkey/sale-file/freshness.ts`), jour d'émission + validité, et affichée « valable jusqu'au … ». **À actualiser** une fois cette fin passée (jour de Paris) ; **À actualiser bientôt** dans les 30 jours qui la précèdent, pour une validité d'au moins 3 mois. La validité est celle que l'équipe donne au type (`diagnostic_rules.validity_months`, `/admin/diagnostics`) ; à défaut, des règles en code à côté de la configuration des documents (`FRESHNESS_RULES`, `lib/config/documents.ts`, aucune valeur d'enum) : **taxe foncière**, l'avis de l'année N est attendu à partir du 1er octobre de N (avant, celui de N - 1 est le dernier), un avis plus ancien est à actualiser (« bientôt » en septembre) ; **appel de charges**, plus de 12 mois ; **PV d'AG**, le notaire demande les procès-verbaux des 3 dernières assemblées générales : moins de 3 déposés (datés ou non), ou le plus récent daté de plus de 15 mois, la ligne est **incomplète**, pièce à ajouter « les procès-verbaux des 3 dernières assemblées générales » (ou « le procès-verbal de la dernière assemblée générale »), pour un bien à qui la liste les demande. Durées proposées, à confirmer par Cédric (Q108). Une liste unique « Documents à actualiser ou à compléter » (chaque document, pourquoi, la pièce à fournir et qui la délivre, ce qui est à faire maintenant avant ce qui l'est bientôt) : carte de l'onglet « Documents » du vendeur, au style de « Points à vérifier », avec « Déposer la pièce » vers le formulaire de dépôt de l'onglet, son type choisi (`?piece=<type>#deposer`) ; prochaine action du tableau de bord « N documents à actualiser » (à actualiser et incomplets, pas « bientôt »), après les tâches et avant les points à vérifier ; page d'une annonce du back office, en lecture seule ; `documentsToRefresh` de l'outil `get_property_details` pour les biens du vendeur. Jamais montrée à un acquéreur. **Signalement au vendeur** : la tâche quotidienne `/api/cron/document-freshness` (section 19) prévient une fois quand un document devient à actualiser, une fois 30 jours avant sa fin (validité d'au moins 3 mois), une fois quand la ligne des PV d'AG devient incomplète (oubliée quand elle ne l'est plus, de nouveau signalée si elle le redevient) : notification `document.to_refresh` dans l'application et par email (section 10), ce qui a été dit gardé dans `document_freshness_notices` (section 4). Une aide : Leenkey ne dit jamais qu'un document est valable ou non.

> **PDF de plus de 100 pages (`DECISIONS.md` 2026-12-07).** Un PDF de plus de 100 pages (un DDT, souvent) n'est pas envoyé comme fichier : son texte est extrait par `unpdf` (`core/documents/pdf-text.ts`) et envoyé au modèle page par page (« --- page N --- »), mêmes consignes et même JSON, dans la limite de 500 000 caractères (texte tronqué à une page au-delà, le modèle en est prévenu). Texte utilisable : au moins la moitié des pages avec 200 caractères ou plus ; sinon (document numérisé), « trop long » avec la raison et le conseil de déposer les diagnostics un par un. `extracted_text` reste vide (le texte n'est pas conservé).

Côté acquéreur : résumé acquéreur des seuls documents partagés, sur la page annonce (connecté) et via l'outil `summarize_shared_documents`.

> **Mise en œuvre (L3-07, `DECISIONS.md` 2026-11-22).** Le résumé acquéreur se lit sur `/acquereur/documents` (L3-05), où « Poser une question sur les documents » ouvre l'assistant sur l'annonce du bien ; sur la page annonce, le lien « Demander à l'assistant » y mène aussi. L'assistant répond uniquement à partir des analyses des documents partagés avec cet acquéreur, cite le document de chaque information, dit quand l'information n'y figure pas (et propose de demander l'accès au vendeur), ne certifie rien. Les justificatifs de financement et les pièces d'identité ne sont jamais lus.

Accès par formule : le dépôt, la checklist et le partage sont ouverts aux trois formules. **Analyse par formule (`DECISIONS.md` 2026-12-10)** : un bien dont la formule a `ai_extended` (Accompagné, Sérénité) reçoit l'analyse complète ci-dessus ; un bien en Autonomie reçoit pour chaque document déposé une **lecture rapide** (`documents.analysis_level = 'quick'`) par le modèle le moins cher (`MODELS.quick`), sur le début du document (3 premières pages en fichier, ou 8 000 caractères de texte extrait au-delà) : type reconnu, date, fin de validité écrite dans le document, qualité du fichier, et rien d'autre (ni résumé, ni points, ni faits publics ou de contrôle) ; c'est ce que lisent la liste des pièces, « À actualiser » et le contrôle d'un DDT. La file décide du niveau quand elle prend le document ; les documents déposés avant la règle gardent l'analyse complète (faite ou à faire). À la place de l'analyse, l'onglet montre une fois un **exemple** d'analyse complète d'un DPE fictif, étiqueté « Exemple », en partie flouté, avec « Analyse complète incluse avec Accompagné et Sérénité » et « Choisir une formule » (`/vendeur/formule?bien=`). Quand le bien passe à une formule qui a `ai_extended`, ses lectures rapides sont reprises automatiquement par la file pour leur analyse complète (« Analyse complète en cours… » ; la lecture rapide reste si l'analyse échoue). En Sérénité, Leenkey peut en plus déposer des documents pour le vendeur (`sale_file_building`) et marquer chaque analyse « revue par Leenkey » avec une note (`deep_document_review`) ; ce marquage s'affiche au vendeur, jamais comme une garantie.

---

## 16. Alertes acheteur (lot 3)

- Création depuis la recherche (« Créer une alerte » enregistre les filtres de l'URL) ou via l'assistant.
- Gestion dans `/acquereur/alertes` : nom, résumé des critères, activer / désactiver, supprimer. 5 alertes max par acquéreur.
- Cron quotidien à 7 h : pour chaque alerte active, annonces publiées depuis `last_sent_at` correspondant aux critères (même fonction SQL que la recherche) → un email digest par acquéreur (toutes alertes confondues), 6 biens max, lien vers la recherche.
- Bien vendu : les acquéreurs ayant eu une conversation ou une offre sur ce bien reçoivent, s'ils ont au moins une alerte active, les biens similaires (même ville, ±20 % de prix, ±1 pièce). Pas d'email s'ils n'ont pas d'alerte (RGPD).

> **Mise en œuvre (L3-06, `DECISIONS.md` 2026-11-21).** « Créer une alerte » sur `/acheter` dès que la recherche a un critère (bouton rond à côté de « Filtres », son libellé à partir de 1 280 px ; bouton dans l'état vide) : nom proposé depuis les critères, 80 caractères au plus ; un visiteur passe par la connexion et revient à sa recherche. `/acquereur/alertes` : nom, critères, « Voir les biens », interrupteur, renommer, supprimer, « x / 5 ». Route `/api/cron/buyer-alerts`, quatre passages de 5 h 00 à 5 h 30 UTC (7 h à Paris en été, 6 h en hiver) : chaque alerte active passe par `search_listings` (les 20 biens les plus récents), on garde ceux publiés depuis `coalesce(last_sent_at, created_at)` ; un email par acquéreur, 6 biens au plus, jamais un bien de l'acquéreur ; `last_sent_at` est écrit pour chaque alerte traitée, avec ou sans bien, pour toutes les alertes d'un acquéreur à la fois (`alert_digest_claim`) ; une alerte dont la recherche échoue garde sa date. `alert.match` n'a pas de ligne dans `notifications` : l'email part de la route (`sendEmail`, boîte de test hors production). Biens similaires : annonces vendues depuis moins de 7 jours, acquéreurs ayant une conversation ou une offre envoyée sur le bien (sauf celui dont l'offre est acceptée), une fois par acquéreur et par annonce (table `alert_similar_sent`). Préférence « Alertes de recherche » dans `/compte/notifications`. Outil `create_alert` : mêmes champs que `search_listings` et un nom, confirmation avec le nom et les critères.

---

## 17. Back office

Maquettes : `AdminAnnonces.dc.html`, `AdminDesktop.dc.html`. Conçu desktop d'abord (Cédric travaille sur ordinateur), mobile pour la validation rapide.

### Tableau de bord `/admin`

- Tuiles : annonces à valider (avec l'ancienneté de la plus vieille, objectif 24 h), messages clients en attente, dossiers ouverts, offres des 7 derniers jours, signalements ouverts, formules vendues sur 30 jours (nombre et montant), inscriptions sur 30 jours (vendeurs / acquéreurs), déclencheurs de montée en gamme (affichés, cliqués, convertis).
- « Résumé du jour » par l'assistant (outil `admin_daily_brief`), généré à l'ouverture, mis en cache 1 h.
- Mise en œuvre (L1-30b, `DECISIONS.md` 2026-11-24) : sous la salutation, 5 lignes au plus rédigées par `MODELS.smart` à partir des chiffres lus en code avec la session de l'admin (ce qui attend l'équipe, puis inscriptions, formules et offres des dernières 24 h) ; le modèle ne lit pas la base et ne cite que ces chiffres. Un résumé pour toute l'équipe, gardé 1 h (table `admin_daily_briefs`), écrit après l'affichage du tableau de bord, jamais sur son chemin ; « Régénérer » 5 minutes au moins après le dernier. Journal `ai_conversations.kind = 'daily_brief'` (contexte équipe).
- Liste « À traiter » : les éléments qui attendent Cédric, par ancienneté.
- Mise en œuvre (L1-30a, `DECISIONS.md` 2026-11-03) : tuiles des annonces à valider, dossiers et signalements ouverts, formules vendues et inscriptions sur 30 jours ; messages clients (L1-34), offres (lot 2), déclencheurs (L2-09) et résumé du jour (L1-30b) avec leurs tâches. « À traiter » : annonces en attente, dossiers et signalements ouverts, 20 au plus.

### Annonces `/admin/annonces`

- Filtres par statut avec compteurs, recherche (référence, ville, vendeur), export CSV.
- Tableau : bien (vignette, titre, ville), vendeur, prix, formule, date de réception, pré-analyse (pastille verte ou orange + phrase).
- Détail `/admin/annonces/[id]` (en desktop, panneau de détail à droite de 420 px, `docs/DESIGN.md` 13.1) : aperçu exact de l'annonce, pré-analyse complète, historique (`audit_log`), actions :
- Contrôle du DPE (L1-65, L1-66) sur le détail : motif d'une exemption à vérifier avant de publier (inscrit dans l'historique à la publication) ; avertissement quand une annonce en attente n'a pas de DPE valable (la publication est refusée) ; comparaison de la saisie du vendeur avec l'enregistrement du DPE à l'ADEME (classes, date, consommation, émissions, code postal, fin de validité), différences signalées, lien vers l'observatoire de l'ADEME.
  - **Valider et publier** → `published`, email vendeur, `listing.published`.
  - **Refuser avec motif** → `rejected`, motif obligatoire (modèles de motifs + texte libre, bouton « Rédiger avec l'assistant »), email au vendeur. Le vendeur corrige et renvoie.
  - **Suspendre** (motif obligatoire, email au vendeur) → `suspended` ; **Remettre en ligne** → `published`. Le vendeur voit l'annonce en lecture seule avec le motif et un lien vers la messagerie conseiller ou le formulaire de contact ; il ne peut pas la remettre en ligne lui-même.
  - **Modifier** (champs de l'annonce, tracé). Mise en œuvre (L1-30e, DECISIONS.md 2026-11-24) : titre, description et prix d'une annonce en relecture, en ligne, en pause ou suspendue, motif obligatoire envoyé au vendeur, seuls les champs changés envoyés ; fonction `listing_admin_edit` (`is_admin()`), chaque champ changé dans `listing_revisions` comme une modification du vendeur, par l'admin, avec le motif (`reason`), puis `audit_log` ; vendeur prévenu (`listing.team_edited`, cloche et email), motif lu dans l'historique de l'onglet Annonce. Le statut ne change pas. Les photos restent au vendeur (`BACKLOG-V3.md`).
  - **Demander une mise en conformité** (DECISIONS.md 2026-11-22 ; annonce en ligne, en pause ou à corriger) : motif obligatoire, date limite à 7 jours (`listing_compliance_delay()`), vendeur prévenu (`listing.compliance_requested`, cloche et email), rappel 2 jours avant (`listing.compliance_reminder`) si l'annonce n'a pas changé ; **Lever la demande**, **Renouveler la demande** ; après la date limite, l'annonce n'ayant pas changé depuis la demande (ni modification en ligne, ni nouvel envoi, ni modification du bien), **Supprimer l'annonce** à la main (`listing_admin_delete`, confirmation, dernier avis `listing.deleted` au vendeur), quel que soit son statut sauf vendue (une annonce suspendue aussi), avec les mêmes refus que la suppression par le vendeur (offres, délai de renonciation). Jamais de suppression automatique. Tout dans `audit_log`.
- Mise en œuvre (L1-30d, `DECISIONS.md` 2026-11-12) : pré-analyse calculée en code à l'affichage (DPE, exemption, prix à plus de 10 % de l'analyse de valeur, moins de 6 photos, description de moins de 400 caractères ; « Conforme » ou « À vérifier », complétude sur 100), sans appel au modèle et sans stocker `review` ; colonne « Pré-analyse » ; export CSV de la liste filtrée ; « Rédiger avec l'assistant » du motif de refus journalisé sous le genre `rejection_reason`. « Modifier » : L1-30e (ci-dessus).

### Utilisateurs `/admin/utilisateurs`

Liste avec rôles, date d'inscription, biens, formule, statut de financement. Fiche : informations, biens, conversations (métadonnées, pas le contenu sauf signalement), offres, dossiers, justificatif de financement (type, date avec alerte au-delà de 3 mois, aperçu du fichier) avec **Marquer le justificatif comme vérifié** et une note interne, suspension du compte (motif, email).

Mise en œuvre (L1-30a, `DECISIONS.md` 2026-11-03) : recherche (prénom, nom, email) et filtres (vendeurs, acquéreurs, équipe, suspendus) ; fiche sans les offres ni le justificatif de financement, qui arrivent avec le lot 2 (L2-02) ; un compte suspendu se connecte encore mais n'écrit plus, ses annonces restent en ligne (Q71).

Mise en œuvre (L2-02, `DECISIONS.md` 2026-11-13) : section « Justificatif de financement » de la fiche d'un acquéreur (historique des documents, celui en vigueur, alerte au-delà de 3 mois, « Ouvrir le fichier », note interne, « Marquer le justificatif comme vérifié ») ; ligne « Justificatif de financement à contrôler » dans « À traiter » du tableau de bord.

Pièce d'identité (ajouté le 2026-11-23, `DECISIONS.md`, section 14) : section « Pièce d'identité » de la fiche d'un compte (historique des pièces, « À vérifier », « Ouvrir le fichier » par URL signée de 10 minutes, note interne, « Marquer comme vérifiée », « Refuser » avec un motif envoyé à l'acquéreur, « Supprimer le fichier » si la suppression qui suit la décision a échoué) ; entrée « Pièce d'identité à vérifier » dans « À traiter » du tableau de bord ; entrée « Fichier d'une pièce d'identité à supprimer » pour une pièce vérifiée, refusée ou retirée dont le fichier est encore stocké ; actions tracées dans `audit_log` (`identity.opened` à l'ouverture du fichier, `identity.check`, `identity.refuse` sans le motif, `identity.file_deleted`). Jamais « Valider l'identité ».

### Dossiers `/admin/dossiers`

Liste (source, formule, bien, statut, ancienneté, assigné). Détail : résumé IA, bien, historique d'étapes, notes internes (`case_notes`), changement de statut, bouton « Synthèse avant appel » (`admin_case_summary`), cocher les tâches `owner = leenkey` de l'étape du bien.

Mise en œuvre (L1-30c, `DECISIONS.md` 2026-11-04) : « assigné » se lit « Suivi par » (un admin suit le dossier) ; recherche (sujet, référence, ville, compte) et filtres (ouverts, nouveaux, en cours, clos) ; un paiement « à vérifier » noté par le webhook de L1-26 est signalé dans la liste et sur la fiche ; les tâches à cocher sont celles de Leenkey (`leenkey` ou `both`) sans déclencheur automatique ; chaque changement est écrit dans `audit_log`. « Synthèse avant appel » arrive avec L1-30d.

### Messages clients `/admin/messages`

Boîte partagée des conversations conseiller (`advisor`) : non-lues en tête, filtre par formule, indicateur « en attente de réponse depuis plus de 24 h » en orange. Répondre depuis la liste ou depuis le dossier.

### Interventions du conseiller `/admin/messages/interventions`

Ajouté le 2026-11-23 (`DECISIONS.md`, section 11 bis). Onglet « Interventions » à côté de « Conversations » (avec le nombre de ce qui attend). Les demandes des vendeurs et, sans ligne en base tant qu'il n'est ni planifié ni fait, le rendez-vous initial de chaque formule en vigueur (« À planifier ») ; ce qui attend en premier, le plus ancien d'abord. Filtres « À traiter » (demandées et planifiées), « Faites », « Annulées », « Toutes ». Chaque entrée : le vendeur, le bien et sa référence, la formule et le compteur du bien (« 2 interventions utilisées sur 4 »), le motif, le message du vendeur, la note interne, « Écrire au vendeur » (sa conversation). Actions « Planifiée », « Faite », « Annulée », chacune confirmée dans un dialogue avec une note interne facultative (jamais lue par le vendeur), chacune écrite dans `audit_log` (`advisor_intervention.status`). Une erreur se corrige en choisissant un autre statut (une intervention marquée faite puis annulée n'est plus comptée) ; un rendez-vous initial annulé se planifie de nouveau depuis son entrée « À planifier ». L'équipe peut marquer faite une intervention au-delà du nombre de la formule (geste commercial) : le compteur le dit. La notification d'une demande reste non lue pour l'équipe tant que la demande n'est ni planifiée, ni faite, ni annulée (ouvrir la conversation ne la marque pas lue). Le nombre de l'onglet est compté en base (`admin_advisor_interventions_open`).

### Offres `/admin/offres`

Lecture seule : toutes les offres et leur journal, filtres, accès à la synthèse et au PDF. Pour les biens en formule payante, bouton « Marquer comme analysée » (tâche « Offre analysée avec le conseiller »). Saisie des dates d'avant-contrat et de départ du délai de rétractation pour les biens en Sérénité.

Mise en œuvre (L2-07, `DECISIONS.md` 2026-11-15) : liste des offres envoyées (jamais un brouillon) avec les filtres « En attente », « Acceptées », « Refusées », « Terminées », une recherche et les offres d'un compte depuis sa fiche ; fiche en lecture seule (l'équipe n'accepte, ne refuse et ne modifie jamais une offre). « Marquer comme analysée » dépend du droit `human_offer_analysis` de la formule du bien, la saisie de l'avant-contrat du droit `notary_coordination` ; les deux sont tracées dans `audit_log`. À l'acceptation d'une offre sur une vente avec conseiller, chaque admin est notifié (`offer.accepted_team`, application et email groupé de l'équipe).

### Signalements `/admin/signalements`

Conversation signalée (lecture complète autorisée dans ce cadre, traçée), actions : clore, avertir, suspendre un utilisateur.

Mise en œuvre (L1-30c, `DECISIONS.md` 2026-11-04) : la lecture de la conversation est écrite dans l'historique du signalement (une fois par admin et par demi-heure) ; l'avertissement n'est possible que tant que le signalement est ouvert ; « avertir » envoie un email à l'autre partie de la conversation (textes provisoires, Q74) et s'inscrit aussi dans l'historique de son compte ; « clore » garde la suite donnée ; un signalement reçu notifie chaque admin (application et email groupé de l'équipe).

Version minimale retenue (décision du 2026-10-15, dossier juridique) : le motif est obligatoire à l'envoi d'un signalement ; quand une annonce est refusée ou suspendue, le motif est communiqué au vendeur par e-mail (section 17, Annonces) ; le vendeur conteste en écrivant au back office (conversation conseiller s'il en a une, sinon formulaire de contact), et la contestation est traitée par Cédric. Pas de procédure de recours plus formelle en V2.

### Diagnostics `/admin/diagnostics`

Règles des diagnostics (Cédric, `DECISIONS.md` 2026-11-27, phase 1). Liste : chaque type du dossier de vente, la règle en vigueur (exigence, types de biens et conditions, étape bloquante, validité) et la prochaine version programmée. Page d'un diagnostic : version en vigueur, version programmée (« Annuler cette version » avant son entrée en vigueur), nouvelle version (date d'entrée en vigueur aujourd'hui ou plus tard ; types de biens, copropriété, exemption, classes et type du DPE, année de construction ; exigence si les conditions sont remplies et sinon ; étape bloquante ; validité en mois ; note), « Voir l'impact » obligatoire avant « Enregistrer la version » (biens dont l'exigence change, biens qui seraient bloqués à leur prochaine étape, dont annonces en ligne et biens avec une visite à venir ; lecture seule), « Désactiver ce diagnostic » (une version non applicable datée), historique des versions. Admin seulement, chaque version dans `audit_log`. Un nouveau type de diagnostic demande encore une migration (phase 2, `BACKLOG-V3.md`).

### Assistant `/admin/assistant`

Base de connaissances (liste, recherche test, import), journal des conversations de l'assistant (filtres par contexte, recherche), consommation de tokens par jour et par environnement.

Mise en œuvre (L1-30d, `DECISIONS.md` 2026-11-12) : trois onglets (base de connaissances, journal, consommation) ; import d'un fichier Markdown au format de la FAQ par l'admin (`admin_knowledge_import`, tracé), embeddings calculés ensuite ; suppression d'une fiche après confirmation (`admin_knowledge_delete`, tracé ; elle revient si son fichier est réimporté, `DECISIONS.md` 2026-12-04) ; consommation sur 30 jours avec un coût indicatif, celle de l'environnement de l'écran. Depuis le 2026-12-10 (`DECISIONS.md`) : « Budget du mois » en tête de l'onglet, estimation du mois en cours (tokens de `ai_month_usage` aux prix de `core/ai/models.ts`, un modèle inconnu au prix le plus élevé), budget de 100 $ par mois (plafond réglé dans la console d'Anthropic) et alertes déjà envoyées. Depuis le 2026-12-13 : la règle de la pause de l'assistant gratuit à 85 $ et, quand elle est en cours ce mois-ci, depuis quand et à quelle estimation, avec « Rétablir pour ce mois » (`admin_ai_free_pause_lift`, tracé `ai.free_pause_lifted`) ; une fois levée, la date de la levée. « Synthèse avant appel » d'un dossier : affichée à l'équipe, non enregistrée, journalisée sous le genre `case_summary`.

---

## 18. Emails transactionnels

React Email dans `emails/`, envoi par Resend depuis `Leenkey <bonjour@leenkey.fr>` (prod) pour tous les emails utilisateurs ; les notifications internes (annonce à valider, dossier créé, message client, signalement, commande d'une formule, nouveau compte) sont envoyées à l'adresse confirmée de chaque admin actif et à `ADMIN_NOTIFICATION_EMAIL` si elle est définie, en un seul email adressé à tous (`DECISIONS.md` 2026-11-08) ; en staging, préfixe `[PREPROD]` et redirection de tous les envois vers `EMAIL_TEST_INBOX`.

Gabarit commun (`docs/DESIGN.md` 14) : fond `#F4F4F1`, carte blanche 560 px rayon 6 px, bandeau haut 8 px `#1156FC`, logo « Leenkey » en texte 20 px 700, titres Archivo avec repli Arial gras (les clients mail ignorent `font-stretch`), corps 15 px / 1,6 `#0F1E35`, un bouton principal `#1156FC` 48 px rayon 4 px texte blanc 600, pied de page 12 px `#5B6474` avec lien vers les préférences de notification et adresse légale (placeholder).

| Email | Déclencheur | Contenu clé |
|---|---|---|
| Confirmation d'inscription | Supabase Auth (template personnalisé) | Lien de confirmation |
| Réinitialisation du mot de passe | Supabase Auth | Lien |
| Annonce reçue | `listing.submitted` | « Nous relisons sous 24 h » |
| Annonce publiée | `listing.published` | Lien vers l'annonce, conseils pour les premiers jours |
| Annonce à corriger | `listing.rejected` | Motif, lien vers la fiche |
| Nouveau message | `message.new` | Aperçu (140 car.), lien vers la conversation |
| Offre reçue | `offer.received` | Montant, écart, statut financement, lien (pas de PDF joint) |
| Réponse à votre offre | `offer.answered` | Acceptée / refusée, message éventuel |
| Offre expirée | `offer.expired` | — |
| Invitation à visiter | `visit.invited` | Lien de réservation, validité |
| Visite confirmée | `visit.booked` | Date, adresse exacte (acquéreur uniquement), lien vers la fiche technique du bien (acquéreur uniquement), `.ics` |
| Rappel de visite | cron J-1 | Idem |
| Documents partagés | `document.shared` | Liste, lien |
| Demande d'accès aux documents | `document.access_requested` | Acquéreur, statut financement, lien |
| Document à vérifier (L3-05) | `document.needs_attention` | Nom du document, ce qui ne va pas (illisible, incomplet, mauvais type), lien |
| Formule activée | `plan.activated` | Récapitulatif de la commande (L1-40) : formule, prix, bien, date, durée et échéance, début des prestations, prestations vendues, versions des CGU et CGV acceptées avec leurs liens, rétractation et formulaire type, médiateur ; sujet « Confirmation de votre souscription Leenkey · [formule] · [référence] » ; facture Stripe en pièce jointe, ou lien vers « Mes factures et paiements » (2026-11-26) |
| Confirmation d'un remboursement | avoir enregistré après `charge.refunded` (2026-11-26) | Montant remboursé, formule, bien, rétractation le cas échéant, ce que le vendeur conserve ; avoir Stripe en pièce jointe, ou lien ; un email par avoir |
| Accusé de réception d'une rétractation | « Renoncer au contrat » (L1-40) | Date et heure de la demande, formule, ce qui s'arrête dès la demande et ce qui reste (formule conservée après un passage renoncé seul, annonce, documents, messages, avancement), remboursement sous 14 jours |
| Admin : rétractation à rembourser | `plan.withdrawn` (L1-40) | Formule, bien, montant à rembourser, date, formule à laquelle le vendeur revient ; plusieurs en moins de 20 minutes : un seul email |
| Formule qui se termine | `plan.ending`, 30 jours avant l'échéance (L1-40) | Date de fin, retour en Autonomie, renouvellement à demander par email |
| Message du conseiller | `advisor.message` | Aperçu, lien |
| Admin : demande d'intervention du conseiller | `advisor.message_from_client` d'une demande (2026-11-23) | « Demande d'intervention de … (LK-0001) », le motif et le message, lien vers `/admin/messages/interventions` ; groupé avec les messages de la conversation |
| Offre retirée | `offer.withdrawn` | Date et heure du retrait |
| Alertes | cron | Digest de biens |
| Admin : nouveau compte | confirmation de l'adresse email (`account.created`) | Prénom et initiale, rôles, lien vers la fiche du compte ; plusieurs comptes en moins de 20 minutes : un seul email « N nouveaux comptes » (`DECISIONS.md` 2026-11-08) |
| Admin : annonce à valider, dossier créé | admin | Lien back office (plusieurs annonces en moins de 20 minutes : un seul email « N annonces à valider », L1-22) |

Aperçu de tous les emails : `/design/emails` (local et préprod, L1-22 ; au lieu de `npm run email:dev`, sans dépendance de plus).

---

## 19. Jobs planifiés

Voir `CLAUDE.md` section 13. Détail :

| Route | Fréquence (UTC) | Rôle |
|---|---|---|
| `/api/cron/ping-db` | `0 3 * * *` | Requête légère pour éviter la mise en pause du projet Supabase gratuit |
| `/api/cron/reset-ai-quotas` | `0 22 * * *` | Remise à zéro de `ai_messages_today`. Filet de sécurité : le compteur est aussi remis à zéro à la lecture si sa date (`ai_messages_date`, en `Europe/Paris`) n'est pas celle du jour, ce qui couvre le passage à l'heure d'hiver |
| `/api/cron/expire-offers` | `0 5 * * *` | Offres `submitted`/`viewed` dont `validity_until` est passée → `expired`. Depuis L2-04b (`DECISIONS.md` 2026-11-13) : tâche `expire-offers` de `pg_cron`, en SQL (`offers_expire_due`), sans route, **toutes les heures** (`4 * * * *`) |
| `/api/cron/buyer-alerts` | `0,10,20,30 5 * * *` | Digest d'alertes (7 h Paris en été, 6 h en hiver) et biens similaires après une vente (L3-06) ; un passage envoie les alertes pendant 25 secondes au plus, puis les biens similaires pendant 15 secondes ; les acquéreurs restants gardent leur date et passent au passage suivant |
| `/api/cron/visit-reminders` | `0 6 * * *` | Rappels J-1 |
| `/api/cron/visit-feedback` | `0 8 * * *` | Demandes de retour J+1. Depuis L3-03 (`DECISIONS.md` 2026-11-21) : tâche `visit-feedback` de `pg_cron`, en SQL (`visits_ask_feedback`), sans route |
| `/api/cron/send-notification-emails` | `*/5 * * * *` | Envoi des emails de notification en attente (regroupement) |
| `/api/cron/send-push` | *(à chaque notification, sans horaire)* | Push d'une notification vers l'application mobile (APP-01) : appelée par le déclencheur `notifications_push` (pg_net), avec l'id de la notification ; une fois par notification (`pushed_at`) |
| `/api/cron/listing-summaries` | `*/5 * * * *` | Résumés d'annonce demandés (L2-05) : 6 annonces au plus par passage, un appel du modèle rapide chacune |
| `/api/cron/analyze-documents` | `*/5 * * * *` | Analyse des documents du dossier de vente en attente (L3-05) : 3 documents par passage, un appel de `MODELS.smart` chacun ; bornes sur 24 h glissantes (40 par bien, 60 par propriétaire, 500 pour le site) |
| `/api/cron/document-freshness` | `20 5,6 * * *` | Documents périmés ou incomplets (avenant n° 2, `DECISIONS.md` 2026-12-08) : à 7 h 20 à Paris été comme hiver (la route ne fait rien à une autre heure de Paris) ; pour chaque bien non supprimé, non vendu, d'un compte actif, la liste « Documents à actualiser ou à compléter » ; notification `document.to_refresh` pour ce qui n'a jamais été dit (`document_freshness_notify`, clé unique par document et événement, par bien et type pour un dossier incomplet), oubli d'un dossier qui n'est plus incomplet |
| `/api/cron/ai-budget` | `47 * * * *` (toutes les heures depuis le 2026-12-13, une fois par jour avant) | Budget mensuel du modèle (`DECISIONS.md` 2026-12-10 et 2026-12-13) : estimation du mois (Europe/Paris) à partir des tokens de `ai_messages` (conversations, suggestions, analyses et lectures rapides des documents, assistant du site) aux prix de `core/ai/models.ts` ; e-mail à toute l'équipe une fois par mois et par seuil franchi (50 $, 80 $, 100 $), gardé dans `ai_budget_alerts` ; à 85 $, pause de l'assistant gratuit pour le reste du mois (`ai_free_pauses`, une fois par mois, e-mail « Assistant gratuit en pause : 85 $ atteints » à l'équipe) ; le plafond lui-même est réglé dans la console d'Anthropic |
| `/api/cron/anonymize-deleted` | `0 2 * * 0` | Anonymisation des comptes supprimés depuis plus de 30 jours ; au même passage, suppression des fichiers de pièces d'identité restés après la fin de leur pièce ou jamais déclarés depuis plus d'une heure (`DECISIONS.md` 2026-11-23) |
| *(en base, sans route)* `subscriptions-daily` | `23 7 * * *` | Formules (L1-40) : `subscriptions_daily()` remet la vente d'un bien dont la formule est échue sur la formule en vigueur (Autonomie) et prévient une fois le propriétaire d'une formule qui se termine dans 30 jours (`plan.ending`, email par le job des notifications) |
| *(en base, sans route)* `purge-estimations` | `53 3 * * *` | Analyses de valeur faites sans compte : `estimations_purge()` supprime celles qui ont plus de 12 mois et ne sont rattachées ni à un compte ni à un bien (politique de confidentialité, `DECISIONS.md` 2026-11-09) |
| *(en base, sans route)* `purge-rate-limits` | `41 3 * * *` | Limites de débit (L1-38) : `rate_limits_purge()` supprime les compteurs des fenêtres de plus d'un jour |
| *(en base, sans route)* `purge-visitor-assistant` | `17 3 * * *` | Assistant du site (`DECISIONS.md` 2026-11-07) : `ai_visitor_purge()` efface l'empreinte des adresses des jours passés et supprime les conversations des visiteurs de plus de 30 jours |
| *(en base, sans route)* `listing-compliance-reminders` | `19 * * * *` | Mise en conformité d'une annonce (`DECISIONS.md` 2026-11-22) : `listings_compliance_remind()` prévient une fois, 2 jours avant la date limite et à partir de 8 h à Paris, le vendeur dont l'annonce n'a pas changé depuis la demande |

Tous protégés par `CRON_SECRET` (la tâche en base n'appelle aucune route), idempotents, journalisés. **Déclenchement** (décision du 2026-10-08) : par Supabase `pg_cron` + `pg_net` (requête HTTPS vers la route avec l'en-tête `Authorization: Bearer <CRON_SECRET>`), pas par Vercel Cron, tant que l'équipe Vercel est en plan Hobby. Le secret est stocké dans Supabase Vault.

---

## 20. SEO, performance, accessibilité

### SEO

- Pages annonces : rendu serveur, `generateMetadata`, canonical, données structurées, image OG.
- Pages de recherche par ville (`/acheter/[ville]`) : reportées en V3 (`BACKLOG-V3.md`). En V2, `/acheter?ville=` avec filtres dans l'URL suffit.

### Zone de lancement (décision client)

Rayon d'environ 10 km autour d'Épinay-sur-Orge (91). Fichier `lib/config/launch-zone.ts`, codes INSEE et codes postaux à récupérer via l'API Géo (`geo.api.gouv.fr`) au moment du seed et vérifiés.

- **Zone 1, cœur de marché** : Épinay-sur-Orge, Villemoisson-sur-Orge, Morsang-sur-Orge, Savigny-sur-Orge, Longjumeau, Ballainvilliers, Villiers-sur-Orge, Sainte-Geneviève-des-Bois.
- **Zone 2, extension immédiate** : Viry-Châtillon, Juvisy-sur-Orge, Athis-Mons, Morangis, Chilly-Mazarin, Saulx-les-Chartreux, La Ville-du-Bois, Montlhéry, Linas, Longpont-sur-Orge, Fleury-Mérogis, Grigny.

Usages : centre et zoom par défaut de la carte de recherche (Épinay-sur-Orge, rayon 10 km), suggestions de villes dans la recherche et le profil acquéreur, données de seed. Les annonces hors zone restent acceptées (pas de blocage), l'admin les voit signalées « hors zone ».
- `sitemap.ts` dynamique (pages publiques, annonces publiées), `robots.ts` (bloque tout hors prod, bloque `/vendeur`, `/acquereur`, `/admin`, `/messages`, `/api`).
- Annonce vendue : page conservée 90 jours avec bandeau « Vendu » et biens similaires, puis 410.

### Performance

- Objectifs mobile (Lighthouse, 4G simulée) sur la page annonce et la recherche : LCP < 2,5 s, CLS < 0,1, INP < 200 ms.
- Images : `next/image` sur la route `/img`, tailles adaptées, `priority` sur la photo principale uniquement.
- Google Maps chargé sans clic, seulement quand une carte est montrée (script de Google injecté par `core/maps/loader.ts`, aucun paquet npm ; L1-63).
- Pas de bibliothèque de plus de 50 ko gzip côté client sans justification dans la PR.

### Accessibilité

- WCAG 2.1 AA visé (`docs/DESIGN.md` 15) : contrastes des paires de `docs/DESIGN.md` 2.1 (le texte tertiaire `--lk-ink-3` `#5B6474` est le plus clair autorisé), focus visible (anneau 2 px `--lk-blue` décalé de 2 px sur tout élément interactif ; halo 3 px `--lk-blue-line` en plus sur les champs de saisie), navigation clavier complète (galerie, carte : liste alternative, modales), `aria-label` sur les boutons icônes, formulaires avec labels et messages d'erreur liés (`aria-describedby`).
- Dessin `facade.svg` : décoratif (`aria-hidden`).
- Zones tactiles ≥ 44 px.
- Test automatique `@axe-core/playwright` sur les parcours E2E.

---

## 21. Sécurité et RGPD

Règles de sécurité : `CLAUDE.md` section 11. Compléments :

- **Données personnelles traitées** : identité, contact, bien (adresse), financement déclaratif et justificatif, messages, documents du bien, conversations avec l'assistant.
- **Minimisation** : montants de financement jamais visibles du vendeur ; adresse exacte uniquement après visite confirmée ; justificatifs visibles uniquement du propriétaire et de l'admin ; pièce d'identité (section 14) visible de son acquéreur et de l'admin seulement, fichier supprimé dès le contrôle, rien n'en est lu ni gardé, le vendeur n'en voit que le statut.
- **Prestataires techniques (sous-traitants)** : liste de travail dans `docs/juridique/prestataires.md` (entité, rôle, données concernées, lieu de traitement, points à vérifier), à valider par l'avocat puis reprendre dans la politique de confidentialité. Supabase en région Paris (`eu-west-3`) pour staging et production.
- **Anthropic** : jamais de justificatif de financement ni de pièce d'identité envoyé au modèle (section 12) ; jamais les montants de financement d'un acquéreur dans une réponse à un vendeur. Les conditions de conservation et d'usage des données de l'API sont à vérifier contractuellement avant toute mention publique (dossier juridique).
- **Droits** : export JSON et suppression depuis `/compte` ; anonymisation à 30 jours. *2026-12-10 (décision de Younes, `DECISIONS.md`) : les données se lisent d'abord sur la page « Mes données » (`/compte/donnees`), en français et par rubrique, avec « Enregistrer en PDF » comme seule action principale ; le fichier JSON (`/compte/export`, inchangé) reste, pour la portabilité, en simple lien discret au bas de la page.*
- **Conservation** : messages et documents d'une annonce vendue conservés 12 mois. L'effacement automatique par catégorie de données est reporté en V3 (`BACKLOG-V3.md`, décision du 2026-10-15) ; la durée de chaque catégorie est à fixer (Q37).
- **Cookies** : uniquement fonctionnels + mesure d'audience. GA4 et GTM sont présents sur le site actuel **sans bandeau de consentement** (vérifié dans `index.html` le 2026-10-06) : un bandeau doit être ajouté (voir `DECISIONS.md`, Q23). Aucun pixel publicitaire tiers.

---

## 22. Tests

Voir `CLAUDE.md` section 10. Parcours E2E obligatoires (Playwright, sur staging, données de seed) :

1. **Vendeur** : inscription → création de bien complète → envoi en validation → admin valide → annonce visible en recherche.
2. **Acquéreur** : recherche filtrée → annonce → inscription → profil financement → message au vendeur → vendeur répond avec une suggestion IA (mock du modèle en E2E).
3. **Paiement** : vendeur choisit Sérénité → Stripe Checkout (carte de test) → webhook → formule activée → dossier créé côté admin.
4. **Offre (L2)** : acquéreur au financement déclaré → offre → vendeur voit la synthèse → accepte → acquéreur notifié.
5. **Visite (L3)** : vendeur ouvre des créneaux → invite l'acquéreur → acquéreur réserve → rappel programmé.
6. **Documents (L3)** : dépôt d'un PV d'AG de test → analyse → vendeur publie les faits → affichés sur l'annonce → partage à un acquéreur → acquéreur lit le résumé.
7. **Permissions** : `seller_b` tente d'accéder au bien, aux documents et aux offres de `seller_a` → refusé ; `buyer_d` tente de réserver sans invitation → refusé.

Mocks : un client IA factice (`AI_MOCK=1`) renvoie des réponses déterministes pour les tests. Documents de test anonymisés dans `supabase/seed/documents/`.

Seed (`npm run db:seed`, `npm run db:seed:staging`, refusé en production) : comptes `seller_a@test.leenkey.fr`, `seller_b@…`, `buyer_c@…`, `buyer_d@…`, `admin@…` (mot de passe commun en variable `SEED_PASSWORD`, sinon secret Vault `seed_password`), 12 biens publiés répartis dans la zone de lancement (section 20) avec leurs photos (jamais de photos de vraies annonces ; L1-46 : trois maisons, photos fournies par Younes ; L1-46b : les treize autres biens, photos Unsplash, `DECISIONS.md` 2026-10-25 et Q59 ; toutes déposées par `db:seed` avec le compte de seed du propriétaire, sans clé de service), 3 en attente, 1 refusé, conversations, 2 offres (ajoutées avec L2-01), fiches de la FAQ de Cédric. Fichiers `supabase/seed/01_plans.sql`, `02_sale_steps.sql`, la FAQ (`scripts/seed-knowledge.mjs`), `04_accounts.sql`, `05_demo_data.sql`, chargés en une transaction. Idempotent : les données de référence sont mises à jour, les données de démonstration créées une seule fois.

---

## 23. Plan de travail détaillé

Chaque tâche : identifiant, contenu, dépendances, critères d'acceptation. Les livraisons contractuelles sont en fin de S5 (lot 1), S7 (lot 2), S9 (lot 3), S10 (livraison de la préprod validée, 18 décembre). La bascule en production est prévue le lundi 4 janvier 2027 (à confirmer avec Cédric). Les semaines et leurs dates sont dans `docs/PLANNING.md` ; ce tableau-ci donne les dépendances et les critères.

Rééquilibrage du 2026-10-05 : L1-20 est réduite au sitemap et aux robots (pages villes en V3) ; L1-27 avance en S4 et L1-35 en S3 ; les déclencheurs de montée en gamme (non contractuels) deviennent L2-09 en S6 ; l'export RGPD et la suppression de compte deviennent L2-10 en S7.

### Semaine 1 : fondations

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L1-01 | **(a)** Avant tout déplacement : tests de non-régression Vitest sur `estimation.ts` (au moins 20 cas réels, tous types de bien, résultats actuels figés), verts sur le code V1. **(b)** Nouveau projet Next.js 15 dans le repo, structure selon `CLAUDE.md` (dossiers, ESLint, Prettier, Vitest, Playwright, scripts npm, `.env.example`, GitHub Actions lint/typecheck/test/build). **(c)** Reprise de l'existant : wizard et moteur (sans changement de logique), 4 endpoints en route handlers aux mêmes chemins, pages marketing `public/pages/`, GA4, GTM, Vercel Analytics, redirections. Suppression du code Vite une fois la reprise validée | — | Les mêmes tests de non-régression passent à l'identique avant et après ; CI verte ; sur la préprod, une analyse de valeur de bout en bout (wizard → PDF → email de test) donne le même chiffre qu'en prod V1 pour 3 biens de référence ; formulaires des pages marketing et événements GA4 vérifiés |
| L1-02 | Environnements : `NEXT_PUBLIC_ENV`, bannière « Environnement de test », `noindex` (`X-Robots-Tag` + `robots.ts`) hors prod, protection HTTP Basic de la préprod dans `middleware.ts` (`PREPROD_USER` / `PREPROD_PASSWORD`, exclusions webhooks et crons), clients Supabase server/client/admin | L1-01 | Bannière et mot de passe actifs sur `leenkey-v2.vercel.app`, absents en prod ; webhooks et crons accessibles sans mot de passe |
| L1-03 | Migration enums + `profiles` + trigger d'inscription + `buyer_profiles` + RLS + tests | L1-01 | Tests RLS verts |
| L1-04 | Migrations `estimations`, `properties`, `listings`, `photos`, `listing_views`, `favorites`, vue `public_listings`, séquence référence, fonctions de transition de statut + RLS + tests | L1-03 | Tests RLS verts, vue ne renvoie aucun champ privé |
| L1-05 | Migrations `plans`, `subscriptions`, `stripe_events`, `sale_*`, `conversations`, `messages`, `reports`, `cases`, `case_notes`, `notifications`, `audit_log`, `knowledge_base`, `ai_*` + RLS + tests | L1-04 | Tests RLS verts |
| L1-06 | Seed complet (comptes, biens, plans, étapes de vente de la section 9, fiches de `faq-cedric-v2.md`) | L1-05 | `npm run db:seed` idempotent en local et staging, refus en prod |
| L1-07 | Design system : tokens, polices, composants de base (Button, Input, Select, UnitInput, ChipToggle, SegmentedPicker, StatusBadge, DpeBadge, titre de section (H3, `docs/DESIGN.md` 3.2), BrandPanel, KeyFigures, PropertyCard), page `/design` | L1-01 | Page `/design` conforme à `docs/DESIGN.md` 12.14 (tous les composants de la section 10), contrastes vérifiés |
| L1-08 | Dessin `public/brand/facade.svg` et composant `EmptyState` | L1-07 | SVG conforme à `docs/DESIGN.md` 7.3, utilisé dans `/design` sur fond clair et sur aplat bleu |

### Semaine 2 : comptes et biens

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L1-09 | Auth : inscription (choix du rôle), connexion, mot de passe oublié, confirmation, middleware de protection des routes, redirection `?next=`, templates email Supabase ; acceptation datée et versionnée des CGU et de la politique de confidentialité (`legal_acceptances`, contexte `signup`) | L1-03, L1-07 | Parcours complet en staging, emails reçus, acceptation enregistrée avec sa version |
| L1-10 | Shells de navigation : `TopNav`, `BottomNav` par rôle, `AdminShell`, cloche de notifications (vide) | L1-09 | Navigation cohérente sur 390, 768, 1280 px |
| L1-11 | Création de bien étapes 1 et 2 (Mapbox autocomplétion, géocodage, `public_location`, caractéristiques) avec sauvegarde auto | L1-04, L1-09 | Un bien brouillon complet se crée en mobile |
| L1-12 | Photos (dans l'étape 2) : upload, conversion WebP 3 tailles, réordonnancement, couverture, route `/img` | L1-11 | 15 photos max, rejets propres, aucune URL permanente |
| L1-13 | Étape 3 prix et description, rappel de l'analyse de valeur, reprise depuis l'estimateur (`?estimation=`), étape 4 aperçu, envoi en validation | L1-12 | Parcours estimateur → annonce `pending` complet |
| L1-14a | Fiche du bien (onglets Infos, Photos, Annonce), actions de statut (décision du 2026-10-19 : L1-14 en deux parties) | L1-13 | Pause / remise en ligne / vendu fonctionnent via fonctions SQL ; une annonce `suspended` est en lecture seule pour le vendeur (test) |
| L1-14b | Modification d'une annonce envoyée, en ligne ou en pause depuis sa fiche (caractéristiques, photos, prix, titre, description), qui la laisse en ligne (8.3) | L1-14a | Une annonce en ligne modifiée reste en ligne ; une annonce suspendue ne se modifie pas (test) |
| L1-36 | Pages légales : CGU et mentions légales reprises de la V1, confidentialité, CGV, cookies et mention IA en « En cours de rédaction » (`TODO(client)`, Q10), liens en pied de page | L1-01 | Toutes les pages accessibles depuis le pied de page, adresse légale affichée |
| L1-37 | Bandeau de consentement (Accepter / Refuser / Personnaliser), Google Consent Mode : GA4 et GTM ne déposent aucun cookie avant consentement ; choix mémorisé 6 mois, modifiable depuis le pied de page (Q23) | L1-01 | Aucun cookie `_ga` avant consentement (test E2E) ; refus respecté |

### Semaine 3 : recherche, annonce, back office minimum

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L1-15 | Fonction `search_listings`, index, schéma `SearchFilters`, page `/acheter` liste + filtres + tri + URL | L1-04 | Filtres combinés corrects sur le seed, URL partageable |
| L1-16 | Carte Google Maps (marqueurs prix, synchronisation liste/carte, localisation de l'annonce et Street View ; regroupement et recherche dans la zone en L1-16b) | L1-15 | Mobile et desktop conformes à `docs/DESIGN.md` (8, 12.5, 12.6) |
| L1-17 | Page annonce complète (galerie photo, KeyFigures, KeyFacts, carte approximative, barre d'action), métadonnées, JSON-LD, OG image, compteur de vues | L1-15 | Lighthouse objectifs atteints, validation Rich Results OK |
| L1-18 | Favoris | L1-17 | Ajout / retrait, liste dans l'espace acquéreur |
| L1-19 | Back office v0 : `/admin/annonces` + détail, valider / refuser avec motif / suspendre (`listing_suspend`, motif obligatoire) / remettre en ligne, audit, emails | L1-14a | Parcours vendeur → admin → publication de bout en bout ; le vendeur ne peut pas lever une suspension (test RLS) |
| L1-20 | Sitemap et robots (pages SEO par ville reportées en V3) | L1-17 | Sitemap valide, robots bloque hors prod |
| L1-41 | Accueil en V2 (section 8.1, décision du 2026-10-19) : hero sur `BrandPanel` avec « Je vends » (→ `/estimer`) et « J'achète » (→ `/acheter`), « Les derniers biens » (3 `PropertyCard` `tile`, masqué sous 3), sections de la V1 en composants Façade, formulaire de contact, en-tête mobile avec menu, pages du site dans le pied de page | L1-17 | Les deux entrées et les derniers biens sur `/`, en mobile et en desktop ; formulaire de contact au même contrat que la V1 (E2E de L1-01) ; ancres V1 conservées ; aucune violation d'accessibilité sérieuse |
| L1-42 | `/concept`, `/tarifs`, `/faq` en V2 (décision du 2026-10-19) : mêmes textes et ancres, formules de `/tarifs` lues dans `plans`, FAQ dépliable | L1-41 | Les trois pages sans HTML V1, en mobile et en desktop ; formulaires au même contrat que la V1 |
| L1-43 | `/investir`, `/qui-sommes-nous` en V2, mentions légales et CGU dans `LegalPage`, `/estimer` dans l'en-tête et le pied V2 ; retrait de `SiteLayout`, du menu et du pied V1, de `HtmlPage` et des HTML V1 (décision du 2026-10-19) | L1-42 | Plus aucune page V1 hors moteur de l'estimateur ; formulaire investir au même contrat que la V1 |
| L1-44 | Estimateur re-stylé (`docs/DESIGN.md` 13.1, décision du 2026-10-19) : wizard et tableau de résultat en Archivo, tokens et rayons « Façade », dans la portée `FacadeRoot` ; aucune modification de logique ni de texte (emojis et flèches de la V1 retirés, DESIGN 1 : `DECISIONS.md`, 2026-10-19) | L1-43 | Les tests de non-régression de `estimation.ts` passent à l'identique ; plus de police V1 chargée sur le site ; aucune violation d'accessibilité sérieuse sur `/estimer`, en mobile et en desktop |
| L1-45 | Finitions de l'accueil et du site (décision de Younes du 2026-10-20) : mots mis en valeur des titres V1 en bleu, titres de section à 40 px, mouvement des pages publiques (`docs/DESIGN.md` 9 : entrée du hero, montée des sections, survols), « Qui sommes-nous » et « Contact » dans la `TopNav` et le menu, page `/contact` | L1-43 | Rien de caché sans JavaScript ni avec `prefers-reduced-motion` ; barre haute sans chevauchement à 768, 1 024 et 1 280 px ; `/contact` au même contrat que le formulaire de l'accueil |
| L1-47 | Sections sombres de l'accueil (décision de Younes du 2026-10-20) : « Ce que vous obtenez » sur aplat navy avec la courbe de la V1, l'aperçu de l'espace vendeur (« Ma vente » de la V2) avec des données d'exemple | L1-45 | Aplat navy, contrastes AA ; l'aperçu est une image nommée par ce qu'elle montre, étiquetée « Exemple » et légendée, sans contrôle ; courbe à partir de 1 024 px, ligne verticale en dessous |
| L1-48 | Section Tarifs de l'accueil en bleu foncé, prix en grand (décision de Younes du 2026-10-20) | L1-47 | Aplat navy, contrastes AA ; prix lus dans `plans`, en 36 px, alignés d'une carte à l'autre ; bouton vers `/tarifs` |
| L1-46 | Photos de biens (DESIGN 7.2), première partie : photo du hero de l'accueil et photos des maisons du seed fournies par Younes (`supabase/seed/photos/`, déposées par `db:seed` avec les comptes de seed), « Les derniers biens » avec photo d'abord (`DECISIONS.md` 2026-10-20) | L1-45 | Accueil avec photos en mobile et en desktop ; trois maisons du seed avec leur photo, jamais sous le minimum de L1-12 ; ni photo d'annonce réelle ni filigrane ; aucune clé de service pour le seed ; aucune photo aux droits non confirmés en production |
| L1-49 | Accueil dans la direction de la V1, design et parcours (décision de Younes du 2026-10-23) : hero de la V1 (badge, promesses à pictogrammes, photo à la courbe de la V1, carte « Exemple » calculée par le moteur), « Où en êtes-vous » juste après en cartes numérotées, surtitres et titres centrés, étapes numérotées, comparatif en tableau, questions dépliables, formules en cartes sombres, formulaire en carte, dernier appel de la V1 ; « Les derniers biens » après l'espace vendeur | L1-48 | « Voir ma valorisation » sur le premier écran à 390 px ; aucun chiffre non sourcé, rien qui rattache le chiffre de l'exemple aux ventes du secteur ; texte blanc à 4,5:1 au moins sur les dégradés ; aucune violation d'accessibilité sérieuse en mobile et en desktop ; autres pages publiques inchangées, sauf `/contact` qui reprend la section Contact de l'accueil |
| L1-50 | Direction de la V1 sur les autres pages publiques (« oui » de Younes du 2026-10-23) : `/concept`, `/tarifs`, `/faq`, `/investir` et `/qui-sommes-nous` deviennent des « pages vitrines » comme l'accueil (DESIGN 1 et 13.1) : heros de la V1 (`ShowcaseHero`), surtitres et têtes de section, cartes, numérotations, frise et feuille de route de la V1, `/tarifs` et `/faq` sur navy, photo de Cédric dans le hero de `/qui-sommes-nous`, dernier appel de la V1 ; chiffres sans source et projections toujours retirés (Q53) | L1-49 | Les mêmes composants que l'accueil (`look="showcase"`, `cta`, `ShowcaseHero`, `FaqList`, `CtaPanel`) ; textes de la V1 repris mot pour mot ; contrastes AA ; aucune page publique dans deux directions à la fois |
| L1-51 | Sous-menu « Qui sommes-nous » (demande de Younes du 2026-10-24) : « Leenkey et son fondateur » (`/qui-sommes-nous`) et « Investir dans Leenkey » (`/investir`, avec la vision) sous « Qui sommes-nous », dans la barre haute et le menu mobile ; « Découvrir notre vision » mène à la vision de `/investir` | L1-45 | Ouverture au survol, au clic et au clavier, fermeture par Échap, clic ailleurs, sortie du focus ou du pointeur ; groupe courant sur ses deux pages ; axe sans violation sérieuse panneau ouvert ; chaque page une fois dans le menu mobile ; pied de page inchangé |
| L1-46b | Photos des autres biens du seed (appartements, terrain, meulière, maison sur sous-sol, biens en attente), libres de droits (Unsplash, DESIGN 7.2, `DECISIONS.md` 2026-10-25) | L1-46 | Chaque bien publié du seed a sa photo ; une photo par bien ; aucune photo d'annonce réelle |
| L1-35 | `listing_revisions` simplifié : trigger sur les champs prix, titre, description d'une annonce publiée, et ajout ou retrait d'une photo (8.3, `DECISIONS.md` 2026-10-19), historique chronologique côté vendeur et admin, notification `listing.revised` à l'admin | L1-14b | Changement de prix tracé avec ancienne et nouvelle valeur |

### Semaine 4 : messagerie, notifications, dashboard

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L1-21 | Messagerie : création de conversation depuis l'annonce, liste, fil, Realtime, lu / non lu, signalement, limites anti-abus | L1-17 | Deux navigateurs échangent en temps réel |
| L1-22 | Notifications : `notify()`, table, cloche Realtime, préférences, cron d'envoi groupé, emails React Email (gabarit + messages + annonce) | L1-21 | Regroupement des emails vérifié |
| L1-23 | Moteur d'étapes : `emitEvent`, bascule de modèle, `getNextAction`, branchement sur les événements existants | L1-06, L1-14 | Les tâches se cochent automatiquement sur le parcours E2E 1 |
| L1-24 | Dashboard vendeur complet (`SellerHeader`, StepProgress, NextActionCard, StatTile, TaskList, conversations) | L1-23 | Conforme à `docs/DESIGN.md` 12.3 |
| L1-25 | Espace acquéreur v1 (accueil, profil projet et financement déclaratif, `FinancingBadge` côté vendeur) | L1-21 | Le vendeur voit le statut, jamais les montants (test) |
| L1-38 | Sécurité transverse : en-têtes (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) dans `next.config.ts`, `lib/rate-limit.ts` sur table Postgres (inscription, connexion, contact, messages, assistant) | L1-21 | En-têtes présents (test), 429 au-delà des seuils (test) |
| L1-39 | Page `/compte` : informations personnelles, changement d'e-mail avec confirmation, mot de passe, préférences de notification, rôles (« Je vends » / « J'achète ») | L1-22 | Changement d'e-mail confirmé par lien ; préférences respectées par `notify()` |
| L1-27 | Embeddings (Edge Function `embed`), import KB, `search_knowledge` | L1-05 | Recherche test pertinente sur les fiches de `faq-cedric-v2.md` |

### Semaine 5 : paiement, assistant, back office → livraison lot 1

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L1-26 | Stripe : `startCheckout`, webhook idempotent, upgrade, écran de confirmation, page formule | L1-23 | E2E 3 vert avec Stripe CLI |
| L1-40 | Vente conforme des formules (décision du 2026-10-15, section 11) : récapitulatif avant paiement, cases non précochées (CGU + CGV, démarrage immédiat), bouton « Commander et payer … € TTC », `plan_snapshot` et `legal_acceptances` à la commande, e-mail récapitulatif avec fiche formule, CGV et formulaire de rétractation, bouton « Renoncer au contrat » pendant 14 jours avec accusé de réception, premier contact du conseiller au 15e jour sans démarrage immédiat, retour en Autonomie à l'échéance (cron) et rappel 30 jours avant | L1-26, L1-22 | Commande, rétractation et échéance testées en E2E (Stripe test) ; aucune case précochée |
| L1-28 | Assistant : route de streaming, outils vendeur, confirmation, quotas, journalisation, panneau desktop ouvert par `AssistantFab` + page mobile | L1-27 | Modification de description via assistant avec confirmation |
| L1-29 | Suggestion de réponse en messagerie + rédaction de description | L1-28 | `AssistantSuggestion` conforme, `ai_suggested` enregistré |
| L1-30 | Back office complet lot 1 : tableau de bord + résumé du jour, utilisateurs, dossiers, signalements, pré-analyse des annonces, `/admin/assistant` (lecture + import) | L1-19, L1-28 | Cédric peut traiter une journée type sans accès base |
| L1-31 | Passage à l'humain (`create_case`) côté vendeur, via la fonction SQL `create_case` (`security definer`) | L1-28, L1-30 | Dossier créé avec résumé, notification admin ; aucun import du client service role dans `core/ai/` (test) |
| L1-33 | `plan_entitlements`, `hasEntitlement`, contenu des formules dans `plans`, page formules avec tableau comparatif | L1-26 | Aucun test de droit ne compare un nom de formule ; un vendeur Autonomie va jusqu'à la publication sans blocage |
| L1-34 | Conversation conseiller, version simple : `kind = 'advisor'` sur la messagerie existante (mêmes écrans, mêmes composants), créée au webhook de paiement, épinglée en tête de liste côté vendeur, vue admin `/admin/messages` (liste filtrée), outil IA `contact_advisor` | L1-21, L1-26 | Après paiement test, le vendeur et l'admin échangent en temps réel |
| L1-65 | DPE exigé pour l'envoi en validation (Q47, Q67 tranchées par Cédric le 2026-11-09) : exemption et son motif, date, fourchette des dépenses et année des prix ; mentions réglementaires et lien Géorisques sur la page annonce | L1-13, L1-60 | Un brouillon s'enregistre sans DPE ; l'envoi et la publication sont refusés sans DPE valable (RLS : `rls_dpe_publication.sql`) ; la page annonce montre les mentions |
| L1-66 | DPE repris du registre de l'ADEME par son numéro (réponses de Cédric du 2026-11-10 à Q77) : numéro, consommation, émissions ; DPE tertiaire ; règles et motifs d'exemption en base ; « Non soumis au DPE (motif : …) » ; contrôle ADEME dans le back office | L1-65 | Le numéro d'un DPE remplit l'étape 2 ; une règle modifiée en base s'applique sans déploiement (RLS : `rls_dpe_registry_rules.sql`) ; ni la date ni le numéro du DPE ne sont publics |
| L1-32 | Recette interne lot 1 : E2E 1, 2, 3, 7 verts, Lighthouse, axe, revue RLS | tout L1 | Tag `v2.0.0-lot1`, déploiement staging, `docs/RECETTE.md` à jour avec comptes et scénarios |

### Semaines 6 et 7 : lot 2

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L2-01 | Migration `offers` (enums `acquisition_mode`, `financing_mode`, `financing_progress`, référence, version, photographies) + fonctions de transition + trigger de gel + RLS + tests | L1-32 | Tests verts |
| L2-02 | Table `financing_documents` (+ FK depuis `buyer_profiles` et `offers`) + RLS + tests, dépôt du justificatif (type, date, fichier, bucket `documents`), contrôle admin « Marquer comme vérifié » (fonction `financing_document_check`), `FinancingBadge` et mention obligatoire | L2-01 | Statuts `document_provided` et `document_checked` fonctionnels ; aucun texte « validé » dans l'interface (test de recherche dans `lib/i18n/fr.ts`) |
| L2-03 | Formulaire d'offre en 7 étapes (acquéreur et co-acquéreurs, bien prérempli, prix en lettres, financement, conditions, validité, déclarations), relecture, envoi, trigger de gel, PDF | L2-01 | PDF conforme au modèle de Cédric ; une mise à jour du contenu d'une offre envoyée échoue en base (test) ; aucun « financement validé » dans le PDF |
| L2-04 | Synthèse et « Analyse Leenkey » par gabarits (sans IA), carte vendeur, écran d'acceptation intermédiaire, masquage des données personnelles avant acceptation, page offre vendeur, historique et journal, actions accepter / refuser, retrait acquéreur en trois états, offre de remplacement, saisie avant-contrat et délai, expiration, déclencheurs `offer_received` et `offer_accepted` | L2-03 | E2E 4 vert ; le bouton de retrait disparaît après acceptation |
| L2-05 | Résumé de l'annonce par l'assistant (page annonce) | L1-28 | Régénéré à chaque modification |
| L2-06 | Assistant acquéreur : `search_listings`, `get_listing_public`, `prefill_offer`, `create_case` | L2-04 | Recherche en langage naturel → filtres corrects sur 10 requêtes de test |
| L2-07 | Outil vendeur `summarize_offer`, `summarize_contacts` ; back office offres | L2-04 | — |
| L2-09 | Déclencheurs de montée en gamme : `upgrade_prompts`, `getUpgradePrompt`, `UpgradePrompt`, déclencheurs `valuation_done`, `listing_ready`, `low_contacts`, `contacts_no_visit`, `offer_received`, `offer_accepted` (seuils Q2) | L1-33, L2-04 | Un déclencheur masqué ne réapparaît pas ; aucun déclencheur ne bloque une action (test) |
| L2-10 | RGPD : export JSON des données du compte et suppression depuis `/compte`, cron `anonymize-deleted` | L1-09 | L'export contient profil, biens, messages, offres ; un compte supprimé est anonymisé au bout de 30 jours (test sur date simulée) |
| L2-08 | Recette lot 2 | tout L2 | Tag `v2.0.0-lot2` |

### Semaines 8 et 9 : lot 3

| ID | Tâche | Dépend de | Accepté quand |
|---|---|---|---|
| L3-01 | Migrations visites, documents, partages, demandes d'accès, alertes + RLS + tests | L2-08 | Tests verts |
| L3-02 | Créneaux ponctuels (pas de séries), invitations avec jeton, réservation, `.ics`, annulation, adresse révélée, outil IA `propose_visit_slot` | L3-01 | E2E 5 vert ; `propose_visit_slot` n'écrit rien sans confirmation |
| L3-03 | Retours de visite (cron J+1 et formulaires) | L3-02 | — |
| L3-04 | Dossier de vente : checklist, dépôt, indicateur notaire, partage, demandes d'accès | L3-01 | — |
| L3-05 | Analyse IA des documents (extraction, prompts par type, JSON validé), affichage vendeur, publication des faits sur l'annonce, résumé acquéreur | L3-04 | E2E 6 vert sur les documents de test |
| L3-06 | Alertes : création, gestion, cron digest, biens similaires après vente, outil `create_alert` | L3-01 | Digest reçu en staging |
| L3-07 | `summarize_shared_documents`, tâches L3 dans le moteur d'étapes | L3-05 | — |
| L3-09 | Déclencheurs de montée en gamme du lot 3 : `visits_no_offer`, `file_incomplete` (seuils Q2) | L2-09, L3-04 | Déclencheurs affichés selon les seuils, masquables, jamais bloquants |
| L3-08 | Recette lot 3 | tout L3 | Tag `v2.0.0-lot3` |

### Semaine 10 : production

| ID | Tâche | Accepté quand |
|---|---|---|
| P-01 | Revue sécurité (RLS avec tous les comptes, en-têtes, rate limits, secrets, uploads) | Checklist `docs/SECURITE.md` cochée |
| P-02 | Performance et accessibilité finales | Objectifs section 20 atteints |
| P-03 | Sauvegarde GitHub Action + restauration testée sur un projet vide | Restauration réussie documentée |
| P-04 | Guide back office (`docs/GUIDE-BACK-OFFICE.md` + PDF) | Relu par Younes |
| P-05 | Répétition complète de la mise en prod sur staging ; livraison de la préprod validée par Cédric (18 décembre) | Procédure jouée de bout en bout sur staging, retour arrière documenté |
| P-05b | **Mise en ligne de la V2 le 25 novembre 2026** (décision du 2026-11-17 ; au plus tard le 30 novembre, décision du 2026-10-15), sur go de Younes : projet Supabase de production (compte de Leenkey, région Paris), migrations, seed des `plans`, `sale_steps` et de la base de connaissances uniquement (ni comptes ni données de démonstration), variables de production, Resend vérifié, identifiants des modèles IA vérifiés (dépréciations), Stripe live seulement si les CGV définitives et le médiateur sont en place (sinon les formules payantes restent non commandables) ; puis, dans le projet Vercel `leenkey-estimator-main` qui porte `leenkey.fr`, la branche de production passe de `main` à la branche de production de la V2. **Jamais de fusion ni de push dans `main`.** La branche de production est créée depuis le commit de livraison du lot 1 validé ; les corrections de recette y sont reportées par cherry-pick ; les lots 2 et 3 n'y arrivent qu'après validation en préprod | Site en ligne, parcours 1 testé en prod (parcours 3 avec un vrai paiement remboursé si Stripe live) ; retour arrière vers la V1 en remettant `main` comme branche de production |
| P-07 | Tag `v2.0.0`, `CHANGELOG.md` complet (P-06 jusqu'au 2026-11-12, voir `DECISIONS.md`) | — |

---

## 24. Contenus attendus du client et placeholders

État au 5 octobre 2026.

| Contenu | Statut | Utilisé par |
|---|---|---|
| Contenu des formules | **Reçu** (section 11 bis). Fiche contractuelle détaillée attendue (quantités, canaux, délais, exclusions, durée : Q30) | `plans`, page formules, `plan_snapshot` |
| Étapes de vente par formule | **Reçu** (section 9) | `sale_steps` |
| FAQ vendeur et acquéreur | **Reçu** (`supabase/seed/knowledge/faq-cedric-v2.md`) | `knowledge_base` |
| Décisions 1 à 9 | **Reçues** (`docs/DECISIONS.md`) | Toute la spec |
| Modèle d'offre et mention juridique | Reçu et précisé le 2026-10-05 (section 13). Validé par la notaire le 2026-10-08, sans modification (Q9 close) : textes définitifs | — |
| Mentions légales, CGU, CGV (rétractation, médiateur), confidentialité, cookies, mention IA, procédure de signalement | **Projet reçu le 2026-10-15** (dossier du 9 octobre, `docs/juridique/`), non publiable en l'état : relecture par l'avocat et versions définitives attendues avant le 27 novembre (Q34), médiateur à désigner (Q32). **Bloquant pour la prod** | Pages légales (page « En cours de rédaction » en staging), récapitulatif de commande, e-mail récapitulatif |
| Adresse légale et coordonnées | Présente sur le site V1 (mentions légales : 36 rue Pierre Brossolette, 91360 Épinay-sur-Orge), à confirmer par Cédric | Emails, pages légales |
| Biens et documents de test | Non reçu | Seed (en attendant : biens fictifs dans la zone de lancement) |
| Précisions en attente (Q1 à Q10, Q15) | Envoyées, valeurs provisoires utilisées | Voir `docs/DECISIONS.md` |

Chaque placeholder est tracé dans `docs/DECISIONS.md` et remplacé dès réception.

## 25. Hors périmètre (ne pas implémenter)

À noter dans `docs/BACKLOG-V3.md` si demandé :

- Diffusion sur les portails externes (choix stratégique : exclusivité Leenkey).
- Signature électronique (option Yousign chiffrée à part).
- Contre-offre structurée (la contre-proposition passe par la messagerie en V2).
- ~~Application mobile native.~~ Incluse aux livrables le 2026-11-13 (décision de Younes, `DECISIONS.md`) ; forme décidée le 2026-11-29 : le site dans une coque avec des fonctions natives (section 3, « Application mobile » ; APP-01), coque Expo depuis le 2026-12-25. Une application entièrement native reste hors périmètre.
- Édition de la base de connaissances depuis le back office.
- Services additionnels vendus à l'unité, portail client Stripe, abonnements.
- Multi-langue.
- Import depuis un logiciel métier.
- Suppression automatique des données des ventes conclues après 12 mois.
- Connexion Google / Apple.
- Tableau de bord statistique avancé pour l'admin (au-delà des tuiles de la section 17).
- Pages SEO par ville `/acheter/[ville]` (reportées en V3 ; L1-20 ne garde que le sitemap et les robots).
- Bouton « Expliquer cette offre » côté vendeur (reporté en V3 le 2026-10-05 ; en V2 le vendeur interroge l'assistant).
- Séries de créneaux de visite (en V2 : créneaux ponctuels uniquement).
