# CHANGELOG

Format : une entrée par PR fusionnée dans `v2`, la plus récente en haut. Les versions taguées regroupent les entrées d'un lot.

## [Non publié]

<!-- Modèle :
### YYYY-MM-DD · L1-03 · PR #12
- Ajouté : …
- Modifié : …
- Corrigé : …
- Migration : 20261012_profiles.sql
-->

### 2026-12-10 · IA par formule, quotas, budget (DECISIONS.md 2026-12-10, Cédric et Younes)
- Ajouté : droit `ai_extended` (« Assistant étendu ») pour Accompagné et Sérénité (`plan_feature`, seed `01_plans.sql`, migration). Sans lui (Autonomie), chaque document déposé reçoit une lecture rapide par `MODELS.quick` (`claude-haiku-5-5`, `AI_MODEL_QUICK`, prompt `document-analysis/quick.md`, 3 premières pages ou 8 000 caractères de texte) : type, date, fin de validité, qualité, rien d'autre (`lib/validations/document-quick-read.ts`) ; la liste des pièces, « À actualiser » et le contrôle du DDT la lisent. `documents.analysis_level` (`quick` / `full`, `full` pour tout document déposé avant), décidé par la file (`document_analysis_claim`). Montée en gamme : les lectures rapides sont reprises automatiquement pour leur analyse complète.
- Ajouté : sur l'onglet « Documents » d'un bien sans `ai_extended`, la lecture rapide sous chaque document et, une fois, un exemple d'analyse complète d'un DPE fictif étiqueté « Exemple », en partie flouté, avec « Analyse complète incluse avec Accompagné et Sérénité » et « Choisir une formule ».
- Modifié : l'assistant d'un acquéreur ne répond à partir des documents partagés que pour un bien qui a `ai_extended` (SQL `shared_document_answers`) ; sinon il dit qu'il ne peut pas les lire (`shared_document_answers_withheld`), sans parler de formule. Les résumés de `/acquereur/documents` sont ceux d'une analyse complète.
- Modifié : quota du vendeur sans bien payant 10 messages par jour (au lieu de 30) ; 100 et 20 inchangés.
- Ajouté : budget mensuel du modèle, tâche `/api/cron/ai-budget` (pg_cron `47 6 * * *`) qui estime le mois depuis les tokens de `ai_messages` (prix par modèle dans `core/ai/models.ts`, Haiku ajouté, modèle inconnu au prix le plus élevé, `core/ai/budget.ts`) et écrit à toute l'équipe à 50 $, 80 $ et 100 $, une fois par mois (`ai_budget_alerts`) ; « Budget du mois » dans `/admin/assistant` (onglet Consommation).
- Ajouté : `npm run ai:compare-docs` (`scripts/ai-compare-document-models.ts`, hors CI, staging seulement) : 10 documents de la préprod analysés par `claude-sonnet-5-5`, comparés à l'analyse enregistrée, avec le coût.
- Migrations : `20261212120000_ai_extended_feature.sql` (valeur d'enum), `20261212120100_ai_plans_budget.sql` (droits, colonne, fonctions de la file et des acquéreurs remplacées, `ai_month_usage`, nouvelle table `ai_budget_alerts` avec ses politiques RLS ; aucune politique existante modifiée).
- Tests : `supabase/tests/rls_ai_plans_budget.sql`, `rls_shared_document_answers.sql` (biens sous Sérénité), `tests/unit/ai/plans-budget.test.ts`, `assistant.test.ts` (quotas), `sale-file/document-analysis.test.ts` ; specs E2E `document-analysis-live` (Autonomie : lecture rapide et « Exemple » sur LK-0002, analyse complète sur LK-0001) et `admin-assistant-live` (budget du mois).

### 2026-12-10 · Dossier notaire : envoi au notaire par lien sécurisé (Cédric et Younes)
- Ajouté : bloc « Envoyer le dossier à votre notaire » dans l'onglet « Documents » (toutes les formules, `NotaryTransmissionCard`) : choix des pièces dans la boîte de dialogue du partage sélectif (`ShareDialog`, nouvelles options `initialIds` et `noneChosen`), confirmation avec le destinataire et la liste des pièces, envoi ; sans notaire enregistré, invitation à l'indiquer ; liste des envois avec « Ouvert par l'étude le … », « Couper l'accès » et « Renvoyer ».
- Ajouté : formule avec le droit `notary_coordination` (Sérénité) : « Faire vérifier par l'équipe », section « Dossier pour le notaire » sur la page de l'annonce du back office (« Dossier vérifié », « Pièce manquante » avec note, dans `audit_log`), ligne « Dossier notaire à vérifier » dans « À traiter » ; envoi seulement une fois vérifié. Notifications `notary.review_requested`, `notary.sent` (équipe, application et email groupé, jamais le lien), `notary.checked`, `notary.missing_piece` (vendeur).
- Ajouté : page publique `/notaire/[jeton]` (sans compte, `noindex`, sans cache ni référent, sans mesure d'audience ni bandeau de cookies) : pièces à télécharger une à une (`/notaire/[jeton]/piece/[id]`) ou en ZIP jusqu'à 100 Mo (`/notaire/[jeton]/zip`, `fflate` 0.8.3, en flux), limitée par adresse (compartiment `notary`) ; lien coupé ou expiré : « Ce lien n'est plus valable. ».
- Ajouté : email au notaire `emails/notary-file.tsx` (« Dossier de vente — {adresse} », réponse vers contact@leenkey.fr, lien valable 30 jours ; pied sans lien de préférences, option `preferences` d'`EmailLayout`).
- Sécurité : la clé de service lit les fichiers d'un lien dans le seul module `leenkey/sale-file/notary-files.ts`, après vérification du jeton par la base avec le client anonyme (exception documentée dans CLAUDE.md sections 7 et 14 et dans `eslint.config.js`). Jeton de 32 octets tiré en base, seul son sha256 est stocké.
- Migration : `20261212110000_notary_transmissions.sql` (tables `notary_transmissions`, `notary_transmission_openings` et leurs RLS, fonctions `security definer`, `rate_limit_hit` avec le compartiment `notary`). Aucune politique existante modifiée.
- Tests : `supabase/tests/rls_notary_transmissions.sql` (73 tests pgTAP), `tests/unit/sale-file/notary-transmission.test.ts`, spec E2E `notary-transmission-live` (projet « seed-mutations », LK-0006 et LK-0008).

### 2026-12-10 · Audit UX : propositions retenues par Cédric (a à h)
- Modifié : back office, tableau des annonces : « Vendeur » et « Reçue » sous le titre du bien en dessous de 1 280 px (P-01) ; `DataTableHeader` accepte une classe par colonne.
- Modifié : le cœur d'une annonce dit « Ajouter aux favoris » ou « Retirer des favoris », partout, à la place d'« Enregistrer » (P-02 (b)).
- Modifié : tâche de prix des formules Accompagné et Sérénité : « Définir mon prix de mise en vente », puis « Prix de mise en vente fixé par le vendeur » une fois faite (P-04, mots de Cédric).
- Modifié : « Ma vente », introduction d'une phrase et « En savoir plus » (`LearnMore`, nouveau composant) dans Documents ; diagnostics manquants en liste dans Visites (P-05 ; `InlineAlert` reçoit `details`).
- Modifié : conversation côté vendeur, mention sur les justificatifs repliée une fois sous l'en-tête, sous-titre sur deux lignes à 390 px (P-08) ; barre d'action de l'annonce sur téléphone, « Visite » et « Offre » sous les icônes (P-09) ; accueil acquéreur, un seul bouton principal (P-10).
- Corrigé : espace insécable avant « : ; ! ? » et dans « » dans environ mille textes (interface, emails, pages légales), `DESIGN.md` 3.3 (P-06).
- Migration : `20261212100000_sale_task_done_title.sql` (colonne `sale_step_tasks.done_title`, mise à jour de la tâche `price_strategy`) ; aucune politique RLS modifiée ; `types/database.ts` à régénérer pour confirmation (`npm run db:types`).
- Tests : `tests/unit/i18n-typography.test.ts`, `tests/unit/steps/progress.test.ts` ; attentes unitaires et E2E mises à jour (`favorites`, `visits-live`, `buyer-space`, expressions régulières des specs en `\s`).

### 2026-12-10 · « Mes données » lisibles (décision de Younes)
- Ajouté : page « Mes données » (`/compte/donnees`) : tout ce que renvoie `account_export`, lu avec la session (`accountData`, `leenkey/account/queries.ts`), en français et par rubrique (Identité et compte, Vente, Achat, Échanges, Assistant, Technique), dates à l'heure de Paris, montants en euros, libellés existants du site (types de bien, statuts d'annonce et d'offre, documents, financement…), jamais d'identifiant ni de chemin de stockage ; conversations, messages de l'assistant et notifications repliés (`<details>`) ; rubriques vides sur une ligne (« Rien dans : … »). Correspondance clés → rubriques dans `leenkey/account/data-view.ts` (une clé ajoutée plus tard à l'export s'affiche dans « Technique »).
- Ajouté : « Enregistrer en PDF » (`PrintButton`, seule action principale) et mise en page d'impression dans `app/globals.css` (A4, une page par rubrique, sans navigation, colonne, barre du bas ni assistant, listes dépliées) ; le fichier JSON en lien discret au bas de la page, masqué à l'impression (route `/compte/export` inchangée).
- Modifié : « Mon compte », l'entrée « Mes données » (« Les voir ou les enregistrer en PDF ») mène à la page ; la suppression du compte renvoie à « Voir mes données ». Aucune migration, aucune politique RLS modifiée.
- Tests : `tests/unit/account/data-view.test.ts` (toute clé de la dernière définition d'`account_export` a sa rubrique, dates, montants, libellés) ; specs E2E `account` (seller_a, 390 et 1 280 px, axe) et `account-deletion-live`.

### 2026-12-10 · L'assistant devient un onglet des barres du bas (décision de Younes)
- Modifié : sous 768 px, onglets sans session « Chercher, Assistant, Vendre, Messages, Compte » (« Assistant » remplace « Favoris ») ; vendeur « Mon espace, Acheter, Assistant, Messages, Compte » (l'onglet vers `/assistant`, sur le bien de « Ma vente » affiché) ; acquéreur connecté « Mon espace, Chercher, Visites, Assistant, Messages » ; back office inchangé. Un compte sans espace vendeur ni acquéreur garde « Compte ».
- Modifié : l'onglet « Assistant » d'un visiteur ouvre le panneau de l'assistant du site (`NavItem.dialog`, `requestDialog` / `useDialogRequest` de `components/shared/dialog-request.ts`, le focus rendu à l'onglet), sur toutes les pages publiques avec onglets et la recherche ; le bouton rond flottant disparaît des téléphones (il couvrait la flèche de « Valoriser mon bien gratuitement » à 390 px) ; « Une question ? » reste à partir de 768 px sur les pages qui le proposaient.
- Modifié : « Mon compte » (`SpaceAccountLink`) dans l'en-tête des pages de l'espace acquéreur sur téléphone, à gauche de la cloche, et à la fin des commandes de la recherche, là où la barre n'a pas « Compte » ; l'icône de l'assistant quitte les en-têtes (`AssistantHeaderLink` supprimé). Catalogue `/design` : la barre sans session en plus.
- Tests : `tests/unit/navigation/navigation.test.ts` ; specs E2E `navigation` (onglet « Assistant » de l'accueil à 390 px, Échap et focus, pas de bouton flottant ; « Mon compte » sur les pages de l'acquéreur), `visitor-assistant`, `assistant`, `buyer-space`.

### 2026-12-10 · « Supprimer la conversation » pour soi (DECISIONS.md 2026-12-09)
- Ajouté : « Supprimer la conversation » dans le menu d'une conversation avec un acquéreur ou un vendeur (jamais celle du conseiller), avec confirmation (« Supprimer cette conversation ? ») ; retour à `/messages` avec « La conversation est supprimée de vos messages. ». La conversation quitte la seule liste de celui qui la supprime, comptée comme lue (pastille et notifications) ; l'autre partie et l'équipe Leenkey la gardent avec tous ses messages ; elle revient dès qu'un nouveau message arrive.
- Ajouté : action `hideConversation` (`leenkey/messaging/actions.ts`), table `conversation_hides` et fonction `conversation_hide` ; `conversation_summaries` laisse de côté une conversation cachée sans message plus récent (listes, tableaux de bord, contacts d'un bien).
- Migration : `20261211100000_conversation_hide.sql` (nouvelle table avec ses politiques RLS ; aucune politique existante modifiée).
- Tests : `supabase/tests/rls_conversation_hide.sql`, `tests/unit/messaging/actions.test.ts` ; spec E2E `conversation-hide-live` (projet « seed-mutations », LK-0009 et buyer_c).

### 2026-12-09 · Textes de /tarifs et de l'accueil (audit UX, P-07)
- Modifié : `/tarifs` sans surtitre « Freemium » ; « Mon économie face à une agence » et « −… face à une agence » à la place de « vs agence » ; accueil, première étape « Valorisez » à la place de « Estimez ». Accord de Cédric du 2026-12-09 (`DECISIONS.md`).
- Tests : `tests/unit/site/home.test.ts`, `pages-v1.test.ts` ; specs E2E `home`, `site-pages`.

### 2026-12-09 · Retours de Cédric sur les espaces (audit UX, avenant n° 2)
- Modifié : « Cockpit » disparaît : « Mon espace vendeur » et « Mon espace acquéreur » dans le menu du compte, le menu mobile, la colonne de l'espace (« Vue d'ensemble »), le titre et l'onglet de l'accueil acquéreur, Mon compte, les retours et l'email d'annonce suspendue ; « Mon espace » premier onglet de la barre du bas (remplace « Mes ventes »), toujours vers un espace que le compte a.
- Ajouté : page « Mes visites » de l'acquéreur (`/acquereur/visites`), dans la colonne et les onglets (« Mon espace, Chercher, Visites, Messages, Compte ») ; sélecteur des espaces (`SpaceSwitcher`) dans la colonne, le menu du compte et, sous 768 px, un bandeau pour un compte qui vend et achète ; « Je vends aussi » / « J'achète aussi » vers « Mes espaces » de Mon compte.
- Modifié : la colonne de l'espace reste sur `/messages` et une conversation à partir de 1 280 px (`spaceSidebarFrom`).
- Ajouté : partage sélectif des documents (`ShareDialog`, `leenkey/sale-file/share-selection.ts`) : cases par document et par catégorie, « Déjà partagé », « Tout le dossier » et « Les diagnostics », confirmation ; « Accorder » une demande d'accès passe par le même choix (`answerAccessRequest` + `documentIds`, `p_documents` de `document_access_answer`) ; liste dépliable de ce que lit chaque acquéreur avec « Retirer le partage ». Aucune migration, aucune politique RLS modifiée.
- Tests : `tests/unit/navigation/navigation.test.ts`, `tests/unit/sale-file/share-selection.test.ts` ; specs E2E `navigation`, `buyer-space`, `account-live`, `auth-journey`, `property-sheet`, `seller-space-live`, `sale-file-live`, `ddt-live`, `document-analysis-live`, `shared-documents-answers-live`.

### 2026-12-09 · Fiche technique sur une page, logo ; en-tête des e-mails (retours de Cédric)
- Modifié : fiche technique d'une visite (PDF) sur une seule page A4 (mise en page compacte, caractéristiques en deux colonnes, mentions réglementaires conservées), logo Leenkey en tête, ligne « Référence » retirée de « 1. Le bien » (déjà en tête). Le PDF de l'offre porte aussi le logo (en-tête commun).
- Modifié : en-tête des e-mails au dégradé de la marque `#2563EB` → `#7C3AED` (fond plein `#2563EB` et `bgcolor` pour Outlook), logo blanc sur fond transparent (`npm run email:logo`) ; mêmes changements dans les modèles de `supabase/templates/`, à recoller dans Supabase (préprod, puis prod au lancement).
- Ajouté : `public/brand/logo-pdf.png` (`npm run pdf:logo`), déclaré dans `PDF_FILES` (`next.config.ts`) pour les routes qui dessinent un PDF.
- Corrigé : le pied de page des PDF (référence, version, « Page n sur N ») n'était jamais dessiné.

### 2026-12-09 · Audit UX et corrections (avenant n° 2)
- Ajouté : `docs/AUDIT-UX-2026-12.md`, revue de 76 écrans à 390 et 1 280 px (axe sans violation sérieuse, aucun défilement horizontal) : 24 constats avec gravité et statut, 10 propositions pour Cédric (Q109).
- Corrigé : back office, le tableau des annonces tient dans l'écran à 1 280 px (« Pré-analyse » et « Valider et publier » étaient hors cadre) ; « Investissement » ne déborde plus à 390 px (`SegmentedPicker` : une option jamais plus étroite que son mot le plus long) ; champs de fichier au style de la charte (`Input`, pièces du dossier, justificatif, pièce d'identité) ; « Message reçu le 18 nov. » au lieu de « Message reçu 18 nov.. ».
- Modifié : vocabulaire harmonisé : « Votre dossier acquéreur » (au lieu de « Votre dossier de financement »), « Retour à mon espace vendeur » et « Mon espace vendeur » (Mon compte) là où le lien mène à `/vendeur`, « Mon espace » comme retour du projet d'achat, « 5 tâches sur 6 faites » sur les étapes ; titres d'onglet de 13 pages complétés ; rubrique Documents, la réserve sur la liste passe en fin de page ; espace insécable devant les deux-points de l'adresse.
- Tests : `tests/unit/properties/dashboard.test.ts` ; specs E2E `buyer-space.spec.ts` et `property-creation.spec.ts` (libellés des liens de retour).

### 2026-12-09 · Description du bien dans les e-mails
- Ajouté : `leenkey/properties/property-line.ts` : la ligne d'un bien, « Appartement · 3 pièces · Épinay-sur-Orge » (« Terrain · 650 m² · ville », « Autre bien · 120 m² · ville »), et sa lecture en une requête pour un lot d'e-mails (biens supprimés exclus, ville seulement si elle ne peut pas devenir un lien).
- Modifié : les e-mails qui parlent d'un bien l'affichent dans leurs faits clés (« Bien »), le titre de l'annonce ou la référence en dessous : offres, visites, documents, nouveaux messages, fin de formule, mise en conformité et modification par l'équipe, annonce reçue, à valider et décision, souscription, rétractation, remboursement, achat pour l'équipe ; la sélection des alertes en tête de chaque annonce. Sans ligne, l'e-mail est celui d'avant. Lecture une fois par passage dans `send-emails.ts` (`readEmailProperties`, `email-catalog.ts`) ; aucune fonction SQL ni migration changée ; sujets et mentions légales inchangés.
- Tests : `tests/unit/properties/property-line.test.ts`, `tests/unit/notifications/email-properties.test.ts` (lecture unique, correspondance par type, repli), `email-layout.test.ts` et `refund-emails.test.ts` mis à jour (ligne et référence dans les faits clés).

### 2026-12-10 · Audit de sécurité et actions de protection (avenant n° 2)
- Ajouté : `docs/SECURITE.md`, section « Audit du 2026-12-10 » : contrôles, 14 constats (gravité, statut), actions de Younes (dont la rotation du `CRON_SECRET` de la préprod).
- Corrigé : le fichier d'une pièce d'identité n'est plus lisible par l'équipe par l'API de stockage sans sa ligne `identity.opened` des 10 dernières minutes (S-01) ; `/api/send-report` et `/api/contact` n'attachent qu'un PDF sous un nom nettoyé (S-02) ; code INSEE de `/api/dvf-comparables` vérifié (S-03) ; cookies de session `Secure` hors de la pile locale (S-04).
- Migration : `20261210100000_security_audit.sql` (politique `documents_identity_select` resserrée, fonction `identity_file_opened_by_me`) ; politique RLS existante modifiée, signalée ici.

### 2026-12-08 · Refonte des e-mails (avenant n° 2)
- Ajouté : le vrai logo Leenkey dans l'en-tête de tous les emails (`public/brand/logo-email.png`, PNG 248 × 64 sur fond nuit, généré par `npm run email:logo` depuis `logo-white.svg`, adresse absolue du site), exempté du mot de passe de la préprod pour que les clients mail l'affichent.
- Ajouté : blocs communs (`emails/components/email-layout.tsx`) : faits clés (`EmailFacts`, montants et dates en gros), listes à puces (`EmailList`), bouton (`EmailButton`), bloc final des détails et mentions contractuelles ; `VisitFacts` pour les visites.
- Modifié : les 31 modèles de `emails/` réordonnés, l'essentiel d'abord (ce qui s'est passé, les faits clés, le bouton), puis le complément, puis les mentions contractuelles ; prestations incluses, conservées ou arrêtées en listes ; carte de 600 px. Sujets, liens et mentions légales inchangés (récapitulatif de commande, formulaire de rétractation, médiateur, facture et avoir).
- Modifié : les quatre modèles de Supabase Auth (`supabase/templates/`), même en-tête et mêmes blocs : à recoller dans les projets Supabase de préprod et de prod.
- Tests : `tests/unit/notifications/email-layout.test.ts` (logo, faits clés, listes, ordre des blocs, modèles d'Auth), exemples de tous les modèles dans `email-samples.ts` (export HTML avec `EMAIL_EXPORT_DIR`).

### 2026-12-08 · Fiche technique vide (correction, suite)
- Corrigé : la police par défaut du moteur PDF requiert un fichier de son sous-dossier `chunks`, absent de la fonction de la route sur Vercel ; `PDF_FILES` déclare tout `pdfkit/js/standard-fonts`. Vérifié sur une copie isolée des seuls fichiers tracés de la route.

### 2026-12-08 · Espace vendeur à deux niveaux (avenant n° 2)
- Ajouté : « Mon espace vendeur » (`/vendeur`) : tuiles (biens en ligne, vendus, actions à faire), onglets « En cours », « Brouillons », « Terminées », une carte par vente (statut, formule, étape, prochaine action, conversations non lues, offres à traiter, visites à venir, documents manquants ou à actualiser, « Gérer ma vente » / « Reprendre la création » / « Voir le bilan de ma vente »), dernières notifications (`leenkey/properties/components/sale-card.tsx`, `leenkey/notifications/components/recent-notifications.tsx`).
- Ajouté : « Ma vente » (`/vendeur/biens/[id]`), l'espace d'un bien : en-tête du bien, colonne du bien à partir de 1 024 px (retour, « Changer de bien », dix rubriques), onglets en dessous (`sale-frame.tsx`, `sale-nav.tsx`) ; tableau de bord (le cockpit de `/vendeur` déplacé) avec « Démarches en attente » et « Documents » ; nouvelles rubriques « Contacts » et « Conseiller Leenkey » ; « Annonce et photos » en une rubrique à deux sous-onglets, avec le statut de l'annonce et ses actions.
- Modifié : les informations du bien passent sous `/vendeur/biens/[id]/infos` ; `/vendeur?bien=` et `/vendeur/dossier` redirigent ; un vendeur qui n'a qu'un bien arrive sur sa « Ma vente » ; BottomNav vendeur « Mes ventes », « Acheter », « Messages », « Compte » ; colonne de l'espace vendeur sans « Ma vente », « Dossier » ni « Ma formule ».
- Migration : `20261209100000_seller_space_overview.sql` (fonctions `seller_diagnostic_requirements` et `seller_document_analyses`, security invoker : les compteurs de tous les biens sans une requête par bien).
- Tests : `tests/unit/properties/seller-space.test.ts`, `sheet.test.ts`, `tests/unit/navigation/navigation.test.ts`, `supabase/tests/rls_seller_space_overview.sql`, `tests/e2e/seller-space.spec.ts`, `tests/e2e/seller-space-live.spec.ts`, et les specs des pages du vendeur mises à la nouvelle structure.

### 2026-12-08 · Documents périmés ou incomplets (avenant n° 2)
- Ajouté : fin de chaque document du dossier calculée une fois (date lue + validité), « À actualiser bientôt » dans les 30 jours qui la précèdent (« valable jusqu'au … »), règles en code pour la taxe foncière (avis attendu au 1er octobre), l'appel de charges (12 mois) et les PV d'AG (3 dernières assemblées, le plus récent de moins de 15 mois, sinon « Incomplet ») (`leenkey/sale-file/freshness.ts`, `FRESHNESS_RULES`).
- Ajouté : liste « Documents à actualiser ou à compléter » sur l'onglet « Documents » (avec « Déposer la pièce », son type choisi), prochaine action « N documents à actualiser » du tableau de bord, lecture seule sur `/admin/annonces/[id]`, `documentsToRefresh` dans `get_property_details`.
- Ajouté : tâche quotidienne `/api/cron/document-freshness` (7 h 20 à Paris) et notification `document.to_refresh` dans l'application et par email (`emails/documents-to-refresh.tsx`), une fois par document et par événement.
- Migration : `20261208100000_document_freshness.sql` (table `document_freshness_notices`, fonctions `document_freshness_candidates` et `document_freshness_notify`, tâche pg_cron `document-freshness`).
- Tests : `tests/unit/sale-file/freshness.test.ts`, `supabase/tests/rls_document_freshness.sql`, étape « DPE ancien » de `tests/e2e/document-analysis-live.spec.ts`.

### 2026-12-07 · Analyse des documents de plus de 100 pages (DDT)
- Modifié : un PDF de plus de 100 pages (ou trop long pour le modèle) est analysé à partir de son texte, extrait page par page par `unpdf` (`core/documents/pdf-text.ts`) et envoyé avec des marqueurs « --- page N --- », dans la limite de 500 000 caractères (texte tronqué à une page au-delà, le modèle en est prévenu) ; mêmes consignes, même réponse JSON. Un long document numérisé (moins de la moitié des pages avec 200 caractères) reste « trop long », avec un texte qui dit pourquoi.
- Ajouté : dépendance `unpdf` 2.2.3 (pré-approuvée, `DECISIONS.md` 2026-10-08), intégrée au bundle de `/api/cron/analyze-documents` (vérifié sur le build).
- Tests : `tests/unit/documents-pdf-text.test.ts`, `tests/unit/sale-file/document-analysis.test.ts` (PDF de test écrits dans le test, `tests/unit/sale-file/pdf-fixture.ts`).

### 2026-12-07 · « Libre » retiré de l'annonce (réponse de Cédric)
- Modifié : l'annonce publique, l'aperçu et le back office n'affichent l'occupation que pour un bien vendu loué (« Vendu loué · … ») ; plus de « Libre à la vente ».
- Tests : `tests/unit/properties/occupancy-lease.test.ts`.

### 2026-12-07 · Fiche technique vide sur le site en ligne, aide à la lecture plus courte (corrections)
- Corrigé : la fiche technique d'une visite (et le PDF d'une offre) échouait sur Vercel faute des polices du moteur PDF dans la fonction de la route (`Helvetica.cjs` introuvable) ; `PDF_FILES` déclaré pour chaque route qui dessine un PDF (`next.config.ts`), test unitaire dans `tests/unit/security/pdf-headers.test.ts`.
- Modifié : l'aide à la lecture d'un document se lit en une synthèse de deux ou trois phrases ; points clés et points d'attention sous « Voir le détail » ; consigne de l'analyse resserrée (sans redite, points d'attention réservés à ce que le document signale).

### 2026-12-06 · Détection des incohérences (avenant n° 2)
- Ajouté : l'assistant compare les documents analysés aux réponses du vendeur (`leenkey/sale-file/consistency.ts`) : classes, consommation, émissions et surface du DPE (ou d'un DDT qui en contient un), surface Carrez, charges de copropriété ramenées au mois, taxe foncière, bail d'un bien loué (nature, loyer avec « révision du loyer ? », dépôt de garantie, date d'effet), bien dit libre avec un bail déposé, bien dit hors copropriété avec des documents de copropriété, litige dans la copropriété (repris de la règle du 2026-12-04). Tolérances du `DECISIONS.md` 2026-12-06 ; rien quand un côté manque ; le document le plus récent fait référence.
- Ajouté : onglet « Documents » du vendeur, carte « Points à vérifier » (« Vous avez indiqué X ; le document « titre » indique Y. ») avec « Modifier ma réponse », à la place de l'alerte du litige ; prochaine action du tableau de bord « N points à vérifier dans votre dossier » quand aucune tâche n'attend ; même liste en lecture seule sur la page d'une annonce du back office ; l'outil `get_property_details` de l'assistant du vendeur la donne pour ses biens.
- Ajouté : faits de contrôle `checked_facts` de l'analyse, jamais publics (DPE et DDT : classes, consommation, émissions, surface ; bail : nature, loyer, dépôt, date d'effet), validés par type (`lib/validations/document-analysis.ts`) ; règles `_common.md`, `dpe.md`, `generic.md`, `bail.md` ; modèle de test : valeurs d'accord avec LK-0001, écartées pour un titre contenant « ecart » (charges du modèle de test passées à 630 € par trimestre, soit 210 € par mois comme LK-0001).
- Supprimé : `leenkey/sale-file/coownership-dispute.ts` et son test (repris dans le moteur).
- Migration : aucune.
- Tests : unitaires `tests/unit/sale-file/consistency.test.ts` (nouveau : comparaisons, tolérances, conversions, côtés manquants, document le plus récent, litige, faits de contrôle, modèle de test), `next-action.test.ts`, `dashboard.test.ts` ; E2E `document-analysis-live.spec.ts` (litige dans la carte « Points à vérifier », DPE « ecart » qui fait apparaître les points puis retiré).
- Décision du 2026-12-06 (`DECISIONS.md`), SPEC-V2 section 15.

### 2026-12-05 · Bien libre ou occupé, bail en cours, résidence du vendeur, documents locatifs (avenant n° 2)
- Ajouté : à l'étape 2 et dans « Modifier les caractéristiques », pour tout type sauf le terrain, « À la vente, le bien sera : » (Libre / Loué) et « Pour vous, ce bien est : » (Résidence principale / Résidence secondaire / Bien locatif, jamais publique). « Loué » ouvre le bloc « Le bail en cours » : nature du bail, début, prochaine échéance, loyer hors charges, charges locatives, dépôt de garantie, paiement des loyers (À jour / Retards / Impayés), enregistré avec les caractéristiques. Un bail commencé doit être complet ; rien n'est exigé pour l'envoi en validation. Aucun nom ni contact du locataire.
- Ajouté : sur l'annonce publique, à l'aperçu et dans le back office, la ligne « Occupation » : « Libre à la vente » ou « Vendu loué · nature du bail · loyer hors charges · échéance » ; jamais le dépôt de garantie, la situation des paiements ni la résidence. Onglet Infos de la fiche du bien : la même ligne, puis « Pour vous, ce bien est » (vendeur seul).
- Ajouté : documents locatifs « Bail et avenants », « Dernières quittances de loyer », « État des lieux d'entrée » (catégorie « Location » du dossier de vente), demandés pour un bien loué seulement, sans bloquer aucune étape ; type proposé d'après le nom du fichier ; analyse du bail par l'assistant (`core/ai/prompts/document-analysis/bail.md`, sans nom du locataire), quittances et état des lieux par les règles génériques.
- Ajouté : l'assistant du vendeur connaît l'occupation, la résidence et le bail de son bien ; l'assistant de l'acquéreur et les réponses suggérées, ce que dit l'annonce seulement.
- Migrations : `20261205090000_rental_document_types.sql` (valeurs `bail`, `quittances_loyer`, `etat_des_lieux` de `document_type`, seules dans leur fichier) ; `20261205100000_occupancy_lease.sql` (colonnes `properties.occupancy` et `residence_use` avec contraintes et droits de colonne, déclencheur `properties_occupancy`, table `property_leases` et ses politiques, déclencheur `properties_lease_clear`, fonction publique `public_listing_occupancy`, `account_export` avec `leases`). Aucune politique existante changée. `types/database.ts` à jour (entrées ajoutées à la main).
- Tests : `rls_property_leases.sql` (52, cinq comptes et visiteur), `rls_enabled.sql` (fonction publique ajoutée à la liste connue) ; unitaires `tests/unit/properties/occupancy-lease.test.ts` (nouveau), `documents-config.test.ts`, fixtures des caractéristiques ; E2E `property-creation.spec.ts` (bien vendu loué : bail, aperçu « Vendu loué », documents locatifs, retour à « Libre »).
- Décision du 2026-12-05 (`DECISIONS.md`), SPEC-V2 sections 4 et 15.

### 2026-12-05 · Litige dans la copropriété sur la fiche technique et dans les réponses suggérées
- Ajouté : fiche technique de la visite, section « Coûts et copropriété », « Litige en cours dans la copropriété : Oui / Non » quand le vendeur a répondu (fonction `visit_coownership_dispute`, pour l'acquéreur de la visite, le vendeur et l'équipe).
- Ajouté : la réponse du vendeur dans ce que l'assistant sait du bien pour les réponses suggérées aux acquéreurs. Jamais sur l'annonce (réponse de Cédric à Q107).
- Migration : `20261205110000_visit_sheet_dispute.sql`. Test de permissions `rls_visit_sheet_dispute.sql` (9).
- Tests : `tests/unit/visits/sheet.test.ts`, `tests/unit/ai/suggestions.test.ts`.

### 2026-12-04 · Suppression d'une fiche de la FAQ de l'assistant (back office)
- Ajouté : « Supprimer » sur chaque fiche de l'onglet « Base de connaissances » de `/admin/assistant` (demande de Cédric), avec une confirmation dans la page ; la liste et le décompte sont relus, un message dit quelle fiche est supprimée. La confirmation prévient qu'une fiche encore présente dans son fichier revient au prochain import de ce fichier. Action `deleteKnowledgeCard` (`leenkey/admin/assistant/actions.ts`, schéma `knowledgeDeleteSchema`), composant `KnowledgeList`.
- Migration : `20261204100000_knowledge_delete.sql` (fonction `admin_knowledge_delete`, `security definer`, admin seulement, écrit `audit_log` `knowledge.deleted` avec la question ; aucune politique RLS changée). `types/database.ts` à jour.
- Tests : `rls_knowledge_delete.sql` (19) ; unitaires `tests/unit/admin/knowledge-delete.test.ts` (nouveau) et `assistant-actions.test.ts` ; E2E `admin-assistant-live.spec.ts` (suppression d'une fiche importée).
- Décision du 2026-12-04 (`DECISIONS.md`).

### 2026-12-04 · Litige en cours dans la copropriété, comparé aux procès-verbaux d'assemblée (correction)
- Ajouté : à l'étape 2 et dans « Modifier les caractéristiques », bloc « Charges et copropriété », la question « Un litige est-il en cours dans la copropriété ? » (Oui / Non), pour un bien en copropriété seulement (`properties.coownership_dispute`, null tant que le vendeur n'a pas répondu, effacée hors copropriété).
- Ajouté : l'analyse d'un PV d'AG relève `procedure_en_cours` (oui / non, liste fermée). Onglet « Documents » du bien : « Litige dans la copropriété : à vérifier » quand un PV analysé mentionne une procédure alors que le vendeur a répondu « Non » ou rien, ou quand il a répondu « Oui » et qu'aucun PV analysé n'en parle ; lien « Modifier ma réponse ».
- Migration : `20261204110000_coownership_dispute.sql` (colonne, déclencheur `properties_coownership` étendu, droits de colonne). Test de permissions `rls_coownership_dispute.sql`.
- Tests : `coownership-dispute.test.ts` (comparaison), `document-analysis-live.spec.ts` (PV d'AG qui mentionne une procédure).

### 2026-12-04 · Formule active en tête de « Ma formule », factures depuis « Mon compte », back office sans pied de page (corrections)
- Ajouté : en tête de « Ma formule », la carte « Votre formule pour ce bien » : le nom de la formule en vigueur et « Active jusqu'au … » (date complète), « Gratuite, sans date de fin » pour la formule gratuite (lue à son prix, jamais à son nom) ; rien pour un bien vendu.
- Ajouté : « Mon compte » d'un vendeur, ligne « Mes factures et paiements » vers la rubrique des factures de « Ma formule » (`/vendeur/formule#factures`).
- Modifié : le back office n'a plus le pied de page du site (liens commerciaux et légaux, sans usage pour l'équipe).
- Tests : `billing-page.spec.ts` (carte de la formule gratuite et payante, lien des factures depuis le compte).

### 2026-12-03 · Exposition du bien demandée à l'étape des caractéristiques (correction)
- Corrigé : l'« Exposition » s'affichait « Non renseigné » sur la fiche et l'annonce, faute d'être jamais demandée (retour de Cédric du 2026-12-03). Elle est demandée à l'étape 2 de la création du bien et dans « Modifier les caractéristiques » (liste : Nord, Nord-est, Est, Sud-est, Sud, Sud-ouest, Ouest, Nord-ouest, Est-ouest, Nord-sud ; les valeurs du seed), enregistrée dans `properties.orientation`, jamais pour un terrain.
- Tests : `tests/unit/properties/orientation.test.ts` (nouveau), fixtures des caractéristiques complétées.
- Migration : aucune (la colonne existait).

### 2026-12-02 · Correctif · Coordonnées du notaire (avenant n° 2, article 1)
- Ajouté : section « Votre notaire » dans l'onglet « Documents » de la fiche du bien : nom, étude, email, téléphone, adresse facultative ; modifier, retirer ; l'email ouvre un message au notaire. Lecture seule pour une annonce suspendue.
- Migration : `20261202100000_property_notaries.sql` (table `property_notaries`, RLS : le propriétaire du bien lit et écrit, l'équipe lit ; effacée avec le bien ou le compte par le déclencheur `properties_notary_clear` ; `account_export` rend `notaries`). `types/database.ts` à jour. SPEC sections 4 et 5.
- Tests : `rls_property_notaries.sql` (36) ; unitaires `tests/unit/sale-file/notary.test.ts` (schéma, actions, textes) ; E2E `sale-file-notary-live.spec.ts`.
- Question Q106.

### 2026-12-02 · Correctif · Avis de valeur depuis l'espace vendeur (avenant n° 2, article 1)
- Corrigé : une analyse de valeur faite avant le bien n'était reprise que par le bouton « Créer mon annonce » du résultat de l'estimateur. La création d'un bien ouverte depuis « Ma vente » reprend désormais l'analyse faite sans compte dans ce navigateur (jeton gardé), et propose la dernière analyse du vendeur dont aucun bien n'est issu (« Créer le bien à partir de cette analyse »).
- Ajouté : section « Mon avis de valeur » dans l'onglet Infos de la fiche du bien (valeur, fourchette, date) et « Valoriser ce bien » : l'estimateur (`/vendeur/biens/[id]/valorisation`), prérempli depuis le bien et le compte (`leenkey/estimator/from-property.ts`), dont l'analyse est liée au bien (`linkEstimationToProperty`) ; le résultat ramène à la fiche. Moteur d'estimation inchangé.
- Tests : unitaires `valuation-from-property.test.ts` (réponses reprises par type, aller-retour avec la reprise de L1-13b, mêmes chiffres du moteur que les mêmes réponses saisies, action et ses refus, textes), `from-estimation.test.ts` (analyse gardée dans le navigateur) ; E2E `property-from-estimation.spec.ts` (trois parcours de plus).
- Pas de migration.

### 2026-12-02 · Correctif · Fiche technique transmise vide (avenant n° 2, article 1)
- Corrigé : le PDF de la fiche technique d'une visite (et celui d'une offre, et la facture simulée) s'ouvrait sur une page vide : la politique de sécurité du contenu `object-src 'none'` de toutes les réponses bloquait la visionneuse PDF du navigateur. Ces trois routes reçoivent `object-src 'self'` (`next.config.ts`, `INLINE_PDF_SOURCES`) ; le reste inchangé. `docs/SECURITE.md` à jour.
- Tests : unitaire `tests/unit/security/pdf-headers.test.ts` (chaque route de `app/` qui sert un PDF en ligne, en-tête effectivement envoyé) ; E2E `visit-sheet-live.spec.ts` et `billing.spec.ts` vérifient l'en-tête du PDF.
- Pas de migration.

### 2026-11-29 · APP-01 · Application mobile iOS et Android : coque Capacitor, notifications push, liens universels · PR à venir
- Ajouté : application mobile (Younes, `DECISIONS.md` 2026-11-29) : le site dans une coque Capacitor 8 (`capacitor.config.ts`, projets natifs `android/` et `ios/`), identifiant `fr.leenkey.app`, nom « Leenkey », qui charge `https://leenkey.fr` (`LEENKEY_APP_URL` au `npx cap sync` pour une version de test) ; `leenkey.fr` et Stripe Checkout restent dans l'application, toute autre adresse s'ouvre dans le navigateur ; page « Connexion impossible » quand le site ne répond pas (`mobile/www/index.html`). Mode d'emploi : `docs/APPLICATION-MOBILE.md`.
- Ajouté : notifications push (Firebase Cloud Messaging HTTP v1, Android et iOS) : table `push_devices`, fonctions `push_device_register` / `push_device_unregister` ; à chaque notification non lue d'un compte qui a un appareil, un déclencheur appelle `/api/cron/send-push` (pg_net, secrets du Vault), qui envoie le titre de la cloche (jamais le texte d'un message, un montant, une adresse ni le titre d'une annonce) et le lien de la notification, une seule fois (`notifications.pushed_at`), et désactive les jetons que Firebase ne connaît plus (`UNREGISTERED`, `SENDER_ID_MISMATCH` ; un autre refus garde l'appareil) ; pas de push pour les notifications de l'équipe. Envoi générique `core/notifications/push.ts` (compte de service, JWT RS256 signé avec `node:crypto`, jeton d'accès gardé jusqu'à son expiration ; sans `FCM_*`, rien ne part ; `PUSH_MOCK=1` en tests).
- Ajouté : dans l'application, la demande d'autorisation des notifications après la connexion et l'enregistrement du jeton (`core/native/push-registration.tsx`, action `registerPushDevice`), de nouveau après une déconnexion puis une reconnexion ; la déconnexion retire l'appareil du compte, un mot de passe changé ou réinitialisé ceux des autres téléphones (`push_devices_forget_others`) ; l'export des données donne les appareils, sans leur jeton ; une notification touchée et un lien de `leenkey.fr` (email) ouvrent leur page (`core/native/native-links.tsx`). Rien n'est chargé sur le site pour ses visiteurs (import dynamique, seulement dans l'application).
- Ajouté : `/.well-known/apple-app-site-association` (`APPLE_TEAM_ID`) et `/.well-known/assetlinks.json` (`ANDROID_CERT_SHA256`), 404 sans leur variable, hors de la protection de la préprod ; App Links (Android, `autoVerify`) et domaines associés (iOS, `applinks:leenkey.fr`) ; descriptions françaises de l'appareil photo et des photos (iOS), autorisation des notifications (Android 13).
- Modifié : dans l'application, Google Analytics ne se charge jamais et le bandeau des cookies ne paraît pas (marqueur `LeenkeyApp` du user agent, `lib/native-app.ts`).
- Ajouté : workflow `Mobile` (APK de débogage Android à chaque changement du projet natif ou des dépendances ; build iOS simulateur sans signature, à la demande).
- Tests : `rls_push_devices.sql` (46), `rls_account_deletion.sql` (export) ; unitaires `push-sender.test.ts`, `push-payload.test.ts`, `push-setup.test.ts`, `native-app.test.ts`, `preprod-access.test.ts` (`/.well-known/`).
- Migration : 20261129100000_push_devices.sql (table `push_devices` et ses politiques ; colonne `notifications.pushed_at` ; fonctions `push_device_register`, `push_device_unregister`, `push_devices_forget_others`, `push_call` ; `account_export` remplacée à signature égale, avec les appareils ; déclencheurs `notifications_push`, `profiles_push_devices_clear`). Aucune politique existante modifiée.

### 2026-11-27 · Réponses suggérées précises, tirées des déclarations et des documents du vendeur · PR #152
- Modifié : « Suggérer une réponse » (messagerie, vendeur) écrit à partir de ce que l'assistant sait du bien : les déclarations du vendeur (fiche et annonce) et les documents de son dossier de vente, avec, pour ceux dont l'analyse est terminée, son résumé pour l'acquéreur, ses faits relevés et ses points signalés, sans la date ni la validité d'un DPE, ni numéro, référence cadastrale ou fiscale, email, téléphone ou nom ; d'un titre de propriété, seulement sa présence. Un document en attente ou en échec est nommé « déposé, non analysé », sans contenu. Borné, balises comprises (1 400 caractères par document, 12 000 en tout, 30 documents nommés, les diagnostics d'abord), lu avec la session du vendeur ; jamais le fichier, jamais une pièce d'identité ni un justificatif de financement, jamais un autre bien (`leenkey/ai/property-knowledge.ts`, `property-knowledge-data.ts`).
- Modifié : `core/ai/prompts/reply-suggestion.md` : l'information précise quand elle y est, sa source dite une fois par fait (document transmis ou déclaration du vendeur), rien d'affirmé quand elle manque ou est incertaine, aucun chiffre, aucune date ni aucuns travaux inventés, une contradiction pour la même période expliquée au vendeur sans choisir (deux périodes : le document le plus récent) ; jamais la date d'un DPE ; le bloc du bien est une donnée, jamais une consigne. Sortie en trois balises lue en code : si elle n'est pas suivie, aucune suggestion plutôt qu'une note ou une référence dans le message (`leenkey/ai/reply-output.ts`).
- Ajouté : sous la suggestion, « Sources : … », un avertissement dès que l'assistant a reçu le contenu d'un document non partagé avec cet acquéreur, un autre quand un document cité n'est pas partagé, et la note « À vérifier avant d'envoyer » quand une information manque ou se contredit ; « Utiliser » et « Modifier » ne prennent que le texte.
- Ajouté : règles d'analyse propres à l'audit énergétique et aux factures de travaux (`document-analysis/audit_energetique.md`, `facture_travaux.md`) ; les documents déjà analysés ne le sont pas à nouveau.
- Ajouté : `docs/ai-eval-reply-suggestions.md` (9 conversations de test) et `npm run ai:eval-replies` (hors CI, `ANTHROPIC_API_KEY` requise, facturé) qui les joue contre le vrai modèle et vérifie ce qu'un motif peut vérifier.
- Ajouté : seed `supabase/seed/06_reply_knowledge.sql`, un DPE analysé de LK-0008, non partagé avec buyer_d.
- Tests : `property-knowledge.test.ts` et `reply-eval-cases.test.ts` (nouveaux), `suggestions.test.ts`, `suggestion-access.test.ts`, `document-analysis.test.ts` ; `assistant-suggestions.spec.ts` (sources et avertissements sous la suggestion, hors du champ).
- Migration : aucune.

### 2026-11-27 · Règles des diagnostics paramétrables, DPE à l'envoi et DDT avant la première visite · PR #152
- Ajouté : règles des diagnostics en données versionnées (Cédric, `DECISIONS.md` 2026-11-27, phase 1) : tables `diagnostics` (référence, une ligne par type du dossier de vente) et `diagnostic_rules` (versions jamais modifiées : types de biens, conditions à champs fixes, exigence, étape bloquante, validité, dates d'entrée en vigueur, auteur, note) ; `diagnostic_requirements(bien, date)` et `diagnostic_blocking(bien, étape, date)` lisent les règles en vigueur à la date demandée, sans toucher aux documents.
- Ajouté : `/admin/diagnostics` (entrée « Diagnostics » du back office) : règle en vigueur et version programmée de chaque diagnostic ; page d'un diagnostic avec nouvelle version datée (aujourd'hui ou plus tard), « Voir l'impact » obligatoire avant l'enregistrement, « Désactiver », annulation d'une version programmée, historique ; chaque version dans `audit_log`.
- Ajouté : règle de Cédric : l'envoi en validation demande le rapport du DPE (ou un DDT qui le contient), en plus du DPE saisi ; refus `LKD01`. L'aperçu (étape 4) le dit et permet de déposer le rapport ou le DDT sans quitter l'étape, avec « Pourquoi déposer votre DDT au plus tôt ».
- Ajouté : avant la première visite, les diagnostics du DDT qui concernent le bien (un terrain : son ERP) : sans eux, ni créneau, ni invitation, ni réservation (`visit_slot_add`, `visit_invite`, `visit_open_slots`, `visit_book`, refus `LKD02`) ; l'onglet « Visites » les nomme avec « Déposer mes diagnostics » ; l'acquéreur invité lit « La réservation n'est pas encore ouverte ». Une fois une visite réservée, plus rien n'est redemandé. Identique pour les trois formules ; aucune annonce envoyée ou en ligne n'est retirée.
- Modifié : l'onglet « Documents », le dépôt du DDT, la tâche « Dossier notaire complet » et le décompte de la proposition de formule lisent les exigences du moteur (`leenkey/sale-file/requirements.ts`) ; `lib/config/documents.ts` ne garde que la présentation. Règles d'origine identiques à la liste du 2026-11-26 (84 combinaisons vérifiées en SQL, bien sans type compris ; 16 biens du seed identiques).
- Modifié : seed : un DDT de démonstration sur LK-0008 ; base de connaissances : fiche « Dois-je avoir tous les diagnostics avant de mettre mon annonce en ligne ? » complétée (à valider par Cédric, Q105).
- Tests : `rls_diagnostic_rules.sql` (95) ; `tests.dpe` dépose le rapport du DPE et `tests.ddt` un DDT complet dans les tests de permissions qui envoient une annonce ou ouvrent une visite ; unitaires `diagnostic-matrix.test.ts`, `diagnostic-rules.test.ts`, `listing-submission.test.ts`, tests de la liste lus avec les règles d'origine (`legacy-rules.ts`) ; specs `property-creation`, `journeys-live`, `visits-live` (projet « seed-visits ») complétées.
- Relecture : seuls les documents qui peuvent l'être sont « Non concerné » (`diagnostics.exemptible`, déclencheur sur `document_exemptions`) ; date d'entrée en vigueur toujours explicite (« Tout de suite » / « À partir du »), impact lié à la version enregistrée, version programmée remplacée signalée et tracée ; l'acquéreur ne lit pas les diagnostics manquants du vendeur ; `propose_visit_slot` dit qu'il faut le DDT avant la première visite ; alerte de refus de l'envoi amenée à l'écran ; `visits-live` seulement dans le projet « seed-visits ».
- Migration : 20261127100000_diagnostic_rules.sql (enums `diagnostic_requirement`, `diagnostic_stage` ; tables `diagnostics`, `diagnostic_rules` et leurs politiques ; fonctions des règles ; `listing_submit`, `visit_slot_add`, `visit_invite`, `visit_open_slots`, `visit_book` remplacées à signature identique)

### 2026-11-26 · Copropriété, audit énergétique, « Bonjour » des réponses suggérées · PR #151
- Modifié : étape 2 de la création d'un bien et « Modifier les caractéristiques » : pour une maison ou un autre bien, la question « Ce bien est-il en copropriété ? » (Oui / Non, « Non » par défaut). « Non » : les charges, les lots et la surface Carrez ne sont ni demandés ni conservés, la taxe foncière reste (sans le bloc « Charges et copropriété ») ; le dossier de vente ne demande aucune pièce de copropriété. Un appartement ne change pas. Les biens existants qui portent des lots, des charges ou une surface Carrez sont repris « Oui ».
- Ajouté : « Audit énergétique » dans les documents du dossier de vente (« Documents du bien », dès la mise en vente) : demandé pour une maison ou un autre bien hors copropriété dont le DPE est classé E, F ou G, « Facultatif » sinon, jamais pour un terrain ; « Non concerné » possible ; ne bloque jamais la publication (règle proposée, à valider par Cédric : `DECISIONS.md`).
- Modifié : « Suggérer une réponse » ne commence par « Bonjour » qu'au premier message du vendeur à cet acquéreur dans la journée (calendrier de Paris, calculé en code et dit au modèle), puis poursuit la discussion sans salutation.
- Modifié : l'assistant vendeur lit si la maison est en copropriété (`get_property_details`, fiche du bien des suggestions).
- À reprendre après la fusion des PR de facturation : `leenkey/billing/upgrade-queries.ts` lit encore la copropriété d'après les lots et sans le DPE (une ligne) ; son décompte des pièces manquantes peut différer de l'onglet « Documents » pour une maison « Oui » sans nombre de lots ou classée E, F ou G.
- Tests : `creation.test.ts`, `checklist.test.ts`, `documents-config.test.ts`, `suggestions.test.ts`, `suggestion-access.test.ts` ; `rls_coownership_energy_audit.sql` ; `property-creation.spec.ts` et `sale-file-live.spec.ts` complétées.
- Migration : 20261126170000_coownership_energy_audit.sql (colonne `properties.is_coownership`, déclencheur `properties_coownership`, valeur `audit_energetique` de `document_type`)

### 2026-11-26 · Factures, avoirs et emails des formules · PR #150
- Ajouté : la facture Stripe en pièce jointe de l'email de confirmation de souscription (`plan.activated`) ; à défaut de PDF (facture pas encore prête, Stripe injoignable), un lien vers « Mes factures et paiements » : l'email part toujours.
- Ajouté : email « Confirmation de votre remboursement » au vendeur (`emails/plan-refunded.tsx`), un par avoir, avec l'avoir en pièce jointe (ou le lien), le montant, la formule et ce que le vendeur conserve ; envoyé après l'enregistrement de l'avoir, par le webhook `charge.refunded` comme par « Créer l'avoir » du back office.
- Ajouté : sur `/vendeur/formule`, « Mes factures et paiements » (à la place de « Vos avoirs ») : chaque paiement du compte, son statut (« Payé », « Remboursé en partie », « Remboursé »), « Télécharger la facture » et les avoirs, le plus récent en haut ; états vide et d'erreur. Les PDF passent par `/vendeur/formule/document` (session, adresse fraîche demandée à Stripe).
- Modifié : commande Stripe : adresse de facturation obligatoire (`billing_address_collection`), ligne « Paiement : Facture acquittée » dans l'en-tête de la facture (`custom_fields`).
- Modifié : avoirs Stripe : plus de `reason` (« Modification de commande ») ; note « Remboursement suite à l'exercice du droit de rétractation. TVA non applicable, article 293 B du CGI. » (ou « Remboursement. … » sans rétractation) ; Stripe n'envoie plus l'avoir (`email_type: none`), l'email Leenkey le porte. Clé d'idempotence et lien au remboursement inchangés.
- Ajouté : `docs/STRIPE-DOCUMENTS.md`, les réglages du tableau de bord Stripe à faire par Cédric (image de marque, informations publiques, modèle de facture, emails aux clients).
- Ajouté (relecture) : email de remboursement jamais perdu ni doublé : prise pour 10 minutes puis « envoyé » définitif (`refund_email_claimed_at`, `refund_emailed_at`), clé Resend qui dit si le PDF est joint ; action admin `resendRefundEmail` (« Renvoyer l'email », tracée) et lecture `pendingRefundEmails` pour `/admin/remboursements` ; `retryCreditNote` dit ce que sont devenus les emails. Les avoirs faits à la main dans Stripe (sans la métadonnée `leenkey_refund_email`) sont marqués envoyés, sans email Leenkey.
- Ajouté (relecture) : PDF demandés aux seules adresses de Stripe (`isStripeUrl`, avant et après redirection, corps lu par morceaux, 5 Mo au plus) ; facture de la commande dans un budget unique de 6 s, `maxDuration = 30` sur le webhook ; téléchargements limités à 30 par quart d'heure et par compte (`allowAccount`, compartiment `document`), retour à la rubrique quand Stripe ne répond pas, ouverture par l'équipe tracée (`billing_document_opened`).
- Corrigé (relecture) : email de remboursement daté de l'avoir (« émis le … ») et sans « (bien ) » quand le bien n'a ni référence ni ville ; email de souscription sans phrase sur la facture pour une commande à 0 € ; erreur claire quand Stripe refuse une clé d'idempotence réutilisée avec d'autres paramètres (`CreditNoteKeyConflict`).
- Migration : `20261126150000_billing_documents.sql` (`credit_notes.refund_emailed_at` et `refund_email_claimed_at` ; `credit_note_email_claim`, `_sent`, `_release`, `credit_notes_emailed_elsewhere`, service role seulement ; `refund_email_resent` et `billing_document_opened`, équipe seulement, écrivent `audit_log` ; `rate_limit_hit` et `rate_limits` apprennent le compartiment `document` ; politiques et droits de `credit_notes` inchangés).
- Tests : `supabase/tests/rls_billing_documents.sql` (45), `tests/unit/billing/documents.test.ts`, `refund-emails.test.ts`, `payments.test.ts`, `document-route.test.ts`, mises à jour de `tax`, `checkout`, `webhook`, `refunds`, `credit-notes-stripe`, `credit-notes-record`, `security/rate-limit` ; `tests/e2e/billing-page.spec.ts` et `billing.spec.ts` (section, facture et avoir du mock, 404 pour un autre compte).
### 2026-11-26 · Rétractation : arrêt immédiat, choix après un passage · PR #150
- Modifié : une rétractation arrête les prestations payantes dès la demande, sans attendre le remboursement ; quel que soit l'ordre des remboursements, une formule renoncée ne revient pas (« après le remboursement des 510 €, le vendeur repasse temporairement en Accompagné » : corrigé).
- Ajouté : après un passage d'Accompagné à Sérénité, le vendeur choisit sur `/vendeur/formule` « Revenir à la formule Accompagné » (510 €) ou « Renoncer aux deux formules et revenir à Autonomie » (1 500 €), avec la date limite de chaque option ; délai d'Accompagné passé, seul le retour à Accompagné est proposé, et Accompagné redevient active dès la demande, avec sa durée initiale et son historique. La confirmation, l'accusé de réception et l'email de l'équipe disent ce qui s'arrête, ce qui reste et le remboursement sous 14 jours.
- Modifié : `/admin/remboursements` : statut « Rétractation – Remboursement en attente », montants dû, déjà remboursé et restant par paiement et pour toute la demande, formule à laquelle le vendeur revient.
- Modifié : dossier d'accompagnement : son titre suit la formule (passage à Sérénité, retour à Accompagné), il annonce la rétractation dès la demande et se clôture seul une fois le remboursement intégral enregistré ; l'annonce, les documents, les échanges et l'avancement du vendeur ne sont pas touchés.
- Modifié : CGV, article 10 (version du 26 novembre 2026, à faire relire : Q104).
- Sécurité : `subscription_withdraw(uuid, text)` (mêmes droits : `authenticated`, propriétaire vérifié dans la fonction), qui refuse désormais dès le lendemain du dernier jour du délai (`withdrawal_last_day`, même calcul que le site) ; l'ancienne signature `(uuid, boolean)` reste un relais pendant une version, à supprimer à la migration suivante ; `admin_refunds()` recréée avec cinq colonnes de plus (équipe seulement) ; `withdrawal_refunds(bien)` pour le propriétaire du bien et l'équipe ; aucune politique RLS modifiée.
- Migration : 20261126160000_withdrawal_choice.sql
- Tests : `rls_withdrawal_choice.sql` (135), `rls_plan_withdrawal_term.sql` et `rls_has_entitlement.sql` adaptés à la nouvelle règle ; tests unitaires des options, des montants et des statuts.
### 2026-11-26 · Cockpit : navigation en colonne (acquéreur et vendeur) · PR #149
- Ajouté : à partir de 1 024 px, une colonne à gauche des pages de l'espace connecté (`SpaceSidebar`, `app/(app)/layout.tsx`) : carte du compte (initiale, nom, email) et navigation de l'espace courant, page courante sur une pastille teintée. Acquéreur : Vue d'ensemble, Mes favoris, Mes alertes, Messages, Mon projet d'achat, Documents partagés, puis Chercher, Vendre, Mon compte. Vendeur : Ma vente, Dossier, Messages, Ma formule, puis Acheter, Mon compte. Pas de colonne sur la messagerie, les formulaires en étapes, l'assistant ni le back office ; rien ne change sous 1 024 px.
- Modifié : accueil de l'acquéreur `/acquereur` : titre et phrase sur fond clair (plus de bandeau bleu), la dernière recherche sur un panneau teinté, puis des cartes bordées « Titre · n » (dossier, visites, offres, favoris, conversations, alertes, documents partagés, services).
- Modifié : à côté de la colonne, le cockpit vendeur et la fiche d'un bien passent en deux colonnes à 1 280 px (1 024 avant), « Vos biens » sur quatre colonnes à 1 536 px ; les pages de compte s'alignent à gauche à partir de 1 024 px.
- Tests : `navigation.spec.ts` (liens des deux colonnes, « Ma vente » et « Mon compte » cherchés dans la barre haute), `account.spec.ts` et `billing-page.spec.ts` (email et « Ma formule » cherchés dans la page) ; tests unitaires de `spaceSidebar`.

### 2026-11-26 · Listes de favoris nommées · PR #148
- Ajouté : sur `/acquereur/favoris`, des listes nommées par le compte (« Lyon », « À visiter ») : « Nouvelle liste », filtres « Tous », une pastille par liste avec son nombre de biens et « Sans liste » (adresse `?liste=`), menu « Ranger dans une liste » sous chaque bien, « Renommer » et « Supprimer la liste » (les biens restent dans les favoris). Un favori est dans une seule liste au plus ; 20 listes par compte (« Nouvelle liste » désactivé à 20, avec la raison) ; « Tous » et « Sans liste » ne sont pas des noms de liste ; le cœur ne change pas (`DECISIONS.md` 2026-11-26, détails à valider par Younes).
- Ajouté : table `favorite_lists` (RLS : le compte lit et écrit ses listes, l'admin les lit) et colonne `favorites.list_id` ; sur `favorites`, la politique `favorites_update_own_list` et le droit `update (list_id)` s'ajoutent, le reste est inchangé. Les listes figurent dans l'export du compte (`account_export`) et sont effacées avec lui (`account_anonymize`).
- Modifié : `FilterPills` distingue deux pastilles de même libellé (clé par adresse), une liste pouvant porter le nom d'un filtre.
- Tests : `supabase/tests/rls_favorite_lists.sql` (49), `rls_account_deletion.sql` (une liste effacée avec le compte), `tests/unit/listings/favorites.test.ts`, `tests/e2e/favorites.spec.ts` (créer, ranger, filtrer, renommer, supprimer).
- Migration : 20261126120000_favorite_lists.sql
### 2026-11-26 · Repasse design, lot 1 : une seule carte d'annonce · PR #147
- Modifié : les résultats de `/acheter` reprennent la carte de l'accueil (« Biens à vendre près de chez vous ») : `ShowcaseCard` sans cadre, photo de rayon 18, le même composant aux deux endroits ; rangées plus espacées (28 puis 32 px). Le cadre blanc (`framed`) ne reste que sur l'aperçu d'un bien sur la carte.
- Modifié : lien liste ↔ carte sans cadre à colorer : la photo de la carte est entourée de 2 px `--lk-brand-blue` quand la carte ou sa pastille est survolée ou au focus, ou sa pastille choisie (`data-lit`) ; avant, le cadre devenait bleu au survol et seule la pastille choisie entourait la carte.
- Modifié : les blocs d'attente de « Voir plus » ont la forme de la nouvelle carte (photo 1 / 0,95, trois lignes).

### 2026-11-26 · Repasse design, lot 1 : analyse de valeur `/estimer` · PR #146
- Modifié : cartes de choix du wizard (toutes les étapes) : survol en bordure et ombre bleues, carte choisie dans le contour du dégradé avec une coche en dégradé ; à l'étape 1, un pictogramme par type de bien dans une tuile en dégradé doux (ceux de la recherche pour maison, appartement, terrain).
- Modifié : barre « Retour / Continuer » collée en bas de l'écran à toutes les largeurs (zone de sécurité iOS), le pied de page sous la ligne de flottaison ; progression, questions et actions sur un même cadre.
- Ajouté : à partir de 1 024 px, à côté des questions, les trois points de l'accueil (« Gratuit », « 2 minutes », « Rapport PDF de 4 pages par email »), un par ligne avec son pictogramme ; pas sur les étapes à deux colonnes.
- Inchangé : questions, ordre, valeurs, textes, moteur et appels ; les choix restent des boutons `aria-pressed` aux mêmes noms.
- Tests : `tests/e2e/reprise-v1.spec.ts` (la barre est en bas de l'écran, puis au-dessus du pied en bas de page, au lieu du pied visible au-dessus d'une barre fixe).

### 2026-11-26 · Repasse design, lot 1 : pages d'authentification · PR #145
- Modifié : connexion, inscription, mot de passe oublié, nouveau mot de passe, confirmation et conditions (gabarit `app/(auth)/layout.tsx`) : fond de page, titre et formulaire dans une carte ; à partir de 1 024 px, panneau de marque à droite sur la nuit (pastille « Parce que le lien, c'est la clé », photo de l'accueil, trois lignes des raccourcis de l'accueil), absent en dessous. Textes, champs, liens, validations et actions serveur inchangés (`DECISIONS.md` 2026-11-26, `DESIGN.md` 12.1).

### 2026-11-26 · Repasse design, lot 1 : `/vendre` · PR #144
- Modifié : `/vendre` au niveau de l'accueil : hero sur la nuit (pastille « Vendre mon bien », « commencer ? » dans le dégradé), les deux chemins en cartes de la charte D à cheval sur le hero (la valorisation mise en avant, avec « Gratuit · 2 minutes · Rapport PDF de 4 pages par email »), puis les « Trois étapes » de l'accueil ; plus de bande vide avant le pied. Textes, liens et « Reprendre ma vente » inchangés (`DECISIONS.md` 2026-11-26).
- Modifié : `ChoiceCard` dans la charte D (icône en dégradé, contour du dégradé pour le chemin recommandé, légère montée au survol hors mouvement réduit) ; test E2E de `/vendre` mis à jour (troisième titre de niveau 2).

### 2026-11-25 · Avoirs et remboursements · PR #143
- Ajouté : avoir Stripe créé automatiquement après chaque remboursement, lié au remboursement existant (jamais un second remboursement), idempotent (avoirs existants de la facture, clé par remboursement), envoyé par Stripe au vendeur et affiché dans « Vos avoirs » sur `/vendeur/formule`.
- Ajouté : `/admin/remboursements` (menu du back office) : rétractations à rembourser avec la date limite de 14 jours, statut mis à jour par le webhook (« À rembourser », « En retard », « Remboursé partiellement », « Remboursé le … »), avoir ou « Avoir à créer » avec « Créer l'avoir », lien « Rembourser dans Stripe » ; ligne dans « À traiter ».
- Modifié : la notification et l'email « Rétractation à rembourser » mènent à `/admin/remboursements`.
- Migration : `20261125150000_credit_notes_refunds.sql` (table `credit_notes` et sa RLS, `credit_notes_record`, `admin_refunds()`) ; test `supabase/tests/rls_credit_notes_refunds.sql`.

### 2026-11-25 · Prix des formules sans « TTC » · PR #142
- Modifié : « TTC » retiré des prix des formules (accueil, `/tarifs`, `/vendeur/formule`, FAQ, CGU, CGV, emails, assistant du site, back office), Leenkey étant en franchise de TVA (`DECISIONS.md` 2026-11-25).

### 2026-11-25 · Franchise en base de TVA · PR #141
- Modifié : « TVA non applicable, article 293 B du CGI. » en pied de la facture Stripe (quand aucun taux n'est donné), dans le récapitulatif de commande et dans l'email de la formule activée ; CGV article 4, nouvelle version du 25 novembre 2026.
- Docs : `DECISIONS.md` (2026-11-25), `MISE-EN-LIGNE.md`, `CLAUDE.md` et `.env.example` (`STRIPE_TAX_RATE` à laisser vide).

### 2026-11-25 · Cockpit vendeur redessiné (« Ma vente ») · PR #140
- Modifié : `/vendeur` en deux colonnes à partir de 1 024 px (1 216 px : la vente à gauche, chiffres, conseiller et conversations à droite), une colonne dessous dans le même ordre ; en-tête avec la photo du bien en grand et le statut dessus, l'étape nommée en grand ; prochaine action dans le contour du dégradé ; chiffres avec pictogrammes ; « Vos biens » en cartes photo (montée de 2 px et zoom de la photo au survol et au focus, rien en mouvement réduit), le bien affiché marqué ; compteur des tâches faites ; état vide des conversations.
- Composants : `SellerHeader`, `StepProgress` (`heading`), `StatTile` (`icon`), `NextActionCard`, `AdvisorCard`, nouveau `PropertyCards` (`leenkey/properties/components/property-cards.tsx`) ; `PropertyList` reste pour « Dossier ».
- Docs : `DESIGN.md` (10.4, 12.3), `DECISIONS.md` (2026-11-25).

### 2026-11-25 · Audit de sécurité · PR #139
- Corrigé : Next.js 15.5.29 (faille critique d'exécution de code dans l'optimisation d'images, non exploitable ici ; déni de service par les server actions) ; DOMPurify 3.5.0. En-tête `X-Powered-By` retiré.
- Ajouté : `docs/SECURITE.md`, audit du 2026-11-25 (base de production, en-têtes, routes protégées, dépendances, secrets). Au `BACKLOG-V3.md` : Zod 4, CSP des scripts.
- À faire par Younes : activer la protection contre les mots de passe divulgués dans Supabase Auth.

### 2026-11-24 · L2-08, L3-08, P-02 · Recettes internes des lots 2 et 3, performance finale · PR #138
- Ajouté : `docs/RECETTE.md`, recette interne des lots 2 et 3 (scénarios reliés aux parcours automatisés ; suite complète 491 verts, 0 échec ; axe sans violation sérieuse ; 58 fichiers de permissions verts) et mesure finale de performance (LCP 1,95 à 2,1 s, CLS 0, accessibilité 100).
- Planning : L1-30 (toutes ses sous-tâches faites), L2-08, L3-08, P-02 et P-05b (mise en ligne du 22 novembre) cochées. Tags `v2.0.0-lot2` et `v2.0.0-lot3` à poser par Younes.

### 2026-11-24 · L1-30b · PR #137
- Ajouté : « Résumé du jour » sur le tableau de bord du back office (`/admin`), sous la salutation : 5 lignes au plus rédigées par l'assistant (`MODELS.smart`, prompt `core/ai/prompts/admin-daily-brief.md`) à partir des chiffres lus en code avec la session de l'admin (annonces à valider et attente de la plus ancienne, dossiers, signalements, messages clients non lus, interventions du conseiller, justificatifs de financement et pièces d'identité à contrôler, fichiers de pièces d'identité à supprimer, offres en attente ; sur 24 h : inscriptions, formules vendues, offres envoyées). Le modèle ne lit pas la base et ne cite que ces chiffres ; une phrase quand rien n'attend.
- Ajouté : cache d'une heure pour toute l'équipe (table `admin_daily_briefs`) ; le tableau de bord s'affiche sans l'attendre (la carte le demande après coup, squelette pendant la rédaction) ; « Régénérer » écrit un nouveau résumé 5 minutes au moins après le dernier (vérifié en code et par la base) ; en erreur, une phrase discrète, les chiffres restent.
- Ajouté : journal de l'assistant sous `ai_conversations.kind = 'daily_brief'` (contexte équipe seulement), « Résumé du jour » dans le journal de `/admin/assistant` ; `AI_MOCK=1` rend un texte fixe.
- Migration : `20261124130000_admin_daily_brief.sql` (table, RLS équipe seulement, ni modification ni suppression par un client, genre du journal élargi).
- Tests : `tests/unit/admin/daily-brief.test.ts`, `supabase/tests/rls_admin_daily_brief.sql` (27 cas, cinq comptes et visiteur), `tests/e2e/admin-daily-brief-live.spec.ts` (projet « seed-mutations »).
- Docs : `DECISIONS.md` (2026-11-24), `SPEC-V2.md` 17, `DESIGN.md` (L1-30b), `PLANNING.md`, `GUIDE-BACK-OFFICE.md` (et son PDF).

### 2026-11-24 · L1-16b · PR #136
- Ajouté : carte de la recherche, regroupement des pastilles qui se chevauchent au dézoom (au-delà de 3, pastille ronde navy avec le nombre, « 4 biens, zoomer », clic = zoom sur ses biens), sans dépendance (`core/maps/cluster.ts`, recalculé à chaque zoom).
- Ajouté : « Rechercher dans cette zone » après un déplacement de la carte : la liste se limite à la zone vue (`bbox=sud,ouest,nord,est` dans l'adresse, validé par Zod, passé à `search_listings`), combinée aux filtres, comptée dans « Voir N biens », retirée seule par « Retirer la zone » (à côté du compteur « 12 biens dans cette zone de la carte » et dans l'état vide), ou avec « Effacer les filtres » ou un autre lieu.
- Tests : unitaires (regroupement, zone de l'adresse, `p_bbox`) ; E2E de la carte (regroupement, recherche dans la zone, `bbox` dans l'adresse), doublure de Google Maps avec `getBounds` et « idle ».
- Docs : `DESIGN.md` 8, `SPEC-V2.md` 8.4, `DECISIONS.md` (2026-11-24), `PLANNING.md`.

### 2026-11-24 · L1-30e · PR #135
- Ajouté : « Modifier l'annonce » sur la fiche d'une annonce du back office (en relecture, en ligne, en pause ou suspendue) : titre, prix et description, avec un motif obligatoire envoyé au vendeur ; le statut ne change pas ; seuls les champs changés sont envoyés (une modification plus récente du vendeur n'est jamais écrasée) ; « Rien n'a changé » quand les valeurs sont les mêmes.
- Ajouté : fonction `listing_admin_edit` (`security definer`, `is_admin()`), colonne `listing_revisions.reason` ; chaque champ changé entre dans l'historique de L1-35, par l'admin, avec le motif (aussi pour une annonce en relecture ou suspendue), et dans `audit_log` (`listing.admin_edit`, « Modifiée par l'équipe » dans l'historique de la fiche).
- Ajouté : notification `listing.team_edited` au vendeur (cloche et email « Nous avons modifié votre annonce », champs changés, prix avant et après, motif) ; le motif s'affiche sous la ligne dans l'historique de l'onglet Annonce, aussi pour une annonce en relecture modifiée par l'équipe.
- Sécurité : seul un admin appelle la fonction ; RLS inchangée (la politique `listings_update_admin` de L1-04 reste, signalé dans `DECISIONS.md`).
- Migration : `20261124120000_admin_listing_edit.sql`.
- Tests : `tests/unit/admin/listing-edit.test.ts`, `tests/unit/listings/revision.test.ts`, `tests/unit/notifications/bell.test.ts`, `tests/unit/notifications/emails.test.ts`, `supabase/tests/rls_admin_listing_edit.sql` (cinq comptes et anonyme), `tests/e2e/admin-listing-edit-live.spec.ts` (projet « seed-mutations »).
- Docs : `DECISIONS.md` (2026-11-24), SPEC 4, 10 et 17, `DESIGN.md` (12.13, L1-30e), `GUIDE-BACK-OFFICE.md` (« Valider une annonce »), `BACKLOG-V3.md` (photos), `PLANNING.md`.

### 2026-11-24 · L3-07b · Tâches du lot 3 dans le moteur d'étapes · PR #134
- Corrigé : « Documents à préparer identifiés » et « Diagnostics nécessaires identifiés » ne se cochaient jamais (aucun écran ne les déclarait) : l'ouverture de l'onglet « Documents » par le vendeur les coche.
- Ajouté : la prochaine action et la liste des tâches mènent à l'onglet « Documents » (pièces, diagnostics, dossier notaire complet) et à l'onglet « Visites » (créneaux de visite ouverts).
- Tests : `tests/unit/properties/next-action.test.ts`. Aucune migration.
### 2026-11-24 · Fiche du bien en deux colonnes (demande de Cédric) · PR #133
- Modifié : à partir de 1 024 px, la fiche du bien du vendeur (`/vendeur/biens/[id]` et ses rubriques) occupe 1 216 px en deux colonnes : à gauche, le bien dans une carte (chiffres deux par deux), les rubriques en liste latérale avec leurs icônes, puis les actions du statut ; à droite, ce que veut dire le statut et le contenu de la rubrique. Sous 1 024 px, rien ne change (même ordre, une seule arborescence).
- Ajouté : `LinkTabs` accepte `aside` (liste latérale à partir de 1 024 px) et une icône par onglet ; jeton `max-w-lk-space` (1 216 px).
- Docs : `DESIGN.md` (13, « Fiche du bien en deux colonnes »), `DECISIONS.md` (2026-11-24).

### 2026-11-24 · Médiateur de la consommation (Q32) · PR #132
- Ajouté : le médiateur de Leenkey, le CM2C (Centre de la Médiation de la Consommation de Conciliateurs de Justice, 49 rue de Ponthieu, 75008 Paris, www.cm2c.net, 01 89 47 00 14), dans `lib/config/sales.ts`, l'article 16 des CGV, l'article 8 des mentions légales, le récapitulatif de commande et l'email de formule activée.
- Modifié : CGV en vigueur depuis le 24 novembre 2026 (`cgvVersion` 2026-11-24 : les commandes suivantes enregistrent cette version).
- Modifié : en production, les formules payantes s'ouvrent à la commande dès que la clé secrète Stripe est posée ; sans elle, elles restent annoncées comme pas encore ouvertes.
- Tests : `tests/unit/billing/orders.test.ts`, `tests/e2e/legal.spec.ts` (date des CGV).

### 2026-11-24 · Fiche technique du bien à la visite confirmée (demande de Cédric) · PR #131
- Ajouté : PDF « Fiche technique du bien » à `/visites/[id]/fiche-technique`, dessiné à la demande avec le moteur du PDF de l'offre (rien n'est stocké) : titre, référence, prix et commune de l'annonce, date et heure de la visite, caractéristiques renseignées de la page de l'annonce (surfaces, pièces, étage, année, chauffage, classes DPE et GES, charges, taxe foncière, lots), mentions réglementaires. Les chiffres du DPE seulement si `dpe_rules.figures_public` ; jamais son numéro ni sa date.
- Ajouté : lien « Fiche technique du bien (PDF) » sur la page de la visite de l'acquéreur (visite réservée, non annulée, annonce en ligne) et dans son email « Visite confirmée » (lien vers le site, connexion demandée ; jamais une pièce jointe).
- Sécurité : lue par l'acquéreur de la visite, le vendeur du bien et l'équipe (RLS de `visits`, session de l'appelant) ; 404 pour tout autre compte, pour une visite annulée et pour une annonce hors ligne. L'adresse exacte y figure seulement pour qui la lit déjà sur la page de la visite (`visit_address`).
- Tests : `tests/unit/visits/sheet.test.ts`, `tests/unit/notifications/emails.test.ts` (lien de l'acquéreur, rien pour le vendeur), `tests/e2e/visit-sheet-live.spec.ts` (projet « seed-mutations »).
- Migration : aucune.
- Docs : `DECISIONS.md` (2026-11-24 et Q103), `SPEC-V2.md` (sections 14 et 18), `BACKLOG-V3.md`.
### 2026-11-24 · DDT déposé en une fois, niveau A (demande de Cédric) · PR #130
- Ajouté : dans l'onglet « Documents » d'un bien, les diagnostics forment un groupe « Diagnostics » de « Documents du bien », avec en première action « Déposer mon DDT (un seul fichier) » : le vendeur dépose une fois le fichier unique de son diagnostiqueur et coche les diagnostics qu'il contient, parmi les lignes de diagnostic demandées pour ce bien (cochées au départ sauf les lignes « Non concerné », une au moins). Un seul DDT par bien à la fois.
- Ajouté : chaque ligne cochée compte comme fournie (« Fourni dans votre DDT », avec le lien vers le fichier) dans tous les comptes : catégorie, étape, « Dossier notaire : x / y », tâche « Dossier notaire complet », proposition `file_incomplete`. « Modifier les diagnostics couverts » ; retiré, le DDT rend ses lignes (« À déposer » ou « Non concerné »). Déposer un diagnostic seul reste possible.
- Ajouté : partagé, le DDT est un seul document ; « Partager les diagnostics » le comprend ; l'acquéreur lit « Dossier de diagnostics (DDT) » et « Diagnostics indiqués par le vendeur : … ».
- Modifié : l'assistant lit le DDT comme un seul document (règles génériques, une phrase de plus pour citer chaque diagnostic présent ; mêmes limites : 100 pages, plafonds de la file). Pas d'« À actualiser » sur une ligne couverte par le seul DDT. Aucun fait public n'est tiré d'un DDT : rien ne s'affiche sur l'annonce à partir de lui.
- Modifié : nouvelle valeur d'enum `document_type` : `ddt` ; colonne `documents.covers` (les diagnostics d'un DDT), écrite par `document_add` et `document_coverage_set`, jamais par un client ; `shared_documents()` rend `covers`. RLS existante inchangée (`grant select (covers)` : le vendeur, l'équipe, un acquéreur pour un document partagé avec lui). `document_public_facts_set` et `public_document_facts` écartent le DDT. Index `documents_one_ddt` ; `account_export` donne `covers`.
- Corrigé : dans « Demandes d'accès » de l'onglet « Documents », la confirmation d'une réponse (« 1 document partagé. », « Demande refusée. ») reste affichée à la place de la demande ; elle disparaissait avec sa carte dès que l'onglet se relisait.
- Modifié : `SPEC-V2.md` (sections 4 et 15), `DESIGN.md` (13, onglet « Documents »), `DECISIONS.md` (2026-11-23, Q102), `BACKLOG-V3.md` (niveau B restant).
- À faire avant la mise en production : essayer l'analyse sur un vrai DDT (temps de lecture d'un gros fichier).
- Tests : `tests/unit/sale-file/ddt.test.ts` (comptes avec un DDT qui couvre tout, une partie, rien ; retrait ; appartement en copropriété et maison ; schémas), `supabase/tests/rls_ddt.sql` (32), `tests/e2e/ddt-live.spec.ts` (dépôt, coche, comptes, modification, partage, retrait ; projet Playwright « seed-ddt », après les specs qui comptent le dossier de LK-0001).
- Migration : 20261123150000_document_type_ddt.sql, 20261123150100_ddt_coverage.sql
### 2026-11-23 · P-04 · Guide du back office · PR #129
- Ajouté : `docs/GUIDE-BACK-OFFICE.md`, le guide de l'équipe pour le back office tel qu'il est en ligne : accès, menu, cloche et emails de l'équipe, tableau de bord, validation d'une annonce (pré-analyse, DPE, refus avec motif, suspension, mise en conformité et suppression), utilisateurs, dossiers et signalements, messages clients et interventions du conseiller, offres (lecture seule, cadre « loi Hoguet »), justificatifs de financement, pièces d'identité, formules et rétractations, assistant, export, limites et questions fréquentes. Libellés repris de l'interface.
- Ajouté : `docs/GUIDE-BACK-OFFICE.pdf` (11 pages A4, charte D, Sora, sommaire cliquable, pages numérotées) et `npm run guide:pdf` (`scripts/guide-pdf.mjs`) qui le régénère depuis le Markdown avec le Chromium de Playwright, sans dépendance nouvelle (`PLAYWRIGHT_CHROMIUM_PATH` comme pour les tests E2E).
- Corrigé : deux textes périmés du back office retirés (« Les offres en attente s'ajouteront ici », « Les offres s'ajouteront à cette fiche avec le lot 2 ») : les offres y sont depuis le lot 2.
- Aucun changement de base.

### 2026-11-23 · Vérification d'identité avant visite (demande de Cédric) · PR #128
- Ajouté : un acquéreur dépose une pièce d'identité (carte d'identité, passeport ou titre de séjour ; PDF ou image, mêmes limites que le justificatif de financement) depuis « Mon projet d'achat » (`/acquereur/profil#identite`) et depuis la réservation d'une visite quand elle manque. Statuts « Pièce d'identité non déposée », « Pièce d'identité déposée », « Identité vérifiée par Leenkey » (jamais « validé »). Une pièce en attente se remplace ou se retire ; rien n'est lu ni gardé de la pièce (ni numéro, ni date de naissance).
- Ajouté : réserver un créneau demande une pièce déposée, sans attendre le contrôle de l'équipe (`visit_book`) ; la page de réservation affiche le dépôt à la place des créneaux tant qu'elle manque. Une visite déjà réservée n'est jamais annulée.
- Ajouté : back office, section « Pièce d'identité » de la fiche d'un compte et entrée « Pièce d'identité à vérifier » du tableau de bord : fichier ouvert par une URL signée de 10 minutes, « Marquer comme vérifiée » ou « Refuser » avec un motif que l'acquéreur lit, note interne, chaque action dans `audit_log`. Le fichier est supprimé dès la décision (et dès qu'une pièce est retirée ou remplacée) ; « Supprimer le fichier » si la suppression a échoué.
- Ajouté : l'acquéreur est prévenu par la cloche et par email (`identity.checked`, `identity.refused`, avec le motif d'un refus).
- Ajouté : le vendeur voit, dans l'onglet « Visites », un libellé pour les acquéreurs qu'il a invités ou qui ont réservé (« Identité vérifiée par Leenkey », « Pièce d'identité déposée, en cours de vérification », « Pièce d'identité non déposée »), jamais le fichier ni le type (`buyer_identity_for_seller`, composant `IdentityLabel`).
- Modifié : l'export du compte contient les métadonnées des pièces d'identité ; la fermeture retire une pièce en attente et supprime son fichier aussitôt ; l'anonymisation supprime les lignes (et les fichiers s'il en restait). Seed : `buyer_c` a une identité vérifiée (sans fichier).
- Ajouté (revue) : aucun fichier ne reste derrière. Avant chaque dépôt, le dossier de l'acquéreur est vidé de tout fichier qui n'est pas celui de la pièce en attente ; « À traiter » liste les pièces vérifiées, refusées ou retirées dont le fichier est encore stocké (« Fichier d'une pièce d'identité à supprimer ») ; la tâche `/api/cron/anonymize-deleted` supprime ces fichiers et ceux jamais déclarés depuis plus d'une heure. L'ouverture d'un fichier par l'équipe est tracée (`identity.opened`) ; le motif d'un refus n'est plus recopié dans `audit_log` ; le vendeur ne lit le libellé que pour une invitation encore valable ou une visite non annulée.
- Sécurité : table à part, jamais lue par l'assistant ni par l'analyse des documents (test) ; la note de l'équipe et l'auteur de la décision ne sont pas lisibles par un client (lecture par colonne) ; textes légaux inchangés (Q101).
- Tests : `supabase/tests/rls_identity_documents.sql` (121), `tests/unit/buyers/identity.test.ts`, `tests/e2e/identity-check-live.spec.ts` ; `rls_visits.sql` et `rls_visit_flow.sql` donnent une pièce à leurs acquéreurs (`tests.identity`).
- Migration : `20261123130000_identity_documents.sql` (enums `identity_document_type` et `identity_status`, table `identity_documents`, 4 politiques de stockage ; `visit_book`, `account_export`, `account_anonymize`, `account_close` et `account_files` recopiées avec ce seul ajout).
- Docs : `DECISIONS.md` (2026-11-23 et Q101), `SPEC-V2.md` (sections 4, 5, 14, 17, 19, 21), `DESIGN.md` (10.2), `CLAUDE.md` (section 7), `BACKLOG-V3.md`.
- À faire après la fusion : appliquer la migration à la préprod (`npm run db:migrate:staging`), puis **rejouer le seed** (`npm run db:seed:staging`, idempotent) : sans la pièce vérifiée de `buyer_c`, ce compte de test ne peut plus réserver de visite (recette, `visits-live`). En production, rien à rejouer : il n'y a pas de compte de seed ; les acquéreurs déposent leur pièce avant leur prochaine réservation, les visites déjà réservées restent.

### 2026-11-23 · Emails à la charte de la V2 · PR #127
- Modifié : tous les emails du site (gabarit commun `EmailLayout`) et les quatre modèles d'authentification de Supabase (`supabase/templates/` : confirmation, mot de passe oublié, changement d'adresse, mot de passe modifié) à la charte D : bandeau de tête nuit avec « Leenkey » en blanc, bouton en pilule au dégradé bleu-violet (bleu plein là où le dégradé n'est pas rendu), Sora avec repli Arial, carte au rayon de 16 px sur fond `#F1F5F9`. Textes, liens et sujets inchangés.
- Corrigé : sur un écran étroit, le libellé long d'un bouton des modèles d'authentification passait sur deux lignes très écartées.
- Inchangé : rapport PDF, PDF de l'offre, image de partage, emails de l'estimateur repris de la V1.
- À faire à la main : coller les quatre modèles et leurs sujets dans Supabase (Authentication → Emails), en préprod et en production (`docs/MISE-EN-LIGNE.md`).
### 2026-11-23 · Bandeau des cookies sur ordinateur · PR #126
- Corrigé : à partir de 1 024 px, le bandeau des cookies du premier passage est une barre fine au bas de l'écran, sur toute la largeur ; il ne recouvre plus la carte de recherche de l'accueil (constat fait sur leenkey.fr après la mise en production). Textes et boutons inchangés ; téléphone, tablette et « Vos préférences » inchangés.
- Modifié : `DECISIONS.md` (mise en production du 23 novembre : 63 migrations, branche `production` = `4045ca5`).
- Tests : `tests/e2e/consent.spec.ts` (à 1 024, 1 280 et 1 440 px : la barre tient toute la largeur, au bas de l'écran, 130 px au plus, sous l'action de l'accueil ; « Refuser » et « Accepter » de même taille).

### 2026-11-23 · Interventions du conseiller : demande, motif, compteur (demande de Cédric) · PR #125
- Ajouté : « Demander une intervention » pour le vendeur d'un bien dont la formule comprend un conseiller et vend des interventions : page `/vendeur/biens/[id]/intervention` (compteur « 2 interventions utilisées sur 4 », « Rendez-vous initial : à planifier / planifié / fait » à part, motif obligatoire parmi six, message, « Vos demandes » avec leur statut), entrée depuis la carte « Mon conseiller Leenkey » de « Ma vente » et depuis la conversation avec le conseiller (ligne au-dessus du champ). La demande est aussi le message du vendeur dans cette conversation ; tous les comptes admin sont prévenus (cloche et email de l'équipe, « Demande d'intervention de … »).
- Ajouté : le nombre d'interventions d'une formule est lu en base (`plans.advisor_interventions` : 4 pour Accompagné, 6 pour Sérénité, posé par le seed des formules), jamais déduit d'un nom de formule. Une intervention compte quand l'équipe la marque faite ; une demande en attente, planifiée ou annulée ne compte pas, le rendez-vous initial non plus ; une demande en cours retient l'une des interventions restantes (jamais plus de demandes en cours que d'interventions à donner). Après un passage à Sérénité : 6, les interventions déjà faites restent comptées.
- Ajouté : à la limite, la demande est refusée et la page le dit ; écrire au conseiller reste possible (la messagerie n'est jamais fermée) ; la formule supérieure est proposée par « Voir les formules » quand elle vend plus d'interventions.
- Ajouté : back office, onglet « Interventions » de « Messages clients » (`/admin/messages/interventions`) : demandes et rendez-vous initiaux à planifier, filtres « À traiter », « Faites », « Annulées », « Toutes », compteur du bien sur chaque entrée, « Planifiée », « Faite », « Annulée » avec une note interne facultative (jamais lue par le vendeur), chaque action dans `audit_log`.
- Ajouté : une demande en cours est annulée quand l'annonce est supprimée ou le compte fermé ; à l'échéance ou au remboursement de la formule, elle quitte « À traiter » et ne retient plus d'intervention. Avant la fin du délai de rétractation (commande sans démarrage immédiat), la page du vendeur et le back office disent la date de début de l'accompagnement au lieu d'un délai de réponse.
- Modifié : la notification d'une demande reste non lue pour l'équipe jusqu'à ce que la demande soit planifiée, faite ou annulée (ouvrir la conversation ne suffit plus) ; l'email de l'équipe dit « Demande d'intervention » même quand un autre message a suivi la demande.
- Modifié : `account_export` donne les demandes d'intervention des biens du compte ; `account_anonymize` efface leur message et la note de l'équipe.
- Tests : pgTAP `rls_advisor_interventions.sql` (87), unitaires `tests/unit/advisor/`, parcours E2E `advisor-interventions-live` (projet « seed-mutations », qui nettoie après un échec) ; `advisor-live` choisit sa ligne de la boîte partagée par sa référence.
- À faire après la fusion : rejouer le seed des formules en préprod et en production (`npm run db:seed:reference:staging`, puis `:prod` sur go de Younes) : sans lui la colonne est vide et rien ne s'affiche.
- Migration : 20261123110000_advisor_interventions.sql (colonne `plans.advisor_interventions`, enums `advisor_intervention_status` et `advisor_intervention_reason`, table `advisor_interventions` et ses politiques, fonctions `advisor_intervention_summary`, `advisor_intervention_request`, `admin_advisor_interventions`, `admin_advisor_interventions_open`, `admin_advisor_intervention_set`, `admin_advisor_initial_meeting` ; `account_export`, `account_anonymize`, `listing_delete_apply`, `account_close` et `conversations_read_notifications` recréées)
### 2026-11-23 · Dossier de vente par catégories et par étapes (demande de Cédric) · PR #124
- Modifié : onglet « Documents » d'un bien, la liste des pièces en trois catégories, « Documents du bien », « Documents de copropriété » (appartement ; maison ou autre bien dont la fiche indique un nombre de lots), « Documents pour le notaire », chacune avec son compte (« 4 sur 11 ») ; chaque pièce dit quand elle sert : « Dès la mise en vente », « Avant le compromis », « Avant la signature ».
- Ajouté : « Les étapes de votre dossier » : l'avancement de chaque étape (« 3 sur 9 pièces »), l'étape en cours et ses pièces à déposer nommées en premier (trois au plus, puis « et N autres ») ; filtre de la liste par étape (dans l'adresse, `?etape=`).
- Ajouté : pièces « Plan pluriannuel de travaux » et « État daté fourni par le syndic » ; factures et justificatifs de travaux demandés aussi pour un appartement ; ligne facultative « Documents complémentaires » (le type « Autre document » du dépôt prend ce nom) ; encart « À préparer pour votre notaire » (pièces d'identité et situation des vendeurs : aucun dépôt sur Leenkey).
- Modifié : libellés des pièces repris de la demande (« Mesurage loi Carrez », « Factures et justificatifs de travaux », « PV des assemblées générales des 3 dernières années », « Fiche synthétique de copropriété », « Carnet d'entretien », « Informations financières et charges de copropriété »).
- Modifié : « Dossier notaire : x / y pièces » et la tâche « Dossier notaire complet » comptent les pièces demandées jusqu'au compromis (appartement : 18 ; maison : 11 ; terrain : 4) ; l'état daté, demandé avant la signature, ne les retient pas. Le déclencheur `file_incomplete` compte les mêmes pièces.
- Modifié : la mention « Cette liste est une aide… » se lit une fois, sous le compteur.
- Inchangé : « Non concerné » avec motif, « À actualiser », aide à la lecture de l'assistant, partage avec les acquéreurs, demandes d'accès ; ouvert aux trois formules.
- Migration : 20261123100000_document_types_sale_file.sql (`document_type` : `plan_pluriannuel_travaux`, `etat_date`)
- Tests : `tests/unit/sale-file/checklist.test.ts`, `tests/unit/sale-file/documents-config.test.ts` (catégories, étapes, comptes par catégorie et par étape, étape en cours, maison avec ou sans copropriété, « Non concerné », document retiré, dossier notaire sans l'état daté), `tests/e2e/sale-file-live.spec.ts` (catégories, étapes, filtre, encart du notaire, maison hors copropriété ; comptes lus au départ et vérifiés par écart, le test reprend son DPE et son « Non concerné »).
- Questions : Q99 (`DECISIONS.md`).

### 2026-11-23 · Accueil sur ordinateur : piste A (retour de Cédric) · PR #123
- Modifié : premier écran de l'accueil à partir de 1 024 px, en deux colonnes sur la nuit : à gauche la pastille, le titre, le sous-titre, la carte de recherche (onglets, champ, action, « Gratuit · 2 minutes · … ») dans la colonne, puis les accès directs ; à droite la photo dans un cadre arrondi, de la hauteur de la colonne. La carte de recherche ne chevauche plus le bas du bandeau sur ordinateur ; plus de bande vide au milieu (colonne de gauche de 640 px à partir de 1 280 px, la photo prend le reste).
- Modifié : la carte « Exemple » chevauche le coin bas gauche de la photo (dès 1 024 px) ; elle monte en place une fois, une jauge fine sous le montant se remplit une fois, puis la carte flotte doucement ; sans mouvement avec `prefers-reduced-motion` et à l'impression. CSS seul.
- Modifié : dans la colonne, le champ et l'action de la carte de recherche l'un sous l'autre (« Acheter » : les trois segments, puis « Rechercher ») ; la carte garde sa hauteur d'un onglet à l'autre ; titre de l'accueil 44 px à partir de 1 280 px (52 px avant), 34 px de 1 024 à 1 279 px.
- Retiré : la courbe (« ondulation ») qui découpait la photo à partir de 1 024 px.
- Inchangé : textes, liens, comportement de la carte de recherche ; téléphone et tablette (moins de 1 024 px).
- Tests : `tests/e2e/home.spec.ts` (à 1 024, 1 280 et 1 440 px : la carte de recherche sous le texte, à gauche de la photo, dans le bandeau ; la carte « Exemple » sur le coin bas gauche ; aucun débordement horizontal ; la photo ne bouge pas d'un onglet à l'autre), `tests/e2e/site-motion.spec.ts` (effet de la carte, immobile en mouvement réduit).

### 2026-11-22 · Suppression d'une annonce et mise en conformité (demande de Cédric) · PR #122
- Ajouté : « Supprimer l'annonce » sur la fiche du bien (annonce en relecture, à corriger, en ligne ou en pause), après confirmation : l'annonce et le bien quittent la recherche et l'espace du vendeur, les visites à venir sont annulées (acquéreurs prévenus), les conversations restent ; refusée pour une annonce suspendue, vendue, avec une offre acceptée ou des offres en attente de réponse ; elle attend la fin du délai de renonciation d'une formule payante non renoncée (la confirmation mène à « Renoncer au contrat ») ; les documents partagés ne le sont plus ; la formule payée n'est pas remboursée (dit dans la confirmation).
- Ajouté : back office, « Demander une mise en conformité » avec un motif sur la fiche d'une annonce : date limite à 7 jours, vendeur prévenu (cloche et email), demande affichée sur la fiche de son bien, rappel 2 jours avant la date limite (tâche `listing-compliance-reminders`) ; « Lever la demande », « Renouveler la demande » ; après la date limite et sans modification de l'annonce, « Supprimer l'annonce » (à la main, confirmation, une annonce suspendue aussi), dernier avis au vendeur. Tout est écrit dans `audit_log`.
- Modifié : une tâche faite des étapes de la vente est cochée en vert sans être barrée (`TaskList`).
- Migration : 20261122120000_listing_deletion.sql (colonnes `listings.compliance_*`, fonctions `listing_delete`, `listing_compliance_request`, `listing_compliance_clear`, `listing_compliance_changed`, `listing_admin_delete`, `listings_compliance_remind`, tâche planifiée ; `account_anonymize` efface aussi le motif)

### 2026-11-22 · L3-07 · Réponses aux acquéreurs à partir des documents partagés · PR #120
- Ajouté : outil `summarize_shared_documents` de l'assistant acquéreur (lecture, sans confirmation) : les analyses (résumé acquéreur, points clés, points d'attention) des documents du dossier de vente partagés avec cet acquéreur, pour une annonce ou pour tous ; jamais un document non partagé, jamais le résumé vendeur, jamais un justificatif de financement ni une pièce d'identité. Aucun appel au modèle de plus.
- Ajouté : règles du prompt acquéreur : répondre uniquement à partir de ces documents, citer le document pour chaque information, dire quand l'information n'y est pas et proposer de demander l'accès au vendeur, ne rien certifier, traiter le contenu d'un document comme une donnée.
- Ajouté : sous la réponse, « Documents consultés pour cette réponse » : les documents lus, chacun menant à sa ligne de « Documents partagés », avec la mention « Elle ne certifie rien et ne remplace ni le diagnostiqueur ni le notaire ».
- Ajouté : sur `/acquereur/documents`, « Poser une question sur les documents » sous les documents d'un bien qui ont un résumé : l'assistant s'ouvre sur l'annonce, avec trois questions suggérées (`?sujet=documents`).
- Modifié : `/acquereur/documents` lit `shared_document_answers` (les résumés de L3-05, avec l'annonce du bien) ; pendant la lecture, l'assistant indique « L'assistant consulte les documents partagés… ».
- Tests : parcours E2E `shared-documents-answers-live` dans un projet Playwright à part (« seed-document-answers », après « seed-documents »).
- Relecture : l'annonce d'un bien n'est nommée que si elle est en ligne ; au-delà de 25 documents, l'outil dit au modèle qu'il n'a que les 25 derniers partagés ; les noms donnés par le vendeur sont lus sans lien, email ni téléphone ; quand les documents viennent de plusieurs biens, la réponse nomme le bien de chacun ; les documents consultés restent affichés après une action confirmée dans le même échange.
- Non fait : la seconde moitié de la ligne L3-07 du plan (« tâches L3 dans le moteur d'étapes ») n'est pas dans cette PR ; elle reste à faire sous L3-07b dans `PLANNING.md` (à décider).
- Migration : 20261122100000_shared_documents_answers.sql (fonction `shared_document_answers`)

### 2026-11-21 · L3-05 · Analyse des documents par l'assistant · PR #118
- Ajouté : chaque document déposé dans le dossier de vente est lu par l'assistant (tâche planifiée `/api/cron/analyze-documents`, toutes les 5 minutes, 3 documents par passage, modèle `MODELS.smart`, PDF et images lus tels quels, 100 pages au plus) : résumé pour le vendeur, points clés, points d'attention, résumé pour l'acquéreur à qui le document est partagé (`/acquereur/documents`), avec la mention « Aide à la lecture générée automatiquement. Elle ne remplace ni le diagnostiqueur ni le notaire. » ; « Lancer » ou « Relancer l'analyse » (3 par jour et par document ; les documents déjà déposés ne sont lus que sur demande) ; alerte « Document à vérifier » (illisible, incomplet, mauvais type), notification et email `document.needs_attention` ; pièces « À actualiser » d'après la date lue (durées provisoires, Q93) ; « Afficher sur l'annonce » : des faits choisis par le vendeur, jamais un texte de l'assistant (valeurs de listes fermées et nombres), apparaissent dans « Ce que vous savez avant de visiter ».
- Ajouté : bornes de coût sur 24 heures glissantes (40 documents envoyés par bien, 60 par propriétaire, 500 pour le site), documents retirés compris.
- Modifié : l'affichage des faits sur l'annonce (`public_facts_approved_at`) ne s'écrit plus par une mise à jour directe du vendeur mais par `document_public_facts_set` ; politiques restrictives de plus sur `ai_conversations` et `ai_messages` (un compte n'écrit pas dans le journal d'une tâche planifiée : analyses de documents et résumés d'annonce).
- Migration : 20261121120000_document_analysis.sql
### 2026-11-21 · Ajustements de l'offre d'achat (réponses de Cédric) · PR #119
- Ajouté : l'adresse exacte du bien dans l'offre et son PDF, figée à l'envoi ; lue par le vendeur, l'équipe et l'acquéreur dont une visite du bien est confirmée ou faite (sinon la commune, et une phrase qui le dit).
- Ajouté : précisions obligatoires quand l'acquéreur coche « Obtention d'une autorisation particulière » ; ligne « Conditions de l'offre » dans le récapitulatif d'acceptation du vendeur.
- Ajouté : l'équipe est prévenue dès qu'une offre est reçue sur une vente dont la formule comprend un conseiller (`offer.received_team`, cloche et email groupé) ; l'acquéreur est prévenu quand son justificatif de financement est contrôlé (`financing.checked`) ; l'auteur d'un signalement quand il est clos (`report.handled`).
- Modifié : justificatif de financement contrôlé « sous 48 h » ; son fichier est supprimé après le contrôle (le statut, le type et la date du contrôle restent) ; aucun délai de rétractation affiché pour une acquisition en SCI ; l'aide de l'avant-contrat dit au vendeur qu'après une signature électronique le délai court à compter du lendemain (calcul inchangé) ; l'anonymisation d'un compte vendeur efface l'adresse figée de ses offres reçues ; « Supprimer le fichier » d'un justificatif contrôlé dont le fichier est resté.
- Migration : 20261121160000_offer_adjustments.sql (table `offer_property_addresses`, fonctions `offer_property_address` et `financing_document_file_removed`, colonne `financing_documents.file_deleted_at`, politique de stockage `documents_financing_delete_checked`)

### 2026-11-21 · L3-06 · PR #116 · Alertes acheteur
- Ajouté : « Créer une alerte » sur la recherche (à côté de « Filtres » et dans l'état vide, dès qu'il y a un critère) : nom proposé depuis les critères, confirmation avec le lien vers les alertes ; un visiteur se connecte puis revient à sa recherche.
- Ajouté : page « Mes alertes » (`/acquereur/alertes`) : nom, critères, « Voir les biens », interrupteur actif / en pause, renommer, supprimer avec confirmation, compteur « x / 5 » ; lien depuis l'accueil acquéreur ; la cloche vide de l'acquéreur mène à la recherche (« Créer une alerte »).
- Ajouté : envoi quotidien `/api/cron/buyer-alerts` (tâche `buyer-alerts`, quatre passages : `0,10,20,30 5 * * *`) : un email par acquéreur pour toutes ses alertes, 6 biens au plus ; biens similaires après une vente (même ville, ±20 % de prix, ±1 pièce), une fois par acquéreur et par bien vendu, seulement s'il a une alerte active.
- Ajouté : préférence « Alertes de recherche » dans `/compte/notifications` ; outil `create_alert` de l'assistant acquéreur (confirmation obligatoire) ; les deux emails dans `/design/emails`.
- Modifié : phrase de l'état vide de la recherche (« …ou créez une alerte pour être prévenu. »).
- Migration : 20261121100000_buyer_alerts_digest.sql (fonctions `alert_digest_queue`, `alert_digest_claim`, `alert_digest_release` et `alert_similar_queue`, table `alert_similar_sent`, tâche planifiée)
### 2026-11-21 · L3-03 et L3-09 · PR #117 · Retours de visite, déclencheurs de montée en gamme du lot 3
- Ajouté : le lendemain d'une visite qui a eu lieu, l'acquéreur et le vendeur sont sollicités une fois (cloche et email, `visit.feedback_requested`) ; sur la page de la visite, l'acquéreur donne son intérêt de 1 à 5 et un commentaire, le vendeur écrit une note pour lui-même, chacun pendant 7 jours.
- Ajouté : le vendeur lit le retour de l'acquéreur tel qu'il est donné (« Intérêt 4 / 5 » et le commentaire, ou « Retour non donné ») sur la page de la visite et dans les visites passées de l'onglet « Visites ». Ni moyenne ni classement.
- Ajouté (L3-09) : les propositions de montée en gamme `visits_no_offer` et `file_incomplete` comptent les visites passées du bien et les pièces obligatoires manquantes du dossier de vente.
- Ajouté : les tâches « Créneaux de visite ouverts » et « Première visite effectuée » de l'étape 3 se cochent seules (premier créneau ouvert, première visite qui a eu lieu), y compris pour les créneaux et visites déjà en base.
- Modifié : la note du vendeur n'est plus lisible par l'acquéreur (droits par colonne sur `visits`, export du compte compris) ; l'anonymisation d'un compte efface aussi l'intérêt donné.
- Migration : 20261121140000_visit_feedback.sql

### 2026-11-21 · Préparation de la production (P-05b) · PR #115
- Ajouté : `docs/MISE-EN-LIGNE.md` (procédure de la bascule et retour arrière) ; `npm run db:seed:reference:prod` (formules et étapes de vente seulement) ; `STRIPE_TAX_RATE`, facultative : TVA de 20 % incluse, affichée sur le reçu et la facture de Stripe.
- Corrigé : le parcours E2E du dossier de vente ne dépend plus de l'ordre des tests.

### 2026-11-20 · Tri du code : restes du modèle Lovable · PR #114
- Retiré : 39 composants `components/ui` jamais importés (il en reste 7 : badge, button, input, label, radio-group, textarea, toggle), 26 dépendances qui ne servaient qu'à eux, le dossier `.lovable/`. Aucun changement visible.

### 2026-11-20 · Réponses de Cédric : textes légaux et site · PR #113
- Modifié : CGV (version 2026-11-20) : rôle, disponibilité et interventions du conseiller, TVA de 20 % incluse, remboursement intégral en cas de rétractation ; politique de confidentialité (version 2026-11-20) : durées de conservation de Cédric ; page « Intelligence artificielle » : articles 2 à 4 ; page « Qui sommes-nous » : nouveau texte, sans chiffres ; adresse contact@leenkey.fr ; délais du conseiller (1 jour ouvré, 2 jours ouvrés) ; formules (`01_plans.sql`) ; consignes de l'assistant (aucune entremise).
- Retiré : Google Tag Manager ; la page Investir des menus, du plan du site et de l'indexation ; l'étape « documents » de l'estimateur.
- Corrigé : « Votre rapport de valorisation personnalisé est prêt ».
- Migrations : 20261120100000_advisor_delays.sql, 20261120100100_withdrawal_full_refund.sql

### 2026-11-18 · L3-04 · PR #112 · Dossier de vente
- Ajouté : onglet « Documents » de la fiche du bien : pièces par catégorie selon le type de bien, dépôt (PDF, JPEG, PNG, 20 Mo), « Non concerné » avec motif, « Dossier notaire : x / y pièces », partage avec un acquéreur (tout le dossier ou les diagnostics), demandes d'accès à accorder ou refuser.
- Ajouté : page « Documents partagés » de l'acquéreur (`/acquereur/documents`), avec la demande d'accès aux documents d'un bien avec lequel il est en contact.
- Ajouté : notifications et emails « documents partagés » et « demande d'accès ».
- Ajouté : cinq types de documents (assainissement, carnet d'entretien, fiche synthétique, pré-état daté, certificat d'urbanisme).
- Migrations : `20261118150000_document_types.sql`, `20261118150100_sale_file.sql`.

### 2026-11-18 · L3-02 · PR #111 · Visites sur invitation
- Ajouté : onglet « Visites » de la fiche du bien (créneaux ponctuels de 30, 45 ou 60 min, acquéreurs à inviter avec leur statut de financement, visites à venir et passées, annulation).
- Ajouté : bouton calendrier de la conversation, qui invite l'acquéreur ; message d'invitation avec « Réserver un créneau ».
- Ajouté : page `/visites/reserver/[jeton]` (créneaux libres groupés par jour) et page de la visite (date, adresse exacte pour la visite confirmée, « Ajouter à mon agenda », annulation jusqu'à 2 h avant) ; visites à venir sur l'accueil acquéreur.
- Ajouté : emails et notifications d'invitation, de confirmation (fichier `.ics` joint, adresse pour l'acquéreur seulement), d'annulation et de rappel la veille à 8 h.
- Ajouté : outil `propose_visit_slot` de l'assistant vendeur, qui n'écrit rien sans confirmation.
- Migration : `20261118100000_visit_flow.sql`.

### 2026-11-17 · L3-01 · PR #110 · Tables du lot 3
- Ajouté : visites sur invitation (créneaux, invitations à jeton de 7 jours, réservation, annulation, adresse révélée à la seule visite confirmée), dossier de vente (documents du bien dans le bucket privé `documents`, partages, demandes d'accès), alertes acheteur (5 au plus) : tables, permissions et fonctions, sans écran (L3-02, L3-04, L3-06).
- Modifié : export, fermeture et anonymisation du compte couvrent les nouvelles tables.
- Migrations : `20261117120000_visits.sql`, `20261117120100_sale_documents.sql`, `20261117120110_sale_documents_storage.sql`, `20261117120200_alerts.sql`, `20261117120300_account_deletion_lot3.sql`.

### 2026-11-17 · P-03 · PR #109 · Sauvegarde et restauration
- Ajouté : sauvegarde nocturne des données de la base de production, chiffrée, gardée 14 jours (action GitHub `Backup`).
- Ajouté : `npm run restore`, restauration dans un projet vide (migrations, puis données) ; procédure et test dans `docs/RECETTE.md`.

### 2026-11-17 · P-01 · PR #108 · Revue sécurité
- Corrigé : une photo dont le fichier est écrit de nouveau après son envoi n'est plus montrée au public.
- Corrigé : le compteur de vues d'une annonce et l'enregistrement d'une valorisation n'acceptent plus que le serveur du site.
- Ajouté : test de contrôle global des permissions (RLS de chaque table, fonctions, politiques, buckets, fonctions ouvertes aux visiteurs).
- Modifié : liste de contrôle `docs/SECURITE.md` cochée ; 6 points restent pour la bascule et les comptes de production.
- Migrations : `20261117100000_photo_files_unchanged.sql`, `20261117110000_site_only_writes.sql`.

### 2026-11-16 · L2-10 · PR #107 · Export et suppression du compte
- Ajouté : section « Mes données » de `/compte` : « Télécharger mes données » (fichier JSON de ce que contient le compte) et « Supprimer mon compte » (page qui explique ce qui se passe, mot de passe et case à cocher).
- Ajouté : fermeture immédiate (annonces retirées, offres en attente retirées ou refusées avec leurs auteurs prévenus, conversations fermées, toutes les sessions fermées), refusée pendant une vente en cours et pour un compte de l'équipe ; connexion refusée à un compte fermé.
- Ajouté : anonymisation au bout de 30 jours, chaque dimanche à 2 h (`/api/cron/anonymize-deleted`) : fichiers, données qui nomment la personne, connexion ; un échec prévient l'équipe dans la cloche.
- Modifié : la fermeture du compte par email sur `/compte` est remplacée par la page de suppression.
- Migration : `20261116160000_account_deletion.sql` (`profiles.anonymized_at`, `account_export`, `account_close`, `accounts_due`, `account_files`, `account_anonymize`, `account_mark_anonymized`, `account_sale_in_progress`, `account_anonymize_failed`, `profiles.anonymize_failed_at`, job `anonymize-deleted`, chemin vide permis pour un justificatif effacé).

### 2026-11-16 · L2-09 · PR #106 · Déclencheurs de montée en gamme
- Ajouté : propositions de formule en contexte, une à la fois, jamais en Sérénité, masquables pour de bon : peu de contacts (tableau de bord), annonce prête (avant « Envoyer en validation »), valorisation faite (étape du prix), offre reçue et offre acceptée (tableau de bord et page de l'offre, une par offre).
- Ajouté : mesure dans le tableau de bord du back office (affichées, ouvertes, masquées, formule commandée sous 7 jours).
- Modifié : aucune proposition tant qu'une formule payante n'est pas commandable (en production, jusqu'au médiateur).
- Migration : `20261116100000_upgrade_prompts.sql` (`upgrade_prompts.subject_id`, contrôles, écriture unique, `upgrade_prompt_record` seule voie d'écriture, `admin_upgrade_prompt_stats`).

### 2026-11-15 · L2-07 · PR #105 · Back office des offres, outil vendeur `summarize_offer`
- Ajouté : `/admin/offres`, toutes les offres envoyées avec filtres (« En attente », « Acceptées », « Refusées », « Terminées »), recherche (référence, ville, acquéreur, vendeur) et offres d'un compte depuis sa fiche.
- Ajouté : fiche d'une offre en lecture seule (parties, bien, formule, synthèse lue par le vendeur, document, PDF, journal) ; « Marquer comme analysée » pour les biens dont la formule comprend l'analyse des offres ; saisie des dates de l'avant-contrat par l'équipe pour ceux dont la formule suit la vente jusqu'à la signature.
- Ajouté : l'équipe est prévenue (cloche et email groupé) quand une offre est acceptée sur une vente avec conseiller.
- Ajouté : l'assistant du vendeur lit les offres reçues d'un bien (`summarize_offer`) et répond aux questions sur une offre, sans jamais conseiller d'accepter ou de refuser.
- Modifié : l'équipe n'enregistre l'avant-contrat à la place du vendeur que pour un bien dont la formule suit la vente jusqu'à la signature (contrôle en base).
- Migration : `20261115200000_admin_offers.sql` (fonctions `admin_offers`, `admin_offer_counts`, `admin_offer_mark_analysed` ; `offer_events_notify` prévient l'équipe ; `offer_record_precontract` exige le droit de la formule pour l'équipe).

### 2026-11-15 · L2-06 · PR #104 · Assistant acquéreur
- Ajouté : l'assistant de l'acquéreur, dans son espace (panneau à partir de 768 px, bouton à côté de la cloche sur téléphone), depuis les notifications et depuis une annonce (« Demander à l'assistant ») ; `/assistant?annonce=…` ou `?contexte=acquereur`.
- Ajouté : recherche en langage naturel (`search_listings`) : les biens trouvés s'affichent en cartes dans la conversation, avec le lien vers la recherche du site aux mêmes critères ; détails publics d'une annonce (`get_listing_public`).
- Ajouté : « Préparer mon offre » (`prefill_offer`) : le prix dit dans la conversation est écrit dans le brouillon après confirmation, puis le formulaire de l'offre s'ouvre ; rien n'est envoyé au vendeur.
- Ajouté : demande à l'équipe Leenkey depuis l'assistant acquéreur (`create_case`), relue et confirmée.
- Ajouté : `npm run ai:eval-search` (les 10 recherches de test contre le vrai modèle, hors CI) ; la page « Intelligence artificielle » décrit l'assistant acquéreur et le résumé d'annonce.
- Modifié : un brouillon d'offre qui n'a qu'un prix ouvre sa première étape à partir du compte, comme un premier brouillon.
- Migration : `20261115180000_ai_prefill_offer.sql` (fonction `ai_prefill_offer`).

### 2026-11-15 · L2-05 · PR #103 · Résumé de l'annonce par l'assistant
- Ajouté : « Résumé par l'assistant » sur la page d'une annonce en ligne (deux phrases factuelles), sous la colonne du prix sur grand écran, après la carte sur téléphone.
- Ajouté : tâche planifiée `/api/cron/listing-summaries` (toutes les 5 minutes) qui écrit les résumés demandés à la mise en ligne et à chaque modification de l'annonce ou de son bien ; journal et tokens sous le genre `listing_summary`.
- Ajouté : le résumé affiché aussi sur la fiche de l'annonce du back office, pour que l'équipe le lise.
- Migration : `20261115100000_listing_summary.sql` (`listings.summary_requested_at`, déclencheurs sur `listings` et `properties`, `public_listing_summary`, genre `listing_summary` du journal réservé à la tâche, tâche `listing-summaries`).

### 2026-11-13 · L2-04b · PR #102 · Offre d'achat : suivi de l'acquéreur
- Ajouté : « Retirer mon offre » (confirmation, « Offre retirée le … »), « Faire une nouvelle offre » (brouillon repris de l'offre, version suivante), encart après acceptation, section « Vos offres » sur l'accueil acquéreur.
- Ajouté : avant-contrat enregistré par le vendeur sur l'offre acceptée (date de signature, date de notification facultative), fin indicative du délai de rétractation pour l'acquéreur et le vendeur, tâche « Avant-contrat signé » cochée.
- Ajouté : notifications et emails `offer.withdrawn` (vendeur) et `offer.expired` (acquéreur et vendeur) ; expiration des offres planifiée toutes les heures (`pg_cron`).
- Migration : `20261114100000_offer_followup.sql` (déclencheur du journal des offres complété, date de notification bornée dans `offer_record_precontract`, tâche planifiée `expire-offers`).
- Corrigé (hors offres, trouvé par la suite E2E) : l'exemple de la cloche du catalogue `/design` n'avait plus de notification « Aujourd'hui » dans les minutes après minuit ; le test des photos rechargeait la page avant l'enregistrement de l'ordre.

### 2026-11-13 · L2-04a · PR #101 · Offre d'achat : côté vendeur
- Ajouté : carte « Nouvelle offre reçue » sur « Ma vente » (prix demandé, offre, écart, financement déclaré, justificatif, « Analyse Leenkey » par gabarits, temps restant) ; page de l'offre pour le vendeur, coordonnées des acquéreurs masquées avant acceptation ; « Consultée » à la première ouverture.
- Ajouté : écran d'acceptation `/offres/[id]/accepter` (jamais en un clic), refus avec message facultatif, « Discuter avec l'acquéreur » ; PDF pour le vendeur une fois l'offre acceptée.
- Ajouté : onglet « Offres » de la fiche du bien, avec l'historique et le journal de chaque offre.
- Ajouté : notifications `offer.received`, `offer.viewed`, `offer.answered`, emails « Offre reçue » et « Réponse à votre offre », préférence d'email « Offres d'achat » ; avis dans la conversation de l'annonce ; tâches « Offre reçue » et « Offre acceptée » cochées.
- Migration : `20261113180000_offer_reception.sql` (vue `offer_for_seller` complétée, `has_buyer_relation` étendue aux offres, déclencheur sur `offer_events`).
- Tests : permissions (`rls_offer_reception.sql`, 34 tests), unitaires (synthèse, compte à rebours, emails), E2E (`offer-live.spec.ts` étendu au vendeur).

### 2026-11-13 · L2-03 · PR #100 · Offre d'achat : formulaire, envoi, PDF
- Ajouté : « Faire une offre » sur une annonce ; formulaire en 7 étapes (acquéreur et co-acquéreurs, bien repris de l'annonce, prix et montant en lettres, financement et budget estimé, conditions, validité, déclarations), brouillon enregistré à chaque étape, relecture du document, « Envoyer mon offre au vendeur ».
- Ajouté : page de l'offre pour son acquéreur (statut, document tel qu'envoyé) et PDF « OFFRE D'ACHAT LEENKEY » dessiné à la demande depuis l'offre figée.
- Modifié : dépendance `@react-pdf/renderer` (pré-approuvée) ; police Sora embarquée pour le PDF.
- Ajouté : les textes de l'offre acceptent l'alphabet latin et ses accents ; le PDF embarque Sora et Noto Sans pour dessiner chaque lettre acceptée.
- Tests : unitaires (montant en lettres identique à la base, schémas, validité, lecture des montants, document, PDF, couverture des polices), E2E (`offer-live.spec.ts` : parcours complet, PDF, accès refusé au vendeur, à un autre acquéreur et au visiteur).

### 2026-11-13 · L2-02 · PR #99 (avec L2-01) · Justificatif de financement
- Ajouté : dépôt d'un justificatif de financement par l'acquéreur (type, date, PDF ou image) sur « Mon projet d'achat » : « Justificatif fourni » ; remplacement et retrait ; troisième étape du dossier acquéreur.
- Ajouté : contrôle par l'équipe sur la fiche de l'utilisateur (« Marquer le justificatif comme vérifié », note interne) : « Justificatif vérifié » ; ligne « Justificatif de financement à contrôler » dans « À traiter ».
- Ajouté : une offre envoyée porte le justificatif en vigueur de son acquéreur.
- Migration : `20261113150000_financing_documents.sql` (table `financing_documents`, bucket `documents` et ses politiques, fonctions de dépôt, de retrait et de contrôle).
- Tests : permissions (`rls_financing_documents.sql`, 53 tests), unitaires (lecture du fichier, validation), E2E (`buyer-profile-live.spec.ts`).

### 2026-11-13 · L2-01 · PR #99 · Offre d'achat : base de données
- Ajouté : tables `offers` et `offer_events`, référence `LK-AAAA-NNNNN` et version, fonctions d'envoi, de consultation, de réponse, de retrait, d'avant-contrat et d'expiration, gel d'une offre envoyée, vue `offer_for_seller` (données personnelles masquées avant acceptation).
- Migration : `20261113120000_offers.sql`.
- Ajouté : prix en toutes lettres écrit par la base à l'envoi (jamais saisi) ; historique d'une offre figé comme son contenu.
- Tests : permissions (`rls_offers.sql`, 81 tests : les cinq comptes et un visiteur).

### 2026-11-13 · L1-35 · PR #98 · Historique d'une annonce en ligne
- Ajouté : historique des modifications d'une annonce en ligne ou en pause (prix, titre, description, photos ajoutées ou retirées, légendes), chez le vendeur (onglet Annonce) et dans le back office ; notification « Une annonce en ligne a été modifiée » à l'équipe, dans l'application.
- Migration : `20261113100000_listing_revisions.sql` (`listing_revisions`, déclencheurs sur `listings` et `photos`, notification `listing.revised`).
- Tests : permissions (`rls_listing_revisions.sql`), unitaires (lignes de l'historique, texte de la notification), E2E (`property-edit.spec.ts`).

### 2026-11-13 · Documentation · PR #97 · Applications mobiles dans les livrables
- Modifié : l'application mobile iOS et Android entre dans les livrables (décision de Younes) ; cadrage en APP-01 (Q81), inscription Apple relancée après la bascule de leenkey.fr.

### 2026-11-12 · P-06 · PR #96 · Performance mobile
- Modifié : le bandeau des cookies est dans la page dès le premier affichage (masqué tout de suite pour un visiteur qui a déjà choisi), sans décalage de mise en page ; son texte en trois courts paragraphes.
- Modifié : les textes de l'interface découpés par partie (`lib/i18n/sections/`, `lib/i18n/sections/site/`) : une page ne reçoit plus tous les textes du site (environ 200 Ko avant compression), seulement ceux qu'elle affiche.
- Modifié : les photos sont servies par `/img` sans redirection ; la photo de l'accueil est prioritaire ; la première photo de la galerie est préchargée pour l'écran qui l'affiche seulement ; une seule police préchargée.
- Modifié : la tâche finale « Tag `v2.0.0` » devient P-07 (le numéro P-06 était pris par cette tâche depuis la recette du lot 1).
- Résultat (Lighthouse mobile, bridage réel) : LCP de la recherche 2,0 s, de l'annonce 2,0 s, de `/tarifs` et `/estimer` 1,8 s.

## v2.0.0-lot1 · 2026-11-12

Tag posé sur `a10fd4c` de `v2` (pré-release GitHub « Lot 1 : Leenkey V2 ») : le lot 1 entier, recette interne comprise (L1-32). Toutes les entrées qui suivent en font partie.

### 2026-11-12 · L1-30d · PR #94 · Assistant du back office et synthèse avant appel
- Ajouté : `/admin/assistant` : base de connaissances (fiches, recherche test, import d'un fichier de la FAQ avec calcul des embeddings), journal des conversations de l'assistant (filtres par contexte, recherche, lecture message par message avec les jetons), consommation sur 30 jours (par contexte et par jour, coût indicatif).
- Ajouté : « Synthèse avant appel » sur la fiche d'un dossier.
- Migration : `20261112140000_admin_assistant.sql` (`admin_ai_usage`, `admin_ai_conversations`, `admin_knowledge_import`, genre `case_summary`).
- Tests : unitaires (fichier de la FAQ, consommation, prompt de la synthèse), permissions (`rls_admin_assistant.sql`), E2E (`admin-assistant-live.spec.ts`).

### 2026-11-12 · L1-30d · PR #93 · Pré-analyse des annonces, export CSV, motif rédigé par l'assistant
- Ajouté : pré-analyse de chaque annonce dans le back office (pastille « Conforme » ou « À vérifier » et sa phrase dans la liste et les cartes mobiles, détail complet sur la fiche : complétude, photos, description, écart à l'analyse de valeur, DPE), calculée par des règles fixes.
- Ajouté : « Exporter CSV » de la liste des annonces telle qu'elle est filtrée.
- Ajouté : « Rédiger avec l'assistant » dans le dialogue de refus d'une annonce.
- Migration : `20261112100000_ai_rejection_reason.sql` (journal de l'assistant : motif de refus, contexte admin seulement).
- Tests : unitaires (règles de la pré-analyse, CSV), permissions (`rls_ai_rejection_reason.sql`), E2E (`admin-listings.spec.ts`).

### 2026-11-12 · L1-32 · PR #92 · Recette interne du lot 1
- Ajouté : les parcours obligatoires de la SPEC (vendeur, acquéreur, paiement, permissions) enchaînés de bout en bout dans un test E2E.
- Ajouté : `docs/RECETTE.md` complété (scénarios du lot 1, résultats de la recette interne : E2E, axe, Lighthouse, revue des permissions).
- Noté : objectif de performance mobile non atteint (tâche P-06 avant la mise en ligne) ; deux fonctions publiques hors des limites de débit (`docs/SECURITE.md`).

### 2026-11-12 · Ma vente · PR #91 · Carte du conseiller grisée en Autonomie
- Modifié : sur « Ma vente », un bien sans conseiller dans sa formule montre la carte du conseiller grisée (« Accessible avec la formule Accompagné », « Voir les formules ») au lieu de l'invitation « Échanger avec un conseiller Leenkey ».
- Tests : E2E (`advisor.spec.ts`, mobile et desktop, axe).

### 2026-11-11 · Assistant · PR #90 · Conseiller grisé en Autonomie
- Modifié : le message de limite de l'assistant ne promet plus un conseiller à un vendeur qui n'en a pas : « Écrivez à l'équipe Leenkey », bouton « Écrire à l'équipe Leenkey » (demande à l'équipe, service après-vente ouvert à tous).
- Ajouté : avec ce message, le conseiller est montré grisé (« Écrire à mon conseiller », « Accessible avec la formule Accompagné », vers les formules du bien) quand la formule n'en comprend pas ; actif, vers la conversation, quand elle en comprend un.
- Tests : unitaires (`assistantHelp`, texte du message), E2E (conseiller grisé en Autonomie, actif avec Sérénité).

### 2026-11-10 · L1-31 · PR #89 · Passage à l'humain (`create_case`)
- Ajouté : l'assistant du vendeur transmet une demande à l'équipe Leenkey (outil `create_case`) quand le vendeur demande une personne ou que le sujet est conflictuel : objet et résumé relus et confirmés avant l'envoi ; pour un bien dont la formule comprend un conseiller, il renvoie vers le conseiller.
- Modifié : à la limite du jour de la conversation avec l'assistant, le lien du message de limite n'ouvre plus la page Contact : le vendeur écrit sa demande sur place, elle devient un dossier du back office ; si la formule du bien comprend un conseiller, il est renvoyé vers sa conversation avec lui. Le même lien à la limite des suggestions (réponse suggérée, description) mène toujours à la page Contact.
- Ajouté : l'équipe est prévenue de chaque demande (notification et email groupé « Nouvelle demande à traiter ») ; sur la fiche du dossier, « Résumé de l'assistant » ou « Demande de l'utilisateur ».
- Migration : `20261110160000_create_case.sql` (`create_case`, `ai_create_case`, `security definer`, 5 demandes en cours au plus par compte, sans suppression).
- Tests : RLS (`rls_create_case.sql`, 49), unitaires (outil, demande écrite, objet, notification, email, aucun client service role dans `core/ai` ni `leenkey/ai`), E2E (demande annulée puis confirmée et lue par l'équipe, bien avec conseiller, demande écrite à la limite du jour sur téléphone).

### 2026-11-10 · L1-66 · PR #88 · DPE repris du registre de l'ADEME
- Ajouté : à l'étape 2, le numéro du DPE (13 caractères) et « Récupérer les informations de mon DPE » : les classes, la date, la consommation et les émissions viennent des données ouvertes de l'ADEME ; le vendeur vérifie et saisit les dépenses d'énergie. Numéro inconnu, registre injoignable ou DPE d'un autre code postal : dit, sans bloquer.
- Ajouté : consommation (kWh/m²/an) et émissions (kg CO₂/m²/an), demandées et contrôlées, affichées sur l'annonce seulement si la règle en base le dit (désactivé : elles désignent presque l'adresse dans les données de l'ADEME, Q78) ; DPE tertiaire pour un « Autre bien » (ni dépenses ni « consommation excessive ») ; deux motifs d'exemption de plus.
- Modifié : les règles du DPE (date plancher, validité, informations exigées, classes « excessives ») et les motifs d'exemption sont en base (`dpe_rules`, `dpe_exemption_reasons`) ; le numéro du DPE est exigé pour l'envoi en validation, la consommation et les émissions aussi pour un logement.
- Modifié : mention « Non soumis au DPE (motif : …) » ; la date du DPE n'est plus affichée sur l'annonce et son numéro ne l'est jamais (ils donnent l'adresse dans les données ouvertes de l'ADEME).
- Ajouté : dans le back office, la saisie du vendeur comparée à l'enregistrement de l'ADEME ; le motif d'une exemption inscrit dans l'historique à la publication.
- Migration : `20261110100000_dpe_registry_rules.sql` (tables, colonnes, `property_dpe_issue`, `listing_publish`, `properties_keep_dpe`, `public_listing_dpe`, sans suppression).
- Tests : RLS (`rls_dpe_registry_rules.sql`, 32 ; `rls_dpe_publication.sql`, 34), unitaires (lecture et appel du registre, action de reprise, contrôle de la fiche admin, règles, mentions, envoi), E2E (reprise par le numéro, numéro inconnu, autre code postal, DPE tertiaire, motif public, contrôle ADEME côté équipe).

### 2026-11-09 · L1-65 · PR #87 · DPE à l'envoi en validation
- Ajouté : à l'étape 2, le bloc « Diagnostic de performance énergétique (DPE) » : classes énergie et climat, date, fourchette des dépenses annuelles d'énergie, année des prix ; ou « Mon bien n'est pas soumis au DPE » et son motif.
- Modifié : « Envoyer en validation » demande un DPE valable (du 1er juillet 2021 au plus tôt, de moins de 10 ans), sauf exemption motivée ou terrain ; l'aperçu le signale avant l'envoi avec « Compléter le DPE ». Un brouillon s'enregistre toujours sans DPE ; une annonce envoyée garde son DPE complet.
- Ajouté : sur la page annonce, « Informations réglementaires » : non soumis au DPE, consommation énergétique excessive (F et G), dépenses annuelles et année des prix, date du DPE, lien Géorisques sur toutes les annonces ; dans le back office, le motif d'une exemption.
- Migration : `20261109180000_dpe_publication.sql` (colonnes, `property_dpe_issue`, `listing_submit`, `listing_publish`, `properties_keep_dpe`, `public_listing_energy`, sans suppression).
- Modifié : l'équipe ne peut publier qu'une annonce dont le DPE est valable (sa fiche le signale sinon). Une fois l'annonce envoyée, l'exemption et le passage en terrain passent par l'équipe.
- Tests : RLS (`rls_dpe_publication.sql`, 32 ; DPE posé avant l'envoi dans les autres fichiers), unitaires (règle du DPE, schéma, mentions, refus d'envoi), E2E (envoi refusé puis DPE complété, exemption, lien Géorisques).

### 2026-11-09 · L1-34 · PR #86 · Conversation conseiller
- Ajouté : la conversation « Mon conseiller Leenkey » (`kind = 'advisor'`), ouverte par la base au paiement d'une formule qui comprend le conseiller, avec son message d'accueil ; épinglée en tête des conversations du bien (avatar « LK »), fermée en écriture quand la formule ne le comprend plus.
- Ajouté : sur « Ma vente », la carte du conseiller (dernier message, « Écrire à mon conseiller »), la prochaine action « Votre conseiller Leenkey vous a écrit », et en Autonomie l'invitation vers les formules.
- Ajouté : « Messages » dans le back office : `/admin/messages` (non-lus en tête, filtre par formule, attente de plus de 24 h en orange), la conversation côté équipe signée du prénom de l'admin, le lien depuis la fiche du dossier.
- Ajouté : notifications et emails `advisor.message` (au vendeur) et `advisor.message_from_client` (à l'équipe) ; outil de l'assistant `contact_advisor`, après confirmation.
- Migration : `20261109140000_advisor_conversation.sql`.
- Tests : RLS (`rls_advisor_conversation.sql`, 36), unitaires (en-tête, règle 3, boîte de l'équipe, notifications, emails, outil), E2E (lecture sur le seed ; échange en temps réel vendeur et équipe ; `contact_advisor` ; conversation ouverte après un paiement test).

### 2026-11-09 · Formules · PR #85 · Accès aux formules
- Corrigé : sur `/tarifs`, « Choisir Accompagné » et « Choisir Sérénité » menaient à l'estimateur : ils ouvrent la commande de la formule (après la connexion) ; « Commencer gratuitement » mène à `/vendre`.
- Ajouté : « Ma formule » dans le menu du compte d'un vendeur et dans `/compte` ; « Voir les formules » plus visible dans l'en-tête de « Ma vente ».
- Tests : unitaires (menu du compte), E2E (liens de `/tarifs`, commande ouverte depuis `/tarifs`, « Ma formule »).

### 2026-11-09 · L1-33 · PR #84 · Droits des formules et tableau comparatif
- Ajouté : `has_entitlement(property, feature)` en SQL et `hasEntitlement(propertyId, feature)` (`leenkey/billing/entitlements.ts`) : un droit se lit dans `plan_entitlements`, jamais dans le nom de la formule.
- Ajouté : tableau comparatif des formules (18 lignes, coches lues dans `plan_entitlements`) sous les cartes de `/vendeur/formule` (replié sur téléphone) et sur `/tarifs`.
- Migration : `20261109120000_has_entitlement.sql`.
- Tests : RLS (`rls_has_entitlement.sql`, 19, cinq comptes et visiteur : formule échue, remboursée, remplacée, rétractation en cours, bien supprimé, droit retiré de la table), unitaires (`hasEntitlement`, aucune comparaison de nom de formule dans le code), E2E (tableau sur les deux pages, mobile et desktop).

### 2026-11-09 · L1-39 · PR #83 · Page « Mon compte »
- Ajouté : `/compte` en lignes (informations personnelles, adresse email, mot de passe, notifications, « Mes espaces », cookies, déconnexion, fermeture du compte par email) ; pages `/compte/informations`, `/compte/email`, `/compte/mot-de-passe`.
- Ajouté : changement d'adresse confirmé depuis l'ancienne et la nouvelle adresse (modèle Supabase `email-change.html`, page « Plus qu'un lien »), ses liens ne connectant jamais le navigateur qui les ouvre, 5 demandes par heure ; changement de mot de passe avec le mot de passe actuel, autres appareils déconnectés, modèle de la notification *Password changed* ; « Je vends » ou « J'achète » ajouté au compte.
- Modifié : `SavedNotice` partagé (`components/shared/`) ; erreurs de Supabase Auth dans `leenkey/auth/errors.ts`.
- Tests : unitaires (schémas, actions : adresse sans casse et limitée, mot de passe actuel vérifié et compté, sessions fermées, rôles ; liens du changement d'adresse sans session), E2E (`account.spec.ts` en lecture à 390 et 1 280 px avec axe ; `account-live.spec.ts` : compte neuf, informations et rôle à 390 px, mot de passe, adresse confirmée depuis deux navigateurs, second lien ouvert dans le navigateur d'un autre compte).

### 2026-11-09 · Légal · PR #82 · Textes légaux de la mise en ligne
- Ajouté : CGV, politique de confidentialité, signalement et modération, page Intelligence artificielle, rédigées à partir du dossier juridique du 9 octobre ; plus de mention « en cours de rédaction ».
- Modifié : CGU 2.0 (20 articles), mentions légales (hébergement des données, activité, juridiction), politique cookies (inventaire complété) ; nouvelles versions à accepter à la connexion suivante ; pages légales dans le sitemap.
- Ajouté : purge chaque nuit des analyses de valeur faites sans compte après 12 mois.
- Modifié : la page de la formule (« Renoncer au contrat ») reste ouverte sans accepter d'abord les nouvelles CGU ; l'email d'une annonce à corriger donne la façon de contester la décision ; l'email de la formule annonce le reçu et la facture.
- Migration : `20261109100000_estimations_purge.sql` (`estimations_purge`, réservée au job).
- Tests : RLS (`rls_estimations_purge.sql`, 9, cinq comptes et visiteur), unitaires (numérotation, aucun repère « à compléter », aucun « on », rétractation et formulaire des CGV, page de la formule hors acceptation, modération humaine et contestable), E2E (pages publiées et datées, sommaire des CGU 2.0, rétractation des CGV, cookies).

### 2026-11-08 · L1-40 · PR #81 · Vente conforme des formules : rétractation, récapitulatif, échéance
- Ajouté : « Renoncer au contrat » sur la page de la formule pendant les 14 jours (boîte de confirmation, accusé de réception immédiat par email, note et réouverture du dossier, « Rétractation à rembourser » à toute l'équipe dans la cloche et par email).
- Modifié : l'email « formule activée » devient le récapitulatif de la commande : prix, durée et date de fin, prestations vendues, CGU et CGV acceptées, rétractation et formulaire type, médiateur.
- Ajouté : job quotidien `subscriptions-daily` : retour en Autonomie de la vente à l'échéance, rappel 30 jours avant la fin (cloche et email « Votre formule … se termine le … »).
- Migration : `20261108180000_plan_withdrawal_term.sql` (`subscription_withdraw`, `subscriptions_daily`, `subscriptions.end_reminded_at`).
- Tests : RLS (`rls_plan_withdrawal_term.sql`, 24, cinq comptes et visiteur : propriétaire seulement, une fois, formule remplacée comprise, formule remboursée refusée, rappel unique et jamais pour une formule rétractée, remboursée ou un bien vendu, vente inchangée tant que la formule est en vigueur), unitaires (délai à minuit de Paris et jour férié, action, récapitulatif, emails de l'équipe et du rappel, commande refusée pendant une rétractation), E2E (`billing.spec.ts` : rétractation après un paiement ; aperçu des emails).

### 2026-11-08 · Emails · PR #80 · Emails à l'équipe et nouveau compte
- Modifié : les emails destinés à Leenkey (annonce à valider, signalement, commande d'une formule) partent à tous les admins actifs (adresse confirmée de leur compte) et à `ADMIN_NOTIFICATION_EMAIL` si elle est définie, en un seul email.
- Ajouté : « Nouveau compte » dans la cloche des admins à la confirmation d'une adresse email, et email « Nouveau compte sur Leenkey » (regroupé sur 20 minutes) ; aperçu dans `/design/emails`.
- Migration : `20261108170000_team_emails.sql` (`team_email_addresses()`, réservée au rôle de service ; déclencheur `on_auth_user_confirmed` sur `auth.users.confirmed_at`, qui ne bloque jamais une confirmation).
- Tests : RLS (`rls_team_emails.sql`, 17 : admins supprimés ou suspendus exclus, jamais sur son propre compte), unitaires (routage vers plusieurs adresses, email d'équipe à tous les admins, base injoignable : l'email d'équipe attend le passage suivant, rendu), E2E (inscription : la notification arrive chez l'admin ; aperçu des emails).

### 2026-11-08 · L1-38 · PR #79 · En-têtes de sécurité et limites de débit
- Ajouté : en-têtes de sécurité sur toutes les réponses (HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP `frame-ancestors`, `object-src`, `base-uri`, `form-action`).
- Ajouté : limites par adresse : inscription et nouvel envoi du lien de confirmation 5 par heure, échecs de connexion 20 par quart d'heure, mot de passe oublié 5 par heure, formulaire de contact 5 par heure, rapport d'analyse par email 5 par heure, analyse écrite par le modèle 20 par heure (« Trop de tentatives. Réessayez plus tard. », 429 pour les routes, message propre au formulaire de contact).
- Migration : `20261108160000_rate_limits.sql` (table `rate_limits` fermée à tous, `rate_limit_hit` réservée au serveur du site, purge chaque nuit).
- Tests : RLS (`rls_rate_limits.sql`, 27, cinq comptes et visiteur), unitaires (`tests/unit/security` : client public, vérification sans compter, panne), E2E (`security.spec.ts` : en-têtes ; sur la pile locale seulement, 429 du contact et « Trop de tentatives » du mot de passe oublié).

### 2026-11-08 · Vendeur · PR #78 · Étapes de la vente à l'horizontale
- Modifié : onglet « Étapes » de la fiche du bien : les étapes côte à côte dans une rangée qui défile sur le côté (arrêt sur chaque carte), ouverte sur l'étape en cours ; « Terminée » sur les étapes passées dont toutes les tâches sont faites ; « Voir l'étape précédente » / « Voir l'étape suivante » à partir de 768 px (demande de Younes).
- Ajouté : `HorizontalScroller` (`components/shared/horizontal-scroller.tsx`), rangée nommée qui prend le focus (flèches du clavier).
- Tests : E2E (`seller-dashboard.spec.ts` : ouverture sur l'étape en cours, boutons à partir de 768 px, rien de plus large que l'écran, axe).

### 2026-11-08 · IA · PR #77 · Assistant du site : 100 questions par jour
- Modifié : plafond de tout le site à 100 questions par jour au lancement (300 avant), décision de Younes ; au plus 2,5 à 4 € par jour du modèle.
- Migration : `20261108150000_ai_visitor_site_limit.sql` (`ai_visitor_ask` remplacée, limite seule changée).
- Tests : RLS (`rls_ai_visitor.sql`, le 101e refusé), unitaires (la limite lue dans la dernière migration qui écrit `ai_visitor_ask`).

### 2026-11-07 · Site · PR #76 · Assistant du site public
- Ajouté : « Une question ? » sur l'accueil, `/tarifs`, `/faq`, `/concept` et `/vendre`, pour un visiteur non connecté : il pose ses questions, l'assistant l'aide à choisir sa formule et à souscrire (formules lues dans la table `plans`, FAQ, aucun outil), avec « Valoriser mon bien », « Voir les formules », « Créer mon compte ».
- Ajouté : limites du jour (10 questions par visiteur, 30 par adresse, IPv6 par /64, 300 pour le site), conversations sans compte gardées 30 jours, empreinte de l'adresse effacée le lendemain, mentions aux pages « Intelligence artificielle » et « Cookies » (`lk_visitor`) ; la commande des formules payantes décrite selon qu'elle est ouverte en ligne ou non.
- Sécurité : fonctions SQL réservées au serveur du site (clé dérivée de `CRON_SECRET`, comparée au `cron_secret` du Vault) ; empreintes calculées avec une clé secrète ; route refusée aux pages d'autres sites ; cookie limité à `/api/ai/visitor`.
- Migration : `20261107100000_ai_visitor.sql` (contexte `visitor` du journal de l'assistant, fonctions `ai_visitor_server`, `ai_visitor_ask`, `ai_visitor_history`, `ai_visitor_answer`, `knowledge_cards_visitor`, `ai_visitor_purge` chaque nuit par `pg_cron`).
- Préprod : rien à saisir si les tâches planifiées tournent déjà (`CRON_SECRET` dans Vercel et `cron_secret` dans le Vault, `DEMARRAGE.md`).
- Tests : RLS (`rls_ai_visitor.sql`, 56, avec les cinq comptes et un visiteur), unitaires (`tests/unit/ai/visitor.test.ts`), E2E (`visitor-assistant.spec.ts` en 390 et 1 280 px : limite atteinte, panneau fermé pendant une réponse).

### 2026-11-06 · Site · PR #75 · Points restants des formules
- Modifié : CGU version 1.1 (article 5) : Autonomie gratuite sans limite de durée et sans conseiller, plus de « call stratégique » ni de « phase de lancement » ; 12 mois renouvelables à l'échéance, au tarif en vigueur, jamais automatiquement. Chaque compte accepte la nouvelle version à sa prochaine connexion.
- Modifié : accueil, étape « Signez » (« Accompagné ou Sérénité ») ; FAQ « Et si je bloque en cours de route ? » (le conseiller avec une formule payante seulement) ; `/concept`, « Un accompagnement humain » sans « questions juridiques » ni « coordination avec le notaire ».

### 2026-11-06 · Site · PR #74 · Nouvelles fiches des formules
- Modifié : contenu des formules (table `plans`, SPEC 11 bis) repris des textes de Younes : accroches en « nous », listes, « Forfait fixe par bien · 12 mois d'accompagnement ».
- Modifié : section des formules de l'accueil « Les formules Leenkey », avec son sous-titre ; accroches des cartes de l'accueil et de `/tarifs` alignées.
- Modifié : Autonomie sans « call stratégique de 30 minutes » (FAQ de l'accueil et de `/faq`) ; « sans engagement de durée » remplacé par 12 mois d'accompagnement renouvelables ; chapô de `/tarifs` sans « aucune carte bancaire demandée » ; réponse « Combien de temps pour vendre ? » sans « outillons ».
- Modifié : récapitulatif de commande : « 12 mois à partir du paiement, renouvelables à l'échéance, jamais automatiquement. »

### 2026-11-04 · L1-30c · PR #73 · Back office : dossiers et signalements
- Ajouté : `/admin/dossiers` (résumé, recherche, filtres Ouverts, Nouveaux, En cours, Clos ; cartes en mobile, tableau à partir de 1 024 px) avec le badge « Paiement à vérifier » des paiements gardés par L1-26.
- Ajouté : fiche `/admin/dossiers/[id]` : « Prendre en charge », « Clore le dossier », « Rouvrir le dossier », « Suivre ce dossier », notes internes, tâches de Leenkey de l'étape en cours à cocher, étapes de la vente, historique.
- Ajouté : `/admin/signalements` (ouverts, clos) et fiche `/admin/signalements/[id]` : la conversation lue en entier, la lecture tracée (une fois par demi-heure) ; tant qu'il est ouvert, « Avertir … » par email (motifs fréquents ou texte libre, tracé aussi sur le compte), « Suspendre le compte », « Clore le signalement » avec la suite donnée.
- Ajouté : notification « Conversation signalée » à chaque admin et email groupé de l'équipe ; emails « Un message de l'équipe Leenkey » (utilisateur averti) et « Conversation signalée » (équipe), à l'aperçu `/design/emails`.
- Modifié : « À traiter » du tableau de bord, la cloche de l'admin et la fiche d'un compte mènent à la fiche du dossier ou du signalement.
- Corrigé : l'email de suspension d'un compte (L1-30a) disait « parce que vous vendez un bien sur Leenkey » à un acquéreur ; il dit, comme l'avertissement, « parce que vous avez un compte sur Leenkey ».
- Migration : `20261104100000_admin_cases_reports.sql` (fonctions `admin_cases`, `admin_case_counts`, `admin_case_set_status`, `admin_case_assign`, `admin_case_add_note`, `admin_case_task_set`, `admin_reports`, `admin_report_counts`, `admin_report_read`, `admin_report_resolve`, `admin_report_warn`, réservées à l'admin et tracées dans `audit_log` ; déclencheur `reports_notify`).
- Tests : RLS (`rls_admin_cases_reports.sql`, 62, cinq comptes et visiteur), unitaires (`tests/unit/admin/cases.test.ts`, 22), E2E (`admin-cases.spec.ts` en 1 280 et 390 px sur la pile locale ; 404 des fiches pour un non-admin dans `navigation.spec.ts`).

### 2026-11-04 · Site · PR #72 · Retouches du site public
- Modifié : nouveau slogan « Parce que le lien, c'est la clé » dans la pastille de l'accueil.
- Modifié : la formule Autonomie est dite gratuite, sans phase de lancement (accueil, `/concept`, `/tarifs`, `/faq`).
- Modifié : formules de l'accueil sans « Notre recommandation », Autonomie mise en avant.
- Modifié : `/concept` reprend les textes de la V1 (les deux alternatives, « Ce que vous obtenez en quelques minutes ») et dit « Une annonce optimisée ».
- Ajouté : chiffres qui défilent (`CountUp`) dans le simulateur, sur `/investir` et `/qui-sommes-nous` ; la maison du logo à la place des formes du simulateur ; un effet au toucher sur les onglets et sélecteurs du site.

### 2026-11-03 · L1-26 · PR #71 · Paiement des formules par Stripe
- Ajouté : page `/vendeur/formule` : les formules de la table `plans`, la formule en vigueur, « Passer à Sérénité pour 510 € », le récapitulatif de la commande avec ses deux cases jamais cochées d'avance et « Commander et payer … € TTC », le paiement sur Stripe Checkout, le retour (« Paiement en cours de confirmation », puis « C'est activé. ») et l'annulation ; lien « Voir les formules » dans « Ma vente ».
- Ajouté : webhook `/api/webhooks/stripe` (signature vérifiée, idempotent) : formule activée, CGU et CGV acceptées avec leurs versions, dossier pour l'équipe, notifications et emails ; remboursements total et partiel.
- Ajouté : client Stripe unique (`core/billing/stripe.ts`), prix vérifiés contre la table `plans`, mode simulé `STRIPE_MOCK=1` pour les tests, `npm run stripe:listen`.
- Ajouté : emails « Votre formule … est activée » (vendeur) et « Formule … souscrite » (équipe), à l'aperçu `/design/emails`.
- Ajouté : une commande qui ne correspond plus à la formule en vigueur quand l'argent arrive (passage payé sans Accompagné en vigueur, second paiement du même passage, montant inférieur) est gardée sans activer la formule : « Paiement reçu » pour le vendeur, « Paiement de la formule … à vérifier » avec ce qui est à vérifier pour l'équipe (email et notification).
- Ajouté : premier contact du conseiller après la fin du délai de rétractation, comptée en jours de Paris et reportée après un samedi, un dimanche ou un jour férié.
- Migration : `20261103190000_stripe_checkout.sql` (colonnes de vente conforme de `subscriptions`, paiements gardés de `stripe_events`, notes de dossier sans auteur, fonctions `stripe_checkout_complete` et `stripe_charge_refunded` réservées au rôle de service, avec verrou du bien et contrôle de la commande, `euros`).
- Tests : RLS (`rls_stripe_checkout.sql`, 61, cinq comptes et visiteur), unitaires (`tests/unit/billing`, 40), E2E (`billing-page.spec.ts` en 390 et 1 280 px, `billing.spec.ts` sur la pile locale).

### 2026-11-03 · L1-30a · PR #70 · Back office : tableau de bord et utilisateurs
- Ajouté : tableau de bord `/admin` : annonces à valider (attente de la plus ancienne, objectif 24 h, orange au-delà), dossiers et signalements ouverts, formules vendues et inscriptions sur 30 jours, puis « À traiter » (annonces, dossiers, signalements, du plus ancien au plus récent).
- Ajouté : compteurs de la barre latérale et trois tuiles de l'en-tête mobile du back office (« À valider », « Dossiers », « Signalements »).
- Ajouté : `/admin/utilisateurs` (recherche, filtres Vendeurs, Acquéreurs, Équipe, Suspendus ; cartes en mobile, tableau à partir de 1 024 px) et fiche `/admin/utilisateurs/[id]` (informations, biens, projet d'achat, conversations sans leur contenu, dossiers, historique).
- Ajouté : « Suspendre le compte » avec un motif (motifs fréquents ou texte libre), email « Votre compte Leenkey est suspendu » au titulaire, et « Réactiver le compte ».
- Modifié : le dialogue des motifs des annonces devient `ReasonDialog`, commun aux annonces et aux comptes ; `StatTile` accepte une ligne de détail.
- Migration : `20261103100000_admin_dashboard_users.sql` (fonctions `admin_counts`, `admin_activity`, `admin_users`, `admin_user_counts`, `admin_user_contact`, réservées à l'admin).

### 2026-11-02 · L1-29 · PR #69 · Suggestions de l'assistant
- Ajouté : « Suggérer une réponse » dans une conversation, côté vendeur, quand l'acquéreur a écrit en dernier : réponse proposée dans un `AssistantSuggestion` (« Utiliser », « Modifier », « Ignorer »), jamais envoyée seule ; le message envoyé à partir d'une suggestion porte `ai_suggested`.
- Ajouté : « Rédiger avec l'assistant » sous la description de l'étape « Prix et description » : description proposée à partir des caractéristiques du bien et du texte déjà saisi, mise dans le champ seulement, enregistrée avec l'étape.
- Ajouté : outil `draft_listing_description` de l'assistant (même rédaction, puis proposition avec `update_listing_description`) ; prompts `reply-suggestion.md` et `listing-description.md` ; appel non streamé du modèle (`core/ai/generate.ts`) ; chaque suggestion comptée dans le quota du jour et journalisée avec ses tokens.
- Ajouté : `AssistantSuggestion` au catalogue `/design`.
- Migration : `20261102150000_ai_suggestions.sql` (colonne `ai_conversations.kind` ; déclencheur `messages_ai_suggested_by_seller` : la marque d'une suggestion n'est gardée que pour le vendeur de la conversation).
- Modifié : les prompts de l'assistant sont joints à toutes les fonctions du déploiement (les actions des suggestions tournent dans les pages).
- Tests : RLS (`rls_ai_suggestions.sql`, 20), unitaires (32), E2E (`assistant-suggestions.spec.ts`, en 390 et 1 280 px).

### 2026-11-02 · Sécurité · PR #68 · Aucune clé de l'API dans les journaux
- Corrigé : une erreur du SDK Anthropic qui citait l'en-tête d'authentification (clé collée avec un retour à la ligne) était journalisée telle quelle ; les erreurs de l'assistant le sont désormais par leur type, leur statut et l'id de la requête, le reste masqué. Même correctif pour l'analyse de valeur reprise de la V1 (`/api/estimate`).
- Modifié : la clé est lue sans les espaces ni les retours à la ligne qu'une copie peut ajouter.
- Tests : unitaires (3).

### 2026-11-02 · L1-28 · PR #67 · Assistant vendeur
- Ajouté : l'assistant du vendeur : bouton « Assistant Leenkey » et panneau latéral à partir de 768 px, page `/assistant` sur téléphone (depuis l'en-tête de « Ma vente » et le panneau des notifications) ; réponses en continu ; changements proposés en `ConfirmActionCard` (avant / après, « Confirmer », « Annuler »).
- Ajouté : route `/api/ai/chat` (flux SSE), server actions `confirmToolCall` et `declineToolCall`, outils vendeur (`leenkey/ai/tools/`) dont la modification de la description et du prix de l'annonce après confirmation, prompts `core/ai/prompts/base.md` et `seller.md` avec la FAQ entière en cache (Q69, option a), client Anthropic unique (`core/ai/client.ts`, SDK `@anthropic-ai/sdk`), modèles, quotas par rôle, journal des conversations et des tokens.
- Ajouté : modèle déterministe pour les tests (`AI_MOCK=1`, jamais en production).
- Modifié : Edge Function `embed`, `reindex` par lots de 8.
- Migration : `20261102120000_assistant.sql` (fonctions `ai_quota_consume`, `knowledge_cards` et `ai_listing_update` : modification confirmée et son résultat journalisés dans une même transaction ; un résultat par appel d'outil dans le journal).
- Tests : RLS (`rls_assistant.sql`, 31), unitaires (44), E2E (`assistant.spec.ts`, `assistant-live.spec.ts` : description modifiée après confirmation, dans le panneau et sur la page en téléphone).

### 2026-10-30 · L1-27 · PR #66 · Base de connaissances : embeddings et recherche
- Ajouté : Edge Function `embed` (`gte-small`, comptes connectés et actifs seulement ; `reindex` par un admin, par lots de 20, sans clé de service) ; `npm run kb:import` (fiches puis embeddings manquants, local, préprod, prod avec confirmation) et `npm run kb:eval` (pertinence sur la FAQ de Cédric).
- Ajouté : `search_knowledge` en SQL (proximité des embeddings et mots de la question en français, fusionnés ; fiches de l'étape un peu devant ; 5 au plus ; public parmi les rôles du compte), `core/ai/embeddings.ts`, `core/ai/knowledge.ts` et l'outil `search_knowledge` de l'assistant (`core/ai/tools/`).
- Modifié : la pile locale lance les Edge Functions (`supabase/edge-runtime`) et calcule les embeddings de la FAQ au démarrage.
- Migration : `20261030120000_knowledge_search.sql` (colonne `search_document` générée et son index, fonction `search_knowledge`).
- Tests : RLS (`rls_knowledge_search.sql`, 21), unitaires (11), pertinence : la bonne fiche parmi les 5 pour 18 questions sur 20.

### 2026-10-30 · Curseur · PR #65 · La main sur ce qui se clique
- Modifié : la main au survol de tout ce qui se clique (boutons, onglets, choix, cases, interrupteurs, éléments de menu), règle globale de `app/globals.css` ; les champs de texte gardent leur curseur, un élément désactivé montre le curseur interdit.
- Tests : E2E `cursor.spec.ts` sur l'accueil, la recherche, l'estimateur, la connexion et l'inscription (mobile et desktop).

### 2026-10-30 · L1-25 · PR #64 · Espace acquéreur v1
- Ajouté : accueil acquéreur `/acquereur` (DESIGN 12.10) : « Bonjour Chloé » sur le bandeau, « Reprendre votre dernière recherche ? » avec ses critères et ses nouveaux biens (ou « Voir les biens »), le dossier acquéreur (« Compléter mon dossier » en tête tant qu'il est incomplet), les favoris, les conversations, « Nos services ».
- Ajouté : « Mon projet d'achat » `/acquereur/profil` : projet, villes, budget, apport, prêt, situation ; statut du dossier (`FinancingBadge`) qui passe à « Informations déclarées » une fois projet, budget, apport et besoin de prêt renseignés ; encart sur ce que voit le vendeur.
- Ajouté : `FinancingBadge` et la mention obligatoire côté vendeur, sur les conversations de « Ma vente » et sous l'en-tête d'une conversation ; jamais un montant.
- Modifié : la dernière recherche avec critères est gardée dans le navigateur (`lk:search:last`, au tableau des cookies) ; `BrandPanel` prend la cloche en haut à droite sur téléphone.
- Tests : RLS (`rls_buyer_profile.sql` : l'acquéreur écrit son projet, jamais son statut ; un autre acquéreur et un vendeur ne le lisent pas ; aucune colonne de montant dans ce que lit le vendeur), unitaires (villes, schéma, dossier, résumé de recherche, recherche gardée), E2E (accueil, reprise de recherche, projet, statut sans montants côté vendeur ; enregistrement d'un projet dans « seed-mutations »).

### 2026-10-29 · L1-64 · PR #63 · Cockpit d'un admin qui vend ou achète
- Ajouté : un compte admin qui vend ou achète aussi a « Cockpit » juste après « Back office » dans le menu du compte (site et back office) et dans le menu mobile du site ; il mène à « Ma vente » s'il vend, sinon à l'accueil acquéreur.
- Tests : unitaires du menu du compte (admin seul, admin vendeur, admin acquéreur, client).

### 2026-10-28 · L1-63 · PR #62 · Carte Google sans clic
- Modifié : les cartes Google se chargent sans « Afficher la carte » (décision de Younes, option C) : avec la page à côté de la liste en desktop, à l'ouverture de « Carte » sur téléphone, à l'approche de « Où se situe le bien » sur une annonce.
- Retiré : la porte `MapGate`, sa phrase et le choix gardé pour la visite (`core/maps/use-maps-consent.ts`) ; `components/shared/map-gate.tsx` devient `map-notice.tsx` (chargement, carte indisponible).
- Modifié : avant d'être chargée, la carte montre les rues dessinées, puis « Chargement de la carte… » pendant son chargement ; la carte de la recherche suit le point de rupture `lg` en rem (pas de carte chargée pour rien avec une police agrandie).
- Tests : E2E de la carte réécrits (chargement direct, script demandé une fois, rien avant « Carte » sur téléphone ni en la rouvrant, rien avant « Où se situe le bien », Google Maps injoignable) ; les navigateurs des tests ne joignent plus jamais Google Maps (`playwright.config.ts`) ; le test du bandeau de cookies vérifie la mesure d'audience, pas les cartes.
- Configuration : clé Google Maps de la préprod en place dans Vercel `leenkey-v2` (`docs/DEMARRAGE.md`).

### 2026-10-28 · L1-24 · PR #61
- Ajouté : « Ma vente » complet (SPEC 8.7, DESIGN 12.3) : en-tête de nuit (`SellerHeader`, salutation, menu « Changer de bien », carte du bien, `StepProgress` avec la formule), prochaine action (`NextActionCard`, `getNextAction` de L1-23), vues sur 7 jours, contacts et acquéreurs qualifiés (`StatTile`), tâches de l'étape (`TaskList`, « Fait » / « Annuler » pour les tâches sans événement), trois dernières conversations, puis « Vos biens ». Brouillon : « Terminez votre annonce » ; vendu : le bilan de la vente.
- Ajouté : onglet « Étapes » de la fiche du bien (« Toutes les étapes ») : les six étapes de la formule, l'étape en cours marquée.
- Ajouté : action `setSaleTaskDone` (session du vendeur, RLS `sale_task_is_seller_manual`), schéma Zod `saleTaskSchema` ; une tâche se coche jusqu'à l'étape en cours, jamais sur un bien suspendu ou vendu (vérifié par l'action) ; mise à jour puis insertion, pas d'`upsert` (droits par colonne de `sale_task_status`).
- Corrigé : avertissement ESLint `react-hooks/exhaustive-deps` de la carte de recherche (`freeRoom` et `shiftForCard` sorties du composant), sans changement de comportement.
- Modifié : voix « nous » dans la prochaine action (« Nous vous indiquons ce qu'il faut modifier », « Envoyez-nous votre annonce ») ; « Se coche automatiquement » pour les tâches cochées par un événement ; `StepProgress` lu « Étape 3 sur 6 · … » (`aria-valuetext`).
- Tests : unitaires (bien affiché, étape, prochaine action en mots, tâches, chiffres, action `setSaleTaskDone`) ; E2E du tableau de bord (en-tête, prochaine action, chiffres, tâches, conversations, « Toutes les étapes », menu « Changer de bien », annonce refusée et en relecture, aucun débordement sur téléphone, scans d'accessibilité).

### 2026-10-28 · L1-62 · PR #60 · Carte de la recherche façon Airbnb
- Modifié : la carte de `/acheter`, façon Airbnb.
  - Une pastille choisie montre son bien sur la carte : photos, prix, lieu, lien. Sa carte de liste est entourée, sans défilement. La carte ne bouge que si la pastille serait cachée ; Échap, « Fermer l'aperçu » ou un clic sur la carte referment.
  - Pastilles au dégradé de la charte au survol et au choix, grisées une fois vues pendant la visite.
  - Boutons de zoom « + » et « − » de Leenkey en haut à droite.
- Tests : unitaires (recentrage, Mercator exact) ; E2E de la carte (aperçu, focus, couleur des pastilles, d'un bien à l'autre, Échap, clic sur la carte, zoom, liste immobile, scan d'accessibilité aperçu ouvert).

### 2026-10-28 · L1-61 · PR #59 · Catalogue façon Airbnb
- Modifié : la recherche `/acheter`, façon Airbnb.
  - Sous la barre, à toutes les largeurs, les catégories : tous les biens, maisons, appartements, avec jardin, avec parking, terrains.
  - Dans la barre desktop, Type de bien, Budget et Pièces ouvrent des panneaux arrondis : tuiles, curseur de budget avec budgets courants, pilules.
  - Le panneau « Filtres » est refait en sections titrées, avec tuiles, curseur, puces à pictogramme, « Tout effacer » et « Voir N biens ».
  - Sur téléphone, les filtres actifs qu'aucune catégorie ne montre restent visibles en puces, retirables d'un appui.
  - `/design` montre les panneaux, les catégories et les puces actives.
- Retiré : les puces rapides du téléphone qui ouvraient le panneau sur un champ, et `ChipButton`.
- Tests : unitaires (catégories, puces actives, curseur de budget) ; E2E de la recherche adaptés (catégories, puces actives, panneaux de la barre au clavier, scan d'accessibilité du panneau Budget).

### 2026-10-28 · L1-60 · PR #58 · Page annonce façon Airbnb
- Modifié : la page d'une annonce, façon Airbnb.
  - Titre, « Partager » et « Enregistrer » au-dessus de la mosaïque, qui devient un seul bloc avec « Afficher toutes les photos ».
  - Blocs séparés d'un filet : type, lieu et quartier avec trois chiffres en une ligne, vendeur, trois points forts tirés des données, description repliable, caractéristiques (énergie et coûts d'abord) puis toutes dans une fenêtre, carte « Où se situe le bien ».
  - Carte de prix collante allégée ; sur téléphone, la fiche remonte sur la photo et la barre du bas montre le prix avec « Contacter ».
  - L'aperçu du vendeur garde le prix sur téléphone, sous les chiffres.
- Tests : unitaires (ligne de chiffres, points forts, ordre des caractéristiques, galerie) ; E2E adaptés (cœur « Enregistrer », carte, titre « Le bien »).

### 2026-10-28 · L1-59 · PR #57 · Back office et Cockpit
- Modifié : l'espace d'administration s'appelle « Back office » (barre latérale, en-tête mobile, menu du compte d'un admin, titres d'onglet, email interne) ; l'espace client s'appelle « Cockpit » (menu du compte et menu mobile à la place de « Mon espace », titre de l'espace acquéreur, bouton « Voir mon Cockpit » de l'email d'une annonce suspendue). Correction de la décision du 2026-10-26.

### 2026-10-27 · L1-58 · PR #56 · Charte D sur tout le site
- Modifié : tout le site passe dans la charte de Leenkey validée sur l'accueil : nuit, dégradé bleu → violet, police Sora.
  - Couleurs, police, arrondis et ombres de la charte sur toutes les pages, menus et fenêtres compris.
  - Boutons en pilule, le principal en dégradé ; pastilles de filtre, choix et barres de progression en dégradé ; avatar du compte en dégradé.
  - Heros des pages vitrines, sections sombres, dernier appel, page 404 et fins de parcours sur la nuit et ses halos, avec l'en-tête nuit sur les pages vitrines.
  - Pied de page blanc partout ; sur mobile, barre de navigation du bas sur l'accueil, `/vendre`, `/contact` et les pages vitrines, comme sur `/acheter`.
  - Cartes de biens de la recherche au modèle de l'accueil ; back office sur la nuit ; carte Google aux couleurs de la charte.
- Non modifié : emails, rapport PDF et image de partage d'une annonce (en attente de Cédric, Q65).

### 2026-10-27 · L1-57 · PR #55 · Refonte D de l'accueil
- Modifié : l'accueil passe dans la charte de Leenkey (refonte D) : nuit, dégradé bleu → violet, police Sora.
  - Grand bandeau nuit avec l'en-tête intégré, la photo à droite découpée par une vague et la carte « Exemple ».
  - Titre « Vendez votre bien autrement. Moins de frais, plus de contrôle. ».
  - Carte de recherche à cheval sur le bas du bandeau, onglet « Valoriser mon bien » ouvert d'abord, bouton en dégradé.
  - Raccourcis, simulateur, annonces, étapes, formules (contour dégradé pour Accompagné), FAQ et bandeau final nuit dans la charte.
  - Pied de page blanc avec le logo ; barre de navigation basse sur mobile.
- Ajouté : les jetons et effets de la charte (`lk-d`, dégradés, halos, trame de points, orbes), prêts pour le reste du site après validation. Le reste du site ne change pas.

### 2026-10-26 · L1-56 · PR #54 · Pleine page selon l'appareil
- Modifié : toutes les pages prennent la largeur de l'écran jusqu'à 1 920 px, au lieu de 1 200 à 1 280 px. Les marges suivent l'appareil : 20 px sur téléphone, 32 px sur tablette et ordinateur portable, 64 px à partir de 1 536 px. La barre haute, le contenu et le pied de page sont alignés (sur tablette, la barre haute garde 20 px).
- Modifié : sur grand écran (à partir de 1 536 px), une colonne de cartes de plus. La recherche passe à trois colonnes, le carrousel de l'accueil à cinq cartes et les Favoris à quatre. Les photos de l'annonce sont plus hautes et ses caractéristiques sur trois colonnes. Les biens du vendeur s'affichent en cartes, deux puis trois par rangée.
- Modifié : l'espace vendeur, l'espace acquéreur, les Favoris, la messagerie et le rapport de valorisation sont en pleine largeur. Les textes, formulaires, réglages du compte et bulles de message gardent une largeur de lecture.
- Corrigé : à 768 px, les cartes des formules de l'accueil sortaient de l'écran ; elles restent en lignes jusqu'à 1 024 px.

### 2026-10-26 · L1-55 · PR #53 · Fiches de biens façon Airbnb
- Modifié : les résultats de `/acheter` prennent les cartes de l'accueil, la photo d'abord. Jusqu'à cinq photos par bien tournent d'un glissement du doigt sur téléphone, avec des flèches au survol en desktop. Le cadre devient bleu au survol et à la pression, avec « Nouveau » pour un bien en ligne depuis moins de 7 jours. Une colonne sur téléphone, deux ensuite.
- Modifié : plus de gris sur les fiches. Les chiffres clés sont en bleu Leenkey clair, sur l'annonce comme sur la fiche du vendeur et le Cockpit. Le cœur de la colonne du prix et les tuiles du conseiller sont bleu clair aussi. Les atouts de la `PropertyCard` large passent en pilules bleues (catalogue `/design` seulement : la recherche ne s'en sert plus).
- Modifié : « Ce que vous savez avant de visiter », sur la page de l'annonce, est une grille à pictogrammes groupée (« Caractéristiques », « Énergie », « Coûts et copropriété », ou « Coûts » pour un terrain ou un bien hors copropriété). La fiche du vendeur et le Cockpit gardent le tableau.
- Tests : unitaires (un pictogramme et un groupe pour chaque caractéristique, ordre des groupes, photos des cartes, contrastes sur le bleu clair) ; E2E des prix lus sous le lien des nouvelles cartes.

### 2026-10-26 · L1-54 · PR #52 · Recherche aux formes arrondies
- Modifié : sur `/acheter` en desktop, une barre arrondie comme celle de l'accueil : « Où ? », Type de bien, Budget max, Pièces, puis Surface et DPE à partir de 1 280 px. Chaque partie ouvre un menu arrondi (icônes des types, pastilles DPE, coche du choix, flèches, Entrée et Échap au clavier) à la place des listes natives. Le tri ouvre le même menu, et « Filtres » devient une pilule avec le nombre de filtres actifs.
- Modifié : sur mobile, le champ de la commune en pilule, le bouton « Filtres » rond, les puces en pilules (aussi pour les atouts de la création du bien et les choix de l'estimateur).
- Modifié : le panneau des filtres n'a plus de liste native : type, pièces, chambres et DPE en rangées de pilules, budget et surface en champs arrondis ; coins de 24 px.
- Retiré : `FilterSelect`, remplacé par `FilterMenu` (catalogue `/design`).
- Tests : E2E de la recherche (menus du type et du tri au clavier, valeurs lues dans la barre, panneau sans liste native).

### 2026-10-26 · L1-16 · PR #51 · Carte Google Maps (recherche et annonce)
- Ajouté : la carte de la recherche `/acheter`, par Google Maps au style de Leenkey. Une pastille de prix par bien (« 239 k€ »), cadrée sur les résultats ; une pastille qui en couvrirait une autre devient un point jusqu'au zoom. À partir de 1 024 px, la liste (620 px) et la carte se partagent toute la largeur de l'écran, la carte collée sous la barre haute. Sur téléphone et tablette, le bouton flottant « Carte » l'ouvre en plein écran ; une pastille y montre la carte de son bien, « Liste » revient.
- Ajouté : liste et carte liées. La carte de bien survolée met sa pastille en bleu ; une pastille choisie amène sa carte dans la liste, avec un contour bleu et le focus sur son lien.
- Ajouté : « Localisation » sur l'annonce. Un cercle de 400 m autour du point public du bien, jamais l'adresse, avec « Secteur approximatif, … ». « Voir la rue » ouvre la vue Street View la plus proche du point public.
- Ajouté : rien n'est demandé à Google avant le clic « Afficher la carte », qui dit ce que cela transmet (Q63). Le choix vaut pour la visite. Sans clé, ou si Google la refuse, la carte dit qu'elle n'est pas disponible.
- Modifié : le cadre d'une carte de bien devient bleu au survol et à la pression.
- Configuration : `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` remplace les variables Mapbox (`.env.example`, CLAUDE.md). Aucun paquet ajouté : chargeur et types dans `core/maps/`.
- Tests : unitaires (pastilles et leurs noms, centre sans résultat, adresse du script, couleurs du style liées aux jetons) ; E2E avec une API Google Maps simulée (aucune requête avant le clic, choix gardé pour la visite, pastilles dans la carte, survol et choix liés à la liste, carte plein écran sur téléphone, secteur et vue de la rue de l'annonce, accessibilité).

### 2026-10-26 · L1-53 · PR #50 · Refonte design, direction C : palette et accueil
- Modifié : la palette de tout le site passe aux neutres chauds de la maquette de Claude Design (texte `#1C1B19`, page `#FAF8F5`, lignes `#ECE6DD`, sable `#F1EDE7`), le bleu `#1156FC` gardé en accent ; mêmes jetons, aucun composant à reprendre ; contrastes vérifiés par test (texte tertiaire 5,85:1 sur blanc, pastilles DPE au texte encre, 10:1 au moins, Q62). Focus de 3 px sur tout le site ; filtres (puces) bordés du trait fort.
- Modifié : l'accueil, refait dans l'ordre de la maquette : photo et carte de recherche (« Valoriser mon bien » ouvert d'abord, « Vendre », « Acheter » avec la barre « Où ? · Type de bien · Budget max »), accès directs, « Que voulez-vous faire ? », simulateur « Combien vous économisez avec Leenkey » (hypothèse de 5 % dite sur la page, Q61), biens à 10 km d'Épinay-sur-Orge par catégorie avec leur nombre réel, trois étapes, formules lues dans `plans` (Accompagné mis en avant, Q60), questions, bandeau final. Sans la table `plans`, ni simulateur ni cartes de formules. Les ancres de l'accueil V1 (`#valoriser`, `#comment`, `#tarifs`, `#faq`) restent. Retirés : « Où en êtes-vous », les sections sombres, le comparatif, la carte d'exemple ; le formulaire de contact reste sur `/contact`.
- Ajouté : l'adresse choisie dans l'onglet « Valoriser mon bien » remplit l'étape « Localisation » de l'estimateur (nouvelle analyse, sans changer son calcul) ; celle de l'onglet « Vendre » est cherchée à l'étape adresse de la création du bien.
- Ajouté : `ShowcaseCard`, `PillLink`, `ShortcutCard`, `PlanCardSoft`, `DecorativeShapes` ; `Button` en pilule et `outline-blue`, `IconButton round`, `FaqList` en lignes. Barre haute, bouton du menu mobile, barre basse et pied de page (sable) restylés.
- Tests : unitaires (simulateur, catégories, adresse vers l'estimateur, textes, contrastes et pastilles du catalogue) ; E2E de l'accueil réécrit (onglets, adresse choisie au clavier puis reprise par l'estimateur, adresse de « Vendre », barre Acheter, simulateur au clavier, biens et catégories de la base, formules), mouvement et formulaire de contact sur `/contact`.

### 2026-10-26 · L1-52 · PR #49 · Retours, Cockpit et deux chemins pour vendre
- Ajouté : « Retour aux annonces » au-dessus d'une annonce à partir de 1 024 px. Si la page d'avant est la recherche, il y revient avec ses filtres et son défilement ; sinon il ouvre la dernière recherche de la visite, `/acheter` à défaut (jamais la conversation ni l'accueil d'où l'on vient). Le bouton de la galerie mobile porte le même nom.
- Ajouté : « Voir l'annonce » (acquéreur) ou « Voir mon bien » (vendeur) dans une conversation, en bouton à partir de 768 px et en première ligne du menu en dessous ; « Voir le site » dans le Cockpit (barre latérale, en-tête mobile, menu du compte).
- Ajouté : la page `/vendre` (« Comment voulez-vous commencer ? ») : « Valoriser mon bien gratuitement » ou « Publier mon annonce » (`ChoiceCard`, au catalogue `/design`) ; « Reprendre ma vente » pour un compte qui a déjà un bien. « Vendre », « Vendre mon bien » et l'onglet « Vendre » d'un visiteur y mènent ; l'espace vendeur sans bien propose les deux. Dans le plan du site.
- Modifié : le back office s'appelle « Cockpit » dans l'interface (menu du compte d'un admin, menu mobile des pages publiques, barre latérale, en-tête mobile, titres d'onglet, email interne) ; son tableau de bord à venir mène aux annonces à valider.
- Tests : unitaires (navigation, plan du site, emails, nom du lien d'une conversation) ; E2E (page `/vendre` sans base et connecté, « Retour aux annonces » depuis la recherche, l'accueil et une conversation, liens d'une conversation pour chaque côté, Cockpit en mobile et en desktop, menus).

### 2026-10-26 · L1-23 · PR #48 · Moteur d'étapes de la vente
- Ajouté : les tâches de la vente se cochent toutes seules, depuis les événements que la base tient : analyse de valeur liée, fiche du bien complète (type, surface, pièces), 6 photos, annonce rédigée (prix et description), envoyée, en ligne, premier message d'un acquéreur, bien vendu. L'étape en cours suit : un événement d'une étape plus loin y amène la vente, les tâches sautées restent à faire, une tâche cochée par un événement ne se décoche plus (`DECISIONS.md` 2026-10-26).
- Ajouté : la notification « Nouvelle étape : … » (`step.advanced`, « Étape 3 sur 6 · » titre de l'annonce, lien vers le tableau de bord du bien) à chaque étape atteinte, dans la cloche seulement ; aucune pendant `db:seed`, ni une fois le bien vendu.
- Ajouté : la formule de la vente suit l'abonnement actif du bien (Accompagné, Sérénité, sinon Autonomie) ; un changement de formule garde les tâches faites (par leur code).
- Ajouté : `getNextAction` (SPEC 8.7, règles 1, 5, 6, 7 ; `leenkey/properties/next-action.ts`, `core/steps/`), la lecture de la progression (`leenkey/properties/sale.ts`) et `declareSaleEvent` (`leenkey/properties/sale-events.ts`) pour les événements qu'un écran seul connaît (documents, lot 3). Leur affichage vient avec le tableau de bord (L1-24).
- Modifié (RLS) : un vendeur, compte actif, ne coche à la main que les tâches sans événement des étapes où il agit, dans la formule de sa vente ; « Annonce en ligne » et les autres tâches à événement, jamais à la main ; un compte suspendu n'agit plus sur sa vente.
- Migration : `20261026100000_sale_engine.sql` (fonctions et déclencheurs, aucune table ; reprise des biens existants). Jouée sur la préprod par Younes dans le SQL Editor, sous la version du fichier : le connecteur Supabase demande une confirmation pour ses `drop … if exists`, qui ne s'affiche pas dans la session.
- Tests : permissions (`rls_sale_engine.sql`, 57 : le parcours 1 rejoué en SQL, conversation sans message, notifications, formule, vente, compte suspendu, positions d'étapes avec des trous, droits de chacun) ; unitaires (progression, prochaine action, libellé de la notification) ; E2E avec le seed (la notification d'étape du vendeur à la publication par le back office).

### 2026-10-26 · Correctif · PR #47 · Test des cookies sans « networkidle »
- Corrigé : les tests du consentement (`tests/e2e/consent.spec.ts`) attendaient que le réseau se calme (`networkidle`). Sur `/acheter`, avec les photos du seed, ce moment n'arrivait parfois jamais : le test « Refuser » échouait au bout de 30 s, et les 24 tests du projet `seed-mutations` ne tournaient pas. Les tests attendent maintenant que le gestionnaire de consentement ait lu son cookie : le bandeau affiché, les préférences ouvertes par « Gérer mes cookies », la réponse du serveur au choix. Ils vérifient ensuite qu'aucune balise, aucun `gtag`, aucun cookie ni aucune requête de Google n'est présent. Après un refus et un rechargement, le test attend 600 ms sans script en cours de chargement : le bandeau arrive dans son propre module, et React peut l'afficher jusqu'à 300 ms après.
- Tests : contre-épreuves, chacune répétée 20 fois (bandeau toujours affiché, balises montées sans accord : les tests échouent à chaque fois) ; tests du consentement répétés cinq fois, avec et sans base de seed.

### 2026-10-25 · L1-46b · PR #44 · Photos des biens de test
- Ajouté : 26 photos libres de droits (Unsplash, licence Unsplash) pour les 13 biens du seed qui n'en avaient pas : appartements (façade de la résidence, séjour, cuisine, chambre, salle de bains ou d'eau), maisons (n° 6 et 10), meulière de Ballainvilliers (pièces de vie), terrain de Montlhéry, biens en attente et à corriger. Recadrées en 4:3, déposées par `db:seed` comme les envoie un vendeur (WebP 400, 800 et 1 600 px). Provenance dans `supabase/seed/photos/CREDITS.md` ; l'auteur n'est pas relevé (Q59).
- Corrigé : `scripts/seed-photos.mjs` insère les photos d'un bien dans l'ordre du manifeste, la première en photo principale (une seule insertion les visitait à l'envers).
- Inchangé : les trois maisons qui avaient leur photo (n° 2, 8, 14) ; `db:seed` ne touche pas aux photos d'un bien qui en a.
- Tests : unitaires (chaque bien publié a sa photo, une photo et une source Unsplash ne servent qu'à un bien, jamais sous 800 × 600, chaque fichier crédité) ; E2E (fiche du bien n° 1 : 5 photos, la façade en photo principale ; meulière suspendue : 3 photos en lecture seule, le double séjour en premier ; accueil).

### 2026-10-25 · Correctif · PR #46 · Espace du back office pour un compte non admin
- Corrigé : un compte sans le rôle admin qui ouvrait `/admin` (une 404) gardait ensuite l'espace du back office dans le navigateur (`SpaceProvider`). La cloche ouvrait alors le panneau du back office (« Voir les annonces à valider », une 404), et les onglets du bas devenaient ceux du back office sous 768 px. `useSpace` et `spaceFor` ignorent maintenant cet espace pour un tel compte (`allowedSpace`, `leenkey/navigation/spaces.ts`). Relevé par la relecture de la PR #43.
- Tests : unitaires (`allowedSpace`, `spaceFor`) ; E2E avec le seed (`seller_a`, 404 du back office puis retour à l'accueil : la cloche garde les filtres de la vente).

### 2026-10-25 · Correctif · PR #43 · Page 404 et page d'erreur en Façade
- Corrigé : la page 404 du site (`app/not-found.tsx`) et la page d'erreur générale (`app/error.tsx`) gardaient le thème du début du projet (bouton violet `bg-primary`, textes en dur). La 404 est celle de DESIGN 13.1, comme celle d'une annonce : aplat bleu sur tout l'écran, `facade.svg` en blanc à 55 %, « Cette page n'existe pas. », « Retour à l'accueil » ; titre de l'onglet « Page introuvable · Leenkey », sans lien canonique ni partage de l'accueil. La page d'erreur : « Ça n'a pas fonctionné. », « Réessayer », « Retour à l'accueil » et « Nous écrire » ; elle sert aussi aux annonces. Textes dans `lib/i18n/fr.ts` (`errors`).
- Corrigé : « Réessayer » redemande la page au serveur (site, annonce, conversation) ; avant, il réaffichait l'erreur sans nouvelle requête. Le back office ouvert par un compte sans le rôle admin ne se nomme plus dans le titre de l'onglet de sa 404.
- Ajouté : `NotFoundScreen` (`components/shared/not-found-screen.tsx`), la 404 commune au site et aux annonces ; `app/global-error.tsx`, la page d'erreur en français quand la mise en page racine échoue.
- Tests : E2E, en mobile et en desktop : adresse inconnue (réponse 404, titre, `noindex`, pas de lien canonique, lien, aplat bleu, axe) ; back office pour `seller_a` (404, titre, un seul `main`, pas de navigation du back office) ; annonce sans base (500, liens, « Réessayer » relance une requête).

### 2026-10-25 · Correctif · PR #42 · Ancres sous les en-têtes collants
- Corrigé : une ancre des pages publiques (« Découvrir notre vision » vers `/investir#vision`, `#formulaire`, `#tarifs`, `#contact`, sommaire des pages légales) arrivait environ 145 px trop bas : le `scroll-padding-top` de la V1 (145 px, et 165 px sous 640 px, `app/globals.css`) s'ajoutait aux marges des sections. La marge du défilement est maintenant celle des en-têtes collés en haut de la page : `data-sticky-header` (le `SiteMenu` sous 768 px, la `TopNav` ensuite) et `data-sticky-subheader` (l'en-tête de l'assistant de valorisation, 57 px ; celui d'une conversation, 73 px) ; aucune sur une page qui n'en a pas (pages légales, formulaires, back office). Les marges en double des sections sont retirées, le sommaire des pages légales arrive 24 px sous le haut de l'écran, et un champ qui prend le focus arrive avec son libellé (`scroll-margin-top` de 32 px).
- Tests : E2E, en mobile et en desktop. La marge égale la hauteur mesurée des en-têtes à 390, 768 et 1 280 px (accueil, une page légale, `/estimer`) ; « Découvrir notre vision » avec le défilement doux ; trois ancres au chargement ; le sommaire des CGU.

### 2026-10-24 · L1-51 · PR #41 · Sous-menu « Qui sommes-nous »
- Ajouté : « Qui sommes-nous » ouvre « Leenkey et son fondateur » (`/qui-sommes-nous`) et « Investir dans Leenkey » (`/investir`) : dans la barre haute à partir de 1 280 px (survol, clic, Entrée ou Espace ; Échap, clic ailleurs, sortie du focus ou du pointeur referment), dans le menu mobile sous son intitulé. Groupes de liens dans `NavItem` (`items`).
- Modifié : « Découvrir notre vision » (`/qui-sommes-nous`) mène à la section « La vision » de `/investir` ; le menu mobile ne répète plus « Investir » ; pied de page inchangé.
- Tests : unitaires (groupe, page courante, chaque page une fois dans le menu mobile) ; E2E (survol, clic, clavier, axe panneau ouvert, page courante, menu mobile, lien vers la vision).

### 2026-10-24 · L1-22 · PR #40 · Notifications
- Ajouté : notifications créées par la base (déclencheurs sur les messages et les annonces, fonction `notification_add` réservée au rôle de service, `notify()` pour les webhooks et les crons) : « Nouveau message » à l'autre partie (extrait de 140 caractères), « Une annonce attend votre relecture » à l'équipe, « Votre annonce est en ligne » et « Votre annonce est à corriger » au vendeur ; ouvrir une conversation marque lues ses notifications.
- Ajouté : cloche en temps réel (vendeur, acquéreur, back office) et son panneau (DESIGN 10.7) : filtres de l'espace, groupes « Aujourd'hui », « Cette semaine », « Plus ancien », `NotificationItem`, « Tout marquer comme lu », chargement, erreur, vide ; `FilterPillButtons`.
- Ajouté : envoi groupé des emails par `/api/cron/send-notification-emails` (pg_cron toutes les 5 minutes, secrets `site_url` et `cron_secret` du Vault) : « Nouveau message » (au plus un par conversation toutes les 15 minutes, aucun si lu), « Annonce à valider » et « N annonces à valider » (au plus 3 par heure) ; réservation avant l'envoi, nouvel essai 15 minutes plus tard, rien après 24 h ; aucun lien écrit par un utilisateur dans un email.
- Ajouté : `/compte/notifications` (préférence « Nouveaux messages »), lien depuis `/compte`, la roue du panneau et le pied des emails ; aperçu des emails `/design/emails`.
- Modifié : « Annonce à valider » ne part plus à l'envoi de l'annonce (L1-13) mais avec le cron ; `scripts/local-stack.sh env` donne `CRON_SECRET` et la clé de service de la pile locale.
- Migration : `20261024100000_notifications.sql` (colonnes `data`, `group_key`, `email_after`, `email_skipped_at`, index, Realtime, déclencheurs, file d'envoi, `cron_call`, tâche planifiée). Aucune politique RLS modifiée.
- Après la revue : email d'équipe filtré contre l'hameçonnage, réservation des seules lignes non lues, notifications de relecture lues quand l'annonce quitte la relecture, `cron_call` limité aux routes du site, liens des notifications internes au site, « d'Alice », focus de « Tout marquer comme lu », migration rejouable.
- Tests : pgTAP `rls_notifications.sql` (47) ; unitaires (regroupement, contenu des emails, envoi et nouvel essai, cloche, libellés, liens dans les mots d'un utilisateur, porte du cron, `notify()`) ; E2E `notifications-live` (cloche en direct entre deux navigateurs, panneau, filtres, lecture, téléphone, préférences, back office, route du cron) ; envoi groupé vérifié sur la pile locale, pg_cron et pg_net compris.

### 2026-10-23 · L1-50 · PR #39 · Pages vitrines dans la direction de la V1
- Modifié : `/concept`, `/tarifs`, `/faq`, `/investir` et `/qui-sommes-nous` reprennent la direction de la V1, comme l'accueil (« oui » de Younes). Heros bleu nuit à trame de points avec leur surtitre ou leur pastille ; surtitres de la V1 au-dessus des titres ; cartes de la V1 sur blanc ou bleu pâle, cartes de verre sur navy. `/concept` : « Option 1 » et « Option 2 » avec « ou » entre elles, l'outil en quatre cartes numérotées 01 à 04 sur navy, ce qui vient ensuite avec ses icônes. `/tarifs` et `/faq` sur navy, « Commencer gratuitement » en dégradé. `/investir` : marché et vision en deux colonnes, l'encart « 15 000 € prélevés sur une seule vente à 300 000 € », la frise de l'état d'avancement, « Source 1 » à « Source 3 », la feuille de route en cartes larges, le message sur fond sombre avec son guillemet, le formulaire sur navy. `/qui-sommes-nous` : la photo de Cédric dans le hero avec sa carte, les chiffres en dégradé, les valeurs sur navy, le dernier appel sur blanc. Dernier appel bleu de la V1 ailleurs.
- Ajouté : `ShowcaseHero` (le hero de l'accueil mis en commun), `FaqList` en cartes de la V1 (claire ou sombre), `CtaPanel` de la V1 (bleu ou clair), `NumberBadge`, `SegmentedPicker tone="dark"` (le sélecteur de `/tarifs` sur navy, anneau de focus blanc), `MarketingSection align="start"`, `RichText tone="dark"` ; exemples au catalogue `/design`.
- Inchangé : chiffres sans source et projections retirés (Q53), textes de la V1 mot pour mot, formulaire de `/investir` (mêmes champs, `source` « investir »).
- Retiré : deux restes de L1-43 sur `/investir`, « Zéro acteur dominant côté vendeur » et le « 100 » de « Accompagner les 100 premiers vendeurs » (Q53).
- Tests : unitaires (surtitres de chaque page, encart de `/investir` égal à 5 % de 300 000 €, rien de retiré par L1-43 qui revienne) ; E2E des pages du site (surtitres en capitales, heros, liens des appels, questions sur navy au clavier) ; axe sans violation sérieuse en mobile et desktop.

### 2026-10-23 · L1-49 · PR #38 · Accueil dans la direction de la V1
- Modifié : l'accueil reprend le design et le parcours de la V1 (demande de Younes). Hero de la V1 : fond bleu nuit à trame de points, badge « Ni agence, ni seul · Vendre accompagné », titre avec « votre vente. » en dégradé, « Voir ma valorisation » sur le premier écran et « Je cherche un bien à acheter » dessous, trois promesses à pictogrammes, photo de la maison à la courbe de la V1 avec sa carte de valorisation (« Exemple », valeur et fourchette calculées par le moteur de l'estimateur, sur ses prix de référence, pour une maison de Saint-Michel-sur-Orge) et la pastille « Rapport PDF · Quatre pages, par email ». Puis « Où en êtes-vous » juste après, en quatre cartes numérotées 01 à 04 et une réponse avec son action à droite ; surtitres de la V1 au-dessus des titres centrés ; trois étapes numérotées avec pictogrammes ; « Les derniers biens » après l'aperçu de l'espace vendeur ; comparatif en tableau (coches et croix, colonne Leenkey encadrée) ; formules en cartes sombres ; questions dépliables ; formulaire dans une carte ; dernier appel sur le bleu dégradé.
- Ajouté : jetons `--lk-mist`, `--lk-mist-line`, `--lk-blue-mid`, `--lk-blue-bright`, rayons de 12 et 16 px, ombres et interlettrages de la V1, réservés à l'accueil et à `/contact` (qui reprend sa section Contact) ; bouton `cta` (dégradé, flèche qui avance) ; `MarketingSection look="showcase"` avec surtitre ; `PlanCard tone="dark"` ; titre mot à mot partagé (`hero-title.tsx`).
- Retiré : le chiffre « + 5,2 % vs prix agence » et la valeur écrite à la main de la carte de la V1 ; `BrandPanel` n'a plus de photo (`media`), le hero de l'accueil a son propre composant.
- Tests : unitaires (valeur de l'exemple égale à celle du moteur et figée, rien sur la photo qui la rattache aux ventes du secteur, surtitres, coches du comparatif, contrastes des nouveaux jetons, carte de formule sombre) ; E2E accueil (action des vendeurs sur le premier écran à 390 px, carte d'exemple sans contrôle, surtitres en capitales, tableau ou cartes du comparatif, questions dépliables, dernier appel, mots en dégradé lisibles à l'impression et en contraste forcé) ; axe sans violation sérieuse en mobile et desktop.

### 2026-10-20 · L1-48 · PR #37 · Tarifs de l'accueil en bleu foncé
- Modifié : « Un forfait fixe. Jamais de commission. » retrouve l'aplat bleu foncé de la V1, titre centré ; les prix des formules en grand en bas de chaque carte, alignés d'une carte à l'autre (`PlanCard` `priceSize="large"`) ; « Voir le détail des formules » en bouton centré sous les cartes. Les prix viennent toujours de la table `plans`.
- Tests : E2E accueil (aplat navy, titre centré, lien vers `/tarifs` ; prix de 36 px sur la base de seed) ; exemple au catalogue `/design`.

### 2026-10-20 · L1-46 · PR #36 · Photos de biens
- Ajouté : la photo d'une maison en haut de l'accueil, à droite du texte en desktop, dessous en mobile (comme le hero de la V1) ; les photos des biens de démonstration, déposées par `db:seed` dans le bucket `photos` avec le compte de seed du propriétaire, sans clé de service, et seulement sur les biens sans photo qu'il peut encore modifier (`scripts/seed-photos.mjs`, `supabase/seed/photos/`, provenance dans `CREDITS.md`) : trois maisons, converties comme une photo de vendeur. La photo de l'accueil s'affiche dès l'arrivée, carrée, demandée en priorité.
- Modifié : « Les derniers biens » prennent d'abord les annonces récentes qui ont une photo ; `BrandPanel` accepte une photo (`media`) à la place du dessin ; le chargeur d'images sert aussi les photos des pages publiques en trois largeurs.
- Droits : confirmés par Younes (Q57), la photo de l'accueil s'affiche aussi en production ; une photo des pages publiques aux droits non confirmés ne s'y afficherait pas ; le seed n'y tourne pas.
- Tests : unitaires (garde-fou des droits en production, photo de l'accueil aux trois largeurs, photos du seed uniques, de leur propriétaire, au-dessus du minimum des vendeurs et créditées, ordre des derniers biens, chargeur) ; E2E (photo du hero à la place du dessin, trois tuiles avec photo sur la base de seed).

### 2026-10-20 · L1-47 · PR #35 · Sections sombres de l'accueil
- Ajouté : « Ce que vous obtenez en quelques minutes. » retrouve l'aplat bleu foncé et la courbe montante de la V1, ses quatre éléments posés dessus (une ligne verticale les relie en mobile), qui arrivent quand la courbe se trace ; « Vous savez toujours quoi faire ensuite. » retrouve l'aperçu de l'espace vendeur et la légende de la V1 « Aperçu de l'espace vendeur, avec des données d'exemple. », sur « Ma vente » tel que la V2 le montre (maquette du tableau de bord : étape 3 sur 6, prochaine action, trois chiffres, « À faire », conversations), étiqueté « Exemple », dont les étapes se remplissent et la première tâche se coche. Jeton `--lk-blue-light` (accent sur navy, 6,86:1).
- Non repris de la V1 : étiquettes en capitales, numérotation « 01 » à « 04 », dégradés, halo, icône de maison, flèche du bouton, le contenu de son aperçu (parcours en 4 étapes, graphique, chiffres et bouton que la V2 n'a pas).
- Tests : unitaires (légende, aucun « portail » ni « estimation », séparateurs) ; E2E accueil (aplat navy, quatre éléments, aperçu nommé par ce qu'il montre, légendé et sans contrôle) et mouvement des pages publiques.

### 2026-10-20 · L1-45 · PR #34 · Finitions de l'accueil et du site
- Ajouté : « Qui sommes-nous » (à partir de 1 280 px) et « Contact » (à partir de 1 024 px) dans la barre haute, les deux dans le menu mobile ; page `/contact` (le formulaire de l'accueil, même envoi vers `/api/contact`), ajoutée au sitemap. Mouvement des pages publiques inspiré de l'accueil V1 (DESIGN 9) : les mots du titre d'un hero montent un à un, le dessin de la façade se trace, les titres et blocs des sections montent en place à leur entrée dans l'écran (les cartes l'une après l'autre), trait sous les liens du menu, flèche des liens « Voir les… », zoom des photos de biens au survol, réaction des boutons à la pression ; rien n'est caché sans JavaScript, avec « réduire les animations » ou à l'impression.
- Modifié : les mots mis en valeur des titres de la V1 reviennent en bleu plein (accueil, concept, tarifs, investir, qui sommes-nous), la ligne de cote du dessin sous « votre vente. » dans le hero ; espaces insécables avant « : ? ! ; » dans les textes des pages publiques ; titres de section à 40 px en desktop, chapeaux à 18 px ; colonne Leenkey du comparatif en aplat bleu ; tuiles « Les derniers biens » en 3:2 ; « Nous contacter » de `/qui-sommes-nous` mène à `/contact`.
- Tests : unitaires (liens de la barre haute et du menu, sitemap, accents, contraste de l'accent) ; E2E `site-motion.spec.ts` (montée au défilement sur les sept pages publiques, rien de caché à la fin de la page, mouvement réduit sans aucun délai, sans JavaScript), barre haute sans chevauchement à 768, 1 024 et 1 280 px, `/contact` ; chaque analyse axe passe en mouvement réduit (la page entière, sans fondu en cours).

### 2026-10-19 · L1-21 · PR #33 · Messagerie
- Ajouté : messagerie acquéreur ↔ vendeur (SPEC 8.6). « Contacter le vendeur » et « Demander une visite » (texte de visite déjà écrit, jusqu'aux visites de L3) ouvrent le premier message (`/messages/nouveau`), après l'inscription sans session ; liste `/messages` (vignette, interlocuteur, heure, dernier message, non lu, regroupement par bien pour un vendeur de plusieurs biens), conversation `/messages/[id]` (en-tête avec le libellé exact du financement de l'acquéreur pour le vendeur, séparateurs de date, bulles, champ qui grandit, Entrée pour envoyer au clavier), deux colonnes à partir de 1 024 px ; échanges et liste en temps réel (Supabase Realtime), lu à l'ouverture ; signalement d'une conversation avec son motif ; conversation close et compte suspendu signalés. Composants `ConversationHeader`, `MessageBubble`, `SystemMessage`, `MessageDate` et `Composer`, au catalogue `/design` ; jeton de rayon `--radius-lk-xs` (coin de bulle, 2 px).
- Modifié : sur une annonce, un visiteur connecté va directement au premier message (il était renvoyé vers l'inscription) ; la note « Un compte acquéreur est nécessaire… » ne s'affiche plus qu'aux visiteurs sans session ; le premier contact donne le rôle acquéreur à un compte qui ne faisait que vendre.
- Migration : `20261019220000_messaging.sql` (Realtime sur `messages` et `conversations`, limites de 20 messages par heure et de 5 nouvelles conversations par jour avec un verrou par expéditeur contre les requêtes simultanées, `conversation_open` : la conversation et son premier message en une transaction, `conversation_summaries` : la liste du participant, un seul signalement ouvert par participant et par conversation), avec `supabase/tests/rls_messaging.sql` (41 tests).
- Tests : unitaires (présentation, regroupement, liens de contact, fusion des messages, jours du fil, erreurs de la base, actions serveur, formats « 9:12 » et « hier ») ; E2E `messaging.spec.ts` (liens sans session, en mobile et desktop) et `messaging-live.spec.ts` sur la pile locale (deux navigateurs en temps réel, lu et non lu, premier message depuis « Demander une visite », liste du vendeur regroupée en direct, signalement au clavier, propriétaire mené à sa fiche, accessibilité). Pile locale : Supabase Realtime ajouté.

### 2026-10-19 · L1-44 · PR #32 · Estimateur re-stylé en « Façade »
- Modifié : le wizard de valorisation et son résultat en « Façade » (Archivo, couleurs, tailles, rayons, composants du design system), sans changer la logique ni les mots de la V1 : emojis et flèches retirés (DESIGN 1), étiquettes au-dessus des titres et logo du résultat retirés, une seule action principale par écran (« Créer mon annonce » sur le résultat), « Bonjour, voici… » sans prénom ; fenêtre « Prendre contact avec un conseiller » devenue le dialogue du design system (plein écran en mobile, Échap, focus gardé puis rendu) ; panneaux latéraux collés en desktop seulement.
- Retiré : les polices de la V1 (Sora, DM Sans, Poppins) et `app/v1-fonts.css` : Archivo est la seule police du site.
- Corrigé : lien « politique de confidentialité » de la case de consentement (il ne menait nulle part) ; accessibilité (état des choix annoncé, libellés liés aux champs, cases à cocher du design system, curseur de surface nommé, barre de progression lue, sélecteur de fichiers de l'étape 11 au clavier, cibles de 44 px, plus de texte sous 11 px) ; champ en erreur sans bordure rouge ni anneau de focus (règle V1 invalide), désormais lié à son message (`aria-invalid`, `aria-describedby`) ; boutons d'une question groupés sous son libellé ; cases de l'étape « Extérieur » sur toute leur colonne ; bouton du rapport par email sur deux lignes lisibles en mobile ; pied de page qui passait de 1 px sous la barre du wizard.
- Tests : E2E `estimator.spec.ts` (Archivo seule sur `/estimer` et l'accueil, aucun emoji, aucune violation d'accessibilité sérieuse sur les étapes 1, 2 et 12, le résultat et le dialogue ; champ en erreur ; groupes nommés ; consentement et lien vers la politique de confidentialité ; dialogue au clavier : focus gardé, Échap, refus de fermer pendant l'envoi ; en mobile et desktop) ; non-régression du moteur inchangée.

### 2026-10-19 · L1-14b · PR #31 · Modification d'une annonce envoyée
- Ajouté : modification d'une annonce en relecture, en ligne ou en pause depuis sa fiche, qui garde son statut (SPEC 8.3) : caractéristiques (`/vendeur/biens/[id]/modifier/caracteristiques`), prix, titre et description (`/modifier/annonce`), avec « Annuler » et « Enregistrer », toujours complètes, et un message de confirmation au retour sur la fiche ; photos gérées directement dans l'onglet Photos (ajout, ordre, légende, suppression), brouillon compris.
- Modifié : l'adresse ne change plus une fois l'annonce envoyée (seul l'admin la corrige) ; annonce suspendue ou vendue en lecture seule ; le motif d'une suspension s'affiche sur sa propre ligne ; le focus après « Marquer comme vendu » est posé une fois le dialogue fermé (il pouvait se perdre sous charge).
- Migration : `20261019120000_listing_edits.sql` (photos ajoutées une fois l'annonce envoyée, jamais à une annonce vendue ; adresse figée par le trigger `properties_keep_address`), avec `supabase/tests/rls_listing_edits.sql` et `rls_photos.sql` mis à jour.
- Tests : unitaires (ce qui se modifie selon le statut, liens de modification, actions serveur des caractéristiques et de l'annonce une fois envoyée) ; E2E (`property-edit.spec.ts` sur la pile locale : caractéristiques, prix, titre, description et photo d'une annonce en ligne, visibles aussitôt sur sa page publique ; adresse figée ; specs de la fiche, des statuts et des photos mises à jour).

### 2026-10-19 · L1-14a · PR #30 · Fiche du bien et actions de statut
- Ajouté : page d'un bien `/vendeur/biens/[id]` (SPEC 8.3) avec son statut, ses chiffres clés (surface, pièces, étage, prix au m²), ce que veut dire le statut (relecture, remarque de Leenkey, mise en ligne, pause, suspension en lecture seule avec son motif, vente) et les onglets Infos, Photos et Annonce. Actions par les fonctions SQL : reprendre ou supprimer un brouillon (confirmation), corriger une annonce refusée, mettre en pause, remettre en ligne, marquer comme vendu (confirmation, prix final facultatif et privé). Onglet « Dossier » : la fiche du bien, ou la liste des biens. « Compléter mon annonce » dans le panneau des notifications vide. Composants `LinkTabs` et `ConfirmDialog`, au catalogue `/design`.
- Modifié : chaque bien de « Ma vente » ouvre sa fiche ; les étapes de la création d'une annonce envoyée, l'écran « C'est envoyé » après la relecture et les emails « annonce reçue », « à corriger » et « suspendue » mènent à la fiche du bien. L1-14 livrée en deux parties : L1-14b (modification d'une annonce envoyée ou en ligne) ajoutée.
- Tests : unitaires (onglets, actions par statut, reprise de la création, chiffres clés, tableau des caractéristiques, actions serveur et leurs refus, lien de l'email) ; E2E (`property-sheet.spec.ts` en mobile et en desktop : annonce en ligne, en relecture, à corriger, bien d'un autre vendeur, « Dossier », panneau vide ; `property-status.spec.ts` sur la pile locale : pause et remise en ligne, vente avec prix vérifié, suspension en lecture seule, suppression d'un brouillon) ; specs de la création mises à jour.

### 2026-10-19 · L1-43 · PR #29 · Investir, qui sommes-nous, pages légales et estimateur en V2
- Ajouté : `/investir` et `/qui-sommes-nous` refaits en composants « Façade » (hero, sections dans l'ordre de la V1, appel final ; en-tête et pied V2). `/investir` : jalons avec leur étape (`StagePill`, au catalogue `/design`), sources de revenus, feuille de route, questions dépliables, contacts directs WhatsApp et email, formulaire au même contrat que la V1 (`#invest-form`, source `investir`). `/qui-sommes-nous` : parcours de Cédric, son histoire à côté de sa photo (WebP 720 px, 38 Ko), valeurs, contact par le formulaire de l'accueil. Redirections permanentes des adresses `/pages/*.html` de la V1 vers leur page V2.
- Modifié : mentions légales et CGU de la V1, textes inchangés, sur le gabarit des pages légales (G10 : date de mise à jour, sections avec ancres, sommaire cliquable des CGU, tuiles d'identité, encart « Important ») ; les CGU restent la version 1.0 acceptée à l'inscription. `/estimer` dans l'en-tête et le pied V2, le wizard gardant son style et sa logique V1 (sa barre de progression se colle sous l'en-tête, le pied reste visible au-dessus de sa barre fixe). Textes de Cédric repris mot pour mot, sauf les chiffres de marché sans source, les projections et objectifs chiffrés, « diffusion auto », « modèles entraînés », étiquettes, flèches et emojis (liste dans `DECISIONS.md`) ; question Q53 (sources, parcours, statuts, sollicitation d'investisseurs par une SAS). Tâche L1-44 ajoutée : estimateur re-stylé (DESIGN 13.1).
- Supprimé : `SiteLayout`, le menu et le pied V1 (`components/site/`), `HtmlPage`, `public/pages/` (`investir.html`, `leenkey.css`, `leenkey.js`, `leenkey-animations.css`) et l'en-tête `Cache-Control` de `/pages/*`, `public/cedric.jpg` (remplacé par sa version WebP).
- Tests : unitaires (liens WhatsApp et email, textes de `/investir` sans projection, ancres et numérotation des textes légaux, version des CGU = `LEGAL_VERSIONS`, prix des CGU vérifiés contre le seed) ; E2E (`site-pages.spec.ts` : titres, en-tête et pied, accessibilité, corrections, formulaire investir, photo et liens de `/qui-sommes-nous`, pages légales et sommaire ; `reprise-v1.spec.ts` : estimateur dans le cadre V2, pied au-dessus de la barre fixe, redirections des adresses V1).

### 2026-10-19 · L1-42 · PR #28 · Concept, tarifs et FAQ en V2
- Ajouté : `/concept`, `/tarifs` et `/faq` refaits en composants « Façade » (hero, sections, appel final ; en-tête et pied V2). `/tarifs` : les trois formules lues dans `plans` (texte, liste des prestations, prix ; SPEC 11 bis), Autonomie mise en avant, sélecteur « Mon économie vs agence » (économie indicative sur l'exemple à 350 000 €). `/faq` : six questions dépliables (`FaqList`, au catalogue `/design`).
- Modifié : textes V1 repris mot pour mot, sauf les listes de prestations de l'ancienne offre (remplacées par celles des formules vendues), « portails » et « entièrement gratuit » sur `/concept`, les « 42 jours » de la FAQ, emoji, flèches et numérotation (liste dans `DECISIONS.md`). Questions Q51 (délai de vente) et Q52 (« questions juridiques »).
- Supprimé : `public/pages/concept.html`, `tarifs.html`, `faq.html`.
- Tests : unitaires (texte des formules, économie, prix des textes vérifiés contre le seed) ; E2E (`site-pages.spec.ts` : titres, en-tête et pied V2, accessibilité, corrections du concept, questions au clavier, formules et économie du seed, message sans base).

### 2026-10-19 · L1-41 · PR #27 · Accueil en V2
- Ajouté : accueil refait en composants « Façade » (décision du 2026-10-19, « V2 finale ») : hero `BrandPanel` avec « Je vends » (estimateur) et « J'achète » (annonces), « Les derniers biens » (3 dernières annonces publiées, masqué sous 3), puis les sections de la V1 dans leur ordre et avec leurs ancres : situation (« Où en êtes-vous dans votre vente ? »), trois étapes, valorisation, aperçu de l'espace vendeur, comparatif, formules (noms et prix lus dans `plans`), questions, formulaire de contact (même contrat que la V1 vers `/api/contact`), appel final. En-tête mobile des pages publiques (logo et « Menu » plein écran avec toutes les pages du site) ; « Tarifs » dans la barre haute à partir de 1 024 px ; pages du site (« Découvrir Leenkey ») dans le pied de toutes les pages V2. Composants : `MarketingSection`, `PlanCard`, `MoreLink`, `SiteMenu`, bouton `outline-inverse`, au catalogue `/design`.
- Modifié : textes V1 repris mot pour mot, sauf les chiffres inventés, la numérotation décorative, les flèches et emojis, « sous 24 h » devenu « sous 48 h, 7 j/7 » pour le formulaire de contact et « portails » devenu « Leenkey » (liste dans `DECISIONS.md`). La tâche de l'accueil, numérotée L1-40 par erreur (déjà la vente conforme), devient L1-41 ; L1-42 et L1-43 ajoutées (reste du site public en V2). CLAUDE.md section 10 et `/tache` : livraisons vérifiées par Claude Code, plus de liste de tests manuels en préprod. Question Q50 (appel de 30 minutes dans la FAQ).
- Supprimé : `public/pages/landing.html` et ses préchargements dans `app/layout.tsx`.
- Tests : unitaires (derniers biens, formulaire de contact, situations, règles éditoriales de tous les textes du site, liens de navigation) ; E2E (`home.spec.ts`, avec et sans base : hero, ancres, situations, formulaire avec erreurs, envoi et refus, menu mobile au clavier, barre haute, pied de page, accessibilité, derniers biens et formules du seed).

### 2026-10-19 · Navigation · PR #26 · Acheter et vendre avec un même compte
- Modifié : en mobile, les barres d'onglets vendeur et acquéreur passent à 5 onglets, celui du milieu menant à l'autre côté : vendeur « Ma vente / Dossier / Acheter / Messages / Compte », acquéreur « Chercher / Favoris / Vendre / Messages / Compte » (« Vendre » : l'espace vendeur une fois connecté, la page d'accueil sans session). Un vendeur consulte les annonces depuis son espace, un acquéreur met en vente depuis le sien ; rien ne change en desktop ni dans le back office (`DECISIONS.md` 2026-10-19, DESIGN 10.6, SPEC section 6).
- Tests : unitaires (onglets de chaque espace, connecté ou non, routes existantes) ; E2E sur la pile de seed (vendeur vers les annonces puis retour, acquéreur vers « Ma vente », libellés entiers à 390 px).

### 2026-10-19 · L1-13b · PR #25 · Reprise depuis l'estimateur
- Ajouté : `/api/estimate` garde l'analyse de valeur (`estimation_record`, session de l'appelant) et ajoute `estimationId` et `claimToken` à sa réponse V1. Le résultat de l'estimateur propose « Créer mon annonce » : création du bien avec `?estimation=`, par l'inscription vendeur pour un visiteur sans compte, puis rattachement de l'analyse avec le jeton gardé dans ce navigateur (`estimation_claim`). Étape 1 : adresse de l'analyse cherchée de nouveau ; brouillon créé avec les caractéristiques reprises (vérifiées comme à l'étape 2), l'analyse et sa valeur (rappel de l'étape 3) ; `InfoNote` « Repris de votre analyse de valeur du [date]. Vérifiez et complétez. » aux étapes 1 et 2 ; une même analyse ne crée jamais deux biens. Question Q49 (mention de conservation de l'analyse).
- Modifié : les caractéristiques de l'étape 2 s'écrivent par `leenkey/properties/columns.ts`, partagé avec la création depuis l'analyse.
- Tests : unitaires (réponses du wizard vers le bien pour chaque type, valeurs refusées laissées vides, arguments de l'enregistrement, réponse de la route, lien du résultat, jeton gardé dans le navigateur) ; E2E sur la pile de seed (analyse d'un vendeur connecté jusqu'à l'annonce en validation, critère de L1-13 ; analyse sans compte reprise après la connexion dans ce navigateur, pas dans un autre ; bouton du résultat de l'estimateur).

### 2026-10-19 · Accueil · PR #24 · Accès aux annonces et à l'espace depuis les pages marketing
- Ajouté : « Acheter » et « Mon compte » dans le menu des pages marketing et de l'estimateur (bouton « Menu » sous 1 240 px). Tâche de l'accueil enrichi (SPEC 8.1) ajoutée au plan (numérotée L1-40 par erreur, devenue L1-41).
- Tests : E2E du menu en desktop et en mobile.

### 2026-10-18 · L1-13a · PR #23 · Prix, description, aperçu et envoi en validation
- Ajouté : étape 3 de la création `/vendeur/biens/[id]/prix` : prix en euros, rappel de l'analyse de valeur avec l'écart du prix en pourcentage (`InfoNote`, dans `/design`), titre proposé d'après le bien et modifiable, description de 1 200 caractères avec compteur ; l'annonce est créée au premier enregistrement (son prix est alors demandé), « Continuer » demande le prix et la description. Étape 4 `/vendeur/biens/[id]/apercu` : la page annonce elle-même dans un cadre bordé, boutons de contact inactifs, motif du refus au-dessus d'une annonce refusée, puis « Envoyer en validation ». Écran de fin `/vendeur/biens/[id]/envoye` (`EndOfFlow`, dans `/design` : « C'est envoyé. », récapitulatif de l'annonce dessous à partir de 768 px). Emails « Annonce reçue » au vendeur et « Annonce à valider » à Leenkey (`ADMIN_NOTIFICATION_EMAIL`, pied de page interne), envoyés après la réponse. « Ma vente » reprend un brouillon à l'aperçu.
- Modifié : la page annonce, l'aperçu du vendeur et la fiche du back office lisent l'annonce de la même façon (`leenkey/listings/listing-row.ts`) ; le corps de la page annonce devient `ListingBody`, partagé avec l'aperçu ; `PriceColumn` accepte des boutons inactifs.
- Tests : unitaires (règles de l'étape 3, écart au prix, création puis mise à jour de l'annonce, conflit de deux onglets, champs refusés et leurs messages, envoi en validation et ses refus, emails et leurs destinataires, un échec qui reste isolé) ; E2E sur la pile de seed (création complète jusqu'à l'envoi en mobile, erreurs et focus, reprise à l'aperçu depuis « Ma vente », colonne de prix inactive en 1 280 px, écran de fin, étapes fermées après l'envoi, accessibilité).
- Pas de migration.

### 2026-10-18 · Logo · PR #22 · Logo officiel
- Modifié : le logo de leenkey.fr (maison et clé, « leenkey ») remplace le mot « Leenkey » en texte dans la barre de navigation, la barre du back office (en blanc), la connexion, l'inscription, les pages légales et l'image de partage des annonces (en blanc, le mot sans son fichier). Composant `Logo` dans `/design`, fichiers `public/brand/logo.svg` et `logo-white.svg` (recadrés sur le dessin). Jeton `text-lk-logo` retiré. `DESIGN.md` 10.6, 12.1 et 14.
- Tests : unitaire de l'image de partage (le logo dessiné, absent sans son fichier) ; E2E et accessibilité des pages concernées.

### 2026-10-18 · L1-12 · PR #21 · Photos du bien
- Ajouté : `PhotoUploader` à la fin de l'étape 2 de la création (grille de 4, « Principale », compteur « 6 / 15 », « Ajouter des photos », dépôt de fichiers) : JPEG, PNG ou WebP de 10 Mo au plus, réduits dans le navigateur au-delà de 3,5 Mo (limite de Vercel), convertis par le serveur en WebP 400, 800 et 1 600 px (`core/images/webp.ts`, `sharp`), redressés et sans métadonnées ; refus expliqués fichier par fichier (format, taille, 800 × 600 px au minimum, 15 au plus) ; ordre au clavier, à la souris et depuis la fiche d'une photo (légende, photo principale, avant, après, suppression confirmée) ; « Continuer » attend la fin des envois. Route `/img` : URL signée d'une heure, cache de 50 minutes pour une photo d'annonce en ligne, sans cache pour un brouillon, 404 sinon ; loader `next/image` maison (`lib/images/loader.ts`), sans l'optimiseur de Vercel. Photo principale dans la recherche, les favoris, « Ma vente », le back office et l'image de partage de l'annonce (`/api/og`, recadrée en JPEG ; le dessin si elle ne peut être lue, gardé une minute en cache) ; galerie de la page annonce (textes alternatifs) et de la fiche admin. Composant `Photo` partagé (fondu de 160 ms pour une photo affichée après le chargement de la page, celles de la page envoyée par le serveur s'affichant sans attendre le JavaScript ; dessin de marque si l'image ne se charge pas). « + 1 photo » au singulier dans la galerie. Pile locale : service Supabase Storage et route `/storage/v1` de la passerelle.
- Migration : `20261018100000_photos.sql` (bucket privé `photos`, WebP de 2 Mo au plus ; politiques `photos_files_*` sur `storage.objects` sans clé service ; `photos_before_insert` : 15 au plus, place et photo principale sous verrou du bien, ajout pendant la création seulement ; `photos_after_delete` ; contrainte de chemin `{property_id}/{uuid}` ; `photos_reorder` ; `public_listing_photos` ; rejouable). Dépendance pré-approuvée `sharp` déclarée.
- Corrigé : l'image de partage d'une annonce répondait par une erreur quand Google Fonts était injoignable (liste de polices vide) ; elle prend la police par défaut. Dans la galerie desktop, la vignette « + 2 photos » s'annonçait « Agrandir la photo 5 sur 7 » sans son texte visible (WCAG 2.5.3) : « + 2 photos, agrandir la photo 5 sur 7 ».
- Modifié : CLAUDE.md (`core/images/` dans l'arborescence ; section 9 : exception au `revalidatePath` pour une action dont le composant garde l'état), `docs/SECURITE.md` (photos, CSP et `img-src`), test L1-04 aux chemins de photo `{property_id}/{uuid}`, test L1-11 avec buyer_d. `docs/SECURITE.md` : modération d'une annonce en ligne à fermer avec L1-14. Question Q48 (photos de démonstration du seed).
- Tests : 38 tests de permissions (place et photo principale, écrites seulement par `photos_reorder`, ordre tolérant, photos de nouveau permises pour une annonce refusée, 15 au plus, chemins, dépôt seulement par le propriétaire d'un bien modifiable, aucun fichier d'un brouillon pour les autres comptes ni le visiteur, lecture sans suppression par l'admin et par un acquéreur, une photo déclarée d'une annonce en ligne pour tous mais jamais un fichier déposé sans sa photo, ni photo ni fichier ajoutés après l'envoi en validation (pas même un fichier déposé avant), annonce suspendue en lecture seule) ; unitaires (route `/img` : photo publique en cache, brouillon signé sans cache pour son propriétaire, 404 sinon ; image de partage avec la photo, dessin de secours ; noms des vignettes de la galerie ; conversion de vraies images : trois largeurs, jamais agrandies, orientation, métadonnées, PNG et WebP, refus d'un GIF et d'un faux fichier, minimum ; noms de fichiers, loader, textes alternatifs, validations) ; E2E sur la pile de seed avec stockage (envoi de deux photos, URL signée privée pour le propriétaire et 404 pour un visiteur, refus d'un PDF, d'une photo trop petite et d'un faux JPEG, légende, ordre au clavier gardé après rechargement, photo principale depuis la fiche avec le focus gardé, suppression confirmée, 15 au plus, vignette de « Ma vente », accessibilité).

### 2026-10-17 · L1-11 · PR #20 · Création du bien, étapes 1 et 2
- Ajouté : création du bien en plein écran (`app/(forms)`, G5). Étape 1 `/vendeur/biens/nouveau` puis `/vendeur/biens/[id]/adresse` : adresse cherchée dans la Base Adresse Nationale (`core/geo/`, liste de suggestions au clavier, nombre d'adresses annoncé), point géocodé de nouveau sur le serveur pour l'adresse choisie (même libellé, jamais une voisine), bien enregistré en brouillon ; après le choix, focus sur « Continuer » et adresse annoncée ; un double clic ne crée pas deux biens. Étape 2 `/vendeur/biens/[id]/caracteristiques` : type, surface, pièces, chambres, étage, DPE, atouts, Carrez, étages, année, chauffage, GES, charges, taxe foncière, lots ; champs selon le type, comme la page annonce les montre (maison et autre bien : « Niveaux », sans étage ni ascenseur, Carrez d'un lot de copropriété montrée par la page annonce quand elle est renseignée ; terrain : surface et taxe foncière), appliqués aussi par le serveur ; charges et taxe au centime ; au moins une pièce pour un logement ; « Enregistrer » et « Précédent » gardent le brouillon, « Continuer » demande type, surface et pièces ; Entrée vaut « Continuer ». Étape 3 en attente de L1-13. « Ma vente » liste les biens avec leur vignette (56 × 56, statut sous le texte en mobile) et reprend un brouillon à son étape ; « Créer mon annonce ». Les étapes ne modifient qu'un brouillon ou une annonce refusée du vendeur ; barre d'actions en bas de l'écran en mobile, « Précédent » flex 1 et « Continuer » flex 1,4 ; titre de page par étape. `PropertyThumb` partagé avec le back office (dans `/design`) ; boutons occupés jusqu'à l'affichage de l'étape suivante. Après l'inscription, un vendeur arrive sur la création du bien ; un compte qui crée un bien devient vendeur. Composants `AppHeader`, `ProgressBar` et `FormActionBar` dans `/design`.
- Migration : `20261017150000_property_drafts.sql` (type, surface et pièces facultatifs pour un brouillon, `listing_submit` les exige et verrouille le bien pendant l'envoi, déclencheur `properties_keep_complete` : un bien envoyé en validation les garde, quel que soit l'auteur ; rejouable).
- Modifié : CLAUDE.md (pile : géocodage par la Base Adresse Nationale, provisoire, Q46 ; `core/geo/` dans l'arborescence), `.env.example` (`GEOCODER`, `GEOCODER_URL` ; `GEOCODER=fixtures` ignoré en production), `docs/juridique/prestataires.md` (IGN, Géoplateforme). Question Q47 (DPE exigé pour l'envoi en validation ?).
- Tests : 26 tests de permissions (brouillon, position publique à 200 m au plus, envoi refusé tant que le bien est incomplet, bien envoyé ou en ligne qui garde type, surface et pièces pour le vendeur et l'admin, de nouveau modifiable après une annulation de l'envoi ou un refus, autres comptes et visiteur refusés) ; unitaires (nombres en français, règles des caractéristiques, champs selon le type, centimes, étapes de la création, requête et réponse de la Base Adresse Nationale, libellés comparés, adresses de démonstration) ; E2E sur une pile de seed locale avec `GEOCODER=fixtures`, projet `seed-mutations` (création complète en mobile, barre en bas de l'écran, erreurs et focus, Entrée, maison enregistrée sans étage, reprise depuis Ma vente, changement d'adresse, 404 pour le bien de seller_b, annonce en ligne renvoyée vers Ma vente, accessibilité).

### 2026-10-17 · L1-19 · PR #19 · Back office des annonces
- Ajouté : `/admin/annonces` (résumé, recherche, filtres par statut, cartes en mobile, tableau en desktop) et `/admin/annonces/[id]` (statut, vendeur, formule, motif, aperçu, historique) ; décisions « Valider et publier », « Refuser avec motif », « Suspendre », « Remettre en ligne », motif obligatoire choisi parmi des motifs fréquents ou écrit (écran plein en mobile, dialogue de 520 px en desktop, focus rendu au bouton) ; résultat annoncé et focalisé en haut de page, sans réponse du serveur, message et « Recharger la page », le motif gardé dans le dialogue ; annonces hors zone signalées d'après leur commune ; liste coupée à 200 annonces signalée. Composants `FilterPills`, `DataTable` (avec `DataTableRowHeader`) et `Textarea` dans `/design` ; `InlineAlert` sans rôle dans une région annoncée (`live={false}`).
- Modifié : les conditions acceptées sont lues une fois par requête dans `requireProfile`.
- Ajouté : premiers emails de la V2 (annonce publiée, à corriger, suspendue) en React Email (`emails/`), envoyés par Resend (`core/notifications/email.ts`), vers `EMAIL_TEST_INBOX` seulement hors production (le back office le dit) ; référence de l'annonce dans le sujet, réponse vers l'adresse de contact (la boîte de test hors production), motif avec ses sauts de ligne aussi dans la version texte, version texte sans capitales ; variable facultative `EMAIL_FROM`.
- Migration : `20261017120000_admin_listings.sql` (`admin_listings`, `admin_listing_counts` avec les droits de l'appelant, `admin_listing_seller_contact`, réservées à l'admin, sans table).
- Tests : 34 tests de permissions (l'admin seul, les quatre autres comptes et un visiteur refusés, droits d'exécution retirés au visiteur, recherche de `%`, `_` et `\` comme caractères) ; unitaires (schéma des décisions, longueur du motif comme Postgres, erreurs SQL, zone de lancement, adresse de la liste, routage des emails, rendu des trois emails, version texte, voix « nous ») ; E2E sur une pile de seed locale, dans le projet `seed-mutations` joué après les autres avec `E2E_MUTATE=1` (publication, refus avec motif obligatoire, motif vidé à chaque ouverture, focus, suspension puis remise en ligne, recherche, cartes et écran plein en mobile, accessibilité de la liste, du dialogue et des cartes).

### 2026-10-17 · L1-18, L1-20 · PR #18 · Favoris, sitemap et robots
- Ajouté : cœur des favoris sur l'annonce (en haut de la galerie en mobile, à droite du prix en desktop), état affiché tout de suite et remis si l'enregistrement échoue (refus, réseau), cœurs d'une même annonce d'accord dans l'onglet ; sans session, il mène à l'inscription acquéreur avec retour à l'annonce. Page `/acquereur/favoris` : biens sauvegardés du plus récent au plus ancien (`PropertyCard compact` avec le cœur), favoris qui ne sont plus en ligne comptés et retirables (« Les retirer de mes favoris »), état vide. Actions `setFavorite` (Zod) et `clearOfflineFavorites` (sans saisie), avec la session et les RLS existantes de `favorites` ; identifiants envoyés par lots de 100. Un cœur changé dans l'onglet l'emporte sur une page lue avant, jamais sur une page lue après (autre compte, autre onglet). `FavoriteButton` dans `/design`.
- Ajouté : `/sitemap.xml` construit par `app/sitemap.ts` (pages de la V1, recherche, annonces publiées lues par pages jusqu'au total, chacune une fois ; reconstruit au plus toutes les heures ; base indisponible : pages seules au build, dernier sitemap gardé ensuite), à la place de `public/sitemap.xml`.
- Modifié : `robots.txt` de production, qui ferme les espaces protégés et les routes techniques (`/api/`, `/auth/`, `/confirmation`, `/reinitialiser`) en laissant ouvertes les images de partage (`/api/og/`) ; toujours tout fermé hors production. Seed : un favori hors ligne pour `buyer_c`, remis à chaque `db:seed`.
- Tests : unitaires (schéma de l'action, entrées du sitemap, règles de robots) ; E2E sans base (sitemap valide, robots selon l'environnement) et sur la pile de seed (cœur sans session, ajout, rechargement, page Favoris, retrait annulable, échec réseau sans écran d'erreur, favoris hors ligne retirés avec le message gardé, chaque annonce du sitemap s'ouvre, accessibilité).

### 2026-10-17 · L1-10 · PR #17 · Navigation
- Ajouté : `TopNav` à partir de 768 px (Acheter, Vendre, Valoriser mon bien ; « Vendre mon bien » ; connecté : cloche, favoris et menu du compte ; sans session : « Mon compte » vers la connexion avec retour à la page), `BottomNav` sous 768 px par espace (vendeur, acquéreur, back office), `AdminShell` (barre latérale, en-tête mobile, onglets), `NotificationBell` et son panneau vide, `AccountMenu` (Mon espace, Mon compte, Se déconnecter), `ComingSoon` ; tous dans `/design`. Configuration de Leenkey dans `leenkey/navigation/config.ts`.
- Ajouté : pages d'attente `/messages`, `/compte` (avec « Se déconnecter »), `/acquereur/favoris`, `/vendeur/dossier` et, dans le back office, `/admin/annonces`, `/admin/utilisateurs`, `/admin/dossiers`, `/admin/offres`, `/admin/signalements`, `/admin/assistant`.
- Modifié : espaces connectés et back office dans leurs coques de navigation ; l'espace (onglets, phrase de la cloche) suit l'adresse à chaque navigation et une page sans espace propre (messages, compte, annonce) garde celui d'où vient le visiteur (`SpaceProvider` dans la mise en page racine) ; `/acheter` avec la `TopNav` et les onglets acquéreur ; page annonce avec la `TopNav` (desktop) ; cloche en haut de chaque page des espaces en mobile (aucune pour le back office) ; titre de l'accueil du back office « Tableau de bord », comme sa barre latérale. Pied de page V2 (liens légaux, « Gérer mes cookies ») sous la recherche, l'annonce, les espaces connectés et le back office, en bas de l'écran sur une page courte. Corrigé : deux repères `contentinfo` sur `/inscription` (la note de confidentialité n'est plus un `<footer>`). Supprimé : l'en-tête provisoire `SpaceHeader`.
- Tests : 52 tests unitaires (espaces, suivi de l'espace, onglets, liens, onglet courant, chaque lien mène à une page) ; `tests/e2e/navigation.spec.ts` sans base (390 et 1280 px, connexion depuis un onglet, accessibilité) et à 768 px (barre haute sans chevauchement, avec et sans session), sur la pile de seed (vendeur, acquéreur, admin, changement d'espace sans rechargement, page commune après la recherche, pied de page au-dessus des barres fixes, panneau, menu du compte au clavier, déconnexion, pages d'attente et 404 du back office pour un vendeur).

### 2026-10-17 · L1-36, L1-37 · PR #16 · Pages légales et bandeau cookies
- Ajouté : bandeau de consentement aux cookies (Accepter, Refuser de même forme, Personnaliser), choix gardé 6 mois et modifiable par « Gérer mes cookies » ; GA4 et GTM chargés seulement après accord, en production (Consent Mode, publicité toujours refusée, cookies GA de 13 mois au plus) ; retrait qui efface les cookies Google.
- Ajouté : pages `/cgv`, `/cookies` (liste des cookies du site), `/signalement`, `/intelligence-artificielle` (en cours de rédaction, adresse légale) ; pied de page V2 avec tous les liens légaux et l'identité de Leenkey ; mêmes liens dans le pied des pages marketing ; `ConsentBanner` et `SiteFooter` sur `/design`.
- Modifié : mentions légales (paragraphe « Cookies » corrigé, renvoi à `/cookies`) ; `/confidentialite` sur le gabarit des pages légales ; le `noscript` de GTM est retiré ; polices des pages V1 hébergées sur le site (plus aucune requête vers Google avant l'accord) ; pied de page sous les écrans de connexion.
- Tests : unitaires (cookie de consentement et son expiration, liens légaux) ; E2E avec des doublures des scripts Google (aucun hit réel) : aucune requête ni cookie Google avant accord, refus gardé, acceptation, personnalisation, réouverture depuis les pieds de page, retrait qui efface les cookies, pages légales et pieds de page, accessibilité.

### 2026-10-16 · L1-09 · PR #14 · Inscription et connexion
- Ajouté : `/inscription` (choix « Je vends » / « J'achète », indicateur de robustesse du mot de passe, case CGU et confidentialité), `/connexion`, `/mot-de-passe-oublie`, `/reinitialiser`, `/auth/confirm` et `/confirmation` (liens des emails : le jeton est gardé dans un cookie et utilisé par un bouton, valable depuis n'importe quel navigateur, jamais consommé par un antivirus de messagerie, jamais dans l'adresse d'une page), « Renvoyer l'email » à la connexion d'un compte non confirmé, retour à la page d'origine (`?next=`, chemins du site uniquement), `/conditions` (nouvelle version des textes à accepter), pages d'attente `/vendeur`, `/acquereur` et `/admin` (rôle admin, 404 sinon), `/confidentialite` (en cours de rédaction).
- Ajouté : middleware qui renouvelle la session Supabase et protège les espaces connectés ; modèles d'email Supabase (`supabase/templates/`) ; composants `RoleCards` et `Checkbox`, ton « succès » d'`InlineAlert`, sur `/design` ; `scripts/local-stack.sh` (pile locale Supabase Auth, API et emails capturés).
- Migrations : `20261016110000_legal_acceptances.sql` (acceptations datées et versionnées, contexte `update`, `legal_accept`, trigger d'inscription) ; `20261016120000_legal_accept_update.sql` (après revue : contexte `update` sur `/conditions`, pas de doublon, pas de version datée dans le futur).
- Sécurité (revue) : aucune redirection hors du site après connexion (chemins normalisés vérifiés), déconnexion de cet appareil seulement, autres sessions fermées après un changement de mot de passe, réponses identiques qu'un compte existe ou non, rôle admin vérifié sur chaque page du back office, routes de Leenkey sorties de `core/`.
- Tests : 33 tests de permissions (les cinq comptes et un visiteur anonyme) ; tests unitaires (redirections, validation, robustesse) ; E2E sans base (protection, erreurs, accessibilité) et parcours complet avec emails réels sur la pile locale (inscription, confirmation depuis un autre navigateur, lien déjà utilisé, mot de passe oublié, conditions des comptes de seed, back office refusé à un vendeur).

### 2026-10-16 · L1-15, L1-17 · PR #15 · Recherche et page annonce
- Ajouté : recherche `/acheter` (fonction `search_listings`, filtres combinés et partageables dans l'URL, suggestions des communes de la zone de lancement, panneau de filtres « Voir N biens », tri, « Voir plus ») ; page annonce `/annonce/[slug]` (galerie, chiffres clés, « Ce que vous savez avant de visiter », actions vers l'inscription acquéreur, métadonnées, JSON-LD, image de partage `/api/og/[slug]`, une vue comptée par visiteur et par jour) ; composants `FilterSelect`, `ChipButton`, `InlineAlert`, `Skeleton`, `PriceBlock`, `ContactCard`, `KeyFactsTable`, `Gallery` dans `/design`.
- Modifié : `public_listings` (5 colonnes publiques de plus, lignes lues dans `public_listings_details()`, vue remplacée sans suppression) ; `listing_view_increment` ne compte ni le propriétaire ni l'admin.
- Migration : `20261016100000_search_listings.sql`.
- Tests : `rls_search_listings.sql` (73 assertions), 53 tests unitaires, `tests/e2e/search.spec.ts` (mode `E2E_SEED=1` sur base de seed, mode sans base en CI).

### 2026-10-16 · L1-06 · PR #13 · Seed complet
- Ajouté : `npm run db:seed` (local) et `npm run db:seed:staging`, refusés en production ; une transaction, idempotent. Formules et droits, six étapes de vente par formule (section 9), 73 fiches de la FAQ de Cédric, comptes `seller_a`, `seller_b`, `buyer_c`, `buyer_d`, `admin` (`@test.leenkey.fr`), 16 biens fictifs dans la zone de lancement (12 publiés, 3 en attente, 1 refusé), formules Accompagné et Sérénité sur deux biens avec leur conversation conseiller, conversations acquéreurs, favoris, vues.
- Migration : `20261015140000_seed_support.sql` (colonne `sale_step_tasks.owner`, clé d'import de la base de connaissances).
- Tests : les tests de permissions passent sur une base vide et sur une base seedée ; la CI vérifie l'idempotence et les volumes du seed.
- Corrigé : FAQ de Cédric, fiche « Combien coûtent les formules ? » : deux séparateurs de ligne invisibles (U+2028) remplacés par de vrais retours à la ligne.
- Préprod : migration et seed joués sur `leenkey-staging` ; FAQ, biens et messages vérifiés identiques au dépôt par empreinte.

### 2026-10-16 · L1-07, L1-08 · PR #12 · Design system Façade
- Ajouté : design system Façade (tokens préfixés `lk`, Archivo avec axe de largeur, formats de prix, surfaces et dates, 17 composants partagés dont `Button`, `Input`, `UnitInput`, `ChipToggle`, `SegmentedPicker`, `StatusBadge`, `DpeBadge`, `KeyFigures`, `BrandPanel`, `PropertyCard`), page `/design` hors production, dessin `public/brand/facade.svg` et `EmptyState`.
- Vérifié : les 9 pages V1 sont identiques à l'octet près en 390 et 1280 px avant et après ; axe sans violation sérieuse ni critique sur `/design`.

### 2026-10-15 · Q29 · PR #11 · Bien atypique à restaurer jamais à 0 €
- Corrigé : moteur de valorisation, biens atypiques : le budget de travaux déclaré est déduit dans la limite de 70 % de la valeur avant travaux. Seul cas modifié parmi les 24 cas de non-régression : château à restaurer (650 m², 600 000 € de travaux) **0 € → 168 000 €** (fourchette 0 – 0 → 119 000 – 217 000 €, 258 €/m²). Les 23 autres cas sont identiques. V2 uniquement : la V1 en ligne n'est pas modifiée.
- Tests : snapshot du château mis à jour, test ajouté (aucun budget de travaux ne ramène un bien atypique à 0 €).

### 2026-10-15 · Documentation · PR #10 · Décisions du 15 octobre
- Ajouté : `docs/juridique/` (dossier juridique du 9 octobre converti, non publiable en l'état ; index avec ce qui est intégré au produit et questions pour l'avocat ; liste des prestataires techniques).
- Modifié : CLAUDE.md, SPEC, DEMARRAGE et SECURITE : rien n'est jamais poussé ni fusionné dans `main` ; mise en ligne de la V2 avant le 30 novembre par changement de la branche de production dans Vercel (P-05b).
- Modifié : SPEC : date de fin des formules (`ends_at`, retour en Autonomie), table `legal_acceptances`, vente conforme des formules (section 11, nouvelle tâche L1-40), signalement en version minimale, aucun justificatif envoyé à l'IA, Opus 5.5 pour les analyses et Sonnet 5.5 pour la conversation, prestataires techniques.
- Modifié : DECISIONS (décisions du 15 octobre, Q17 et Q29 closes, questions Q30 à Q37 pour Cédric), PLANNING recalé (lot 1 au 13 novembre, quatre éléments décalés en S6, mise en ligne la semaine du 23 novembre), BACKLOG-V3 (effacement automatique des données).

### 2026-10-15 · L1-05 · PR #9 · Formules, étapes de vente, messagerie, dossiers
- Ajouté : tables `plans`, `plan_entitlements`, `subscriptions` (durée de 12 mois calculée à l'activation, `ends_at`), `stripe_events`, `upgrade_prompts`, `sale_steps`, `sale_step_tasks`, `sale_progress` (créée avec le bien), `sale_task_status`, `conversations`, `messages`, `reports`, `cases`, `case_notes`, `notifications`, `knowledge_base` (vecteurs 384), `ai_conversations`, `ai_messages`, toutes avec RLS ; formule en cours d'un bien (`property_current_plan` : retour en Autonomie à l'échéance) ; ouverture d'une conversation par l'acquéreur sur une annonce publiée (`conversation_start`), lecture (`conversation_mark_read`) ; l'admin écrit seulement dans les conversations conseiller ; résumé acquéreur pour le vendeur sans montants (`buyer_summary_for_seller`) ; rôles et suspension de compte par l'admin, journalisés (`admin_set_roles`, `admin_suspend_user`, `admin_unsuspend_user`) ; formule de la vente affichée dans `public_listings`.
- Modifié : fonctions d'aide (`is_admin`, `owns_property`…) réservées aux utilisateurs connectés.
- Tests : 82 tests de permissions (184 au total).
- Migration : 20261015130000_plans_sales_messaging.sql

### 2026-10-15 · L1-04 · PR #8 · Biens et annonces
- Ajouté : tables `estimations`, `properties`, `listings`, `photos`, `listing_views`, `favorites`, `audit_log` (avancée de L1-05) avec RLS et droits par colonne ; référence `LK-0001` et adresse de page (slug) générées en base ; position publique du bien arrondie à environ 200 m, calculée en base et jamais fournie par le client ; vue `public_listings` (annonces publiées, champs publics uniquement, coordonnées approximatives) ; fonctions de transition de statut côté vendeur (envoi en validation, retrait, pause, remise en ligne, vendu, suppression d'un brouillon) et côté admin (publication, refus motivé, suspension motivée, levée), journalisées dans `audit_log` ; enregistrement et rattachement des analyses de valeur (`estimation_record`, `estimation_claim`) ; compteur de vues agrégé par jour.
- Tests : 70 tests de permissions (5 comptes de seed et visiteur anonyme).
- Migration : 20261015120000_properties_listings.sql

### 2026-10-08 · L1-03 · PR #6 · Comptes et profils
- Ajouté : tous les enums de la SPEC, tables `profiles` et `buyer_profiles` avec RLS (lecture et modification de soi, lecture globale admin), droits par colonne (rôles, quota, suspension et suppression non modifiables par l'utilisateur), trigger d'inscription (rôle « vendeur » ou « acquéreur » repris du formulaire, jamais « admin »), fonction `profile_add_role` (ajout « Je vends » / « J'achète » depuis le compte), calcul automatique du statut `declared` du financement, fonction `is_admin()`.
- Ajouté : scripts `db:migrate:local|staging|prod` et `db:rls-test` (pgTAP sur l'image Postgres de Supabase), job CI `rls` qui rejoue migrations et tests de permissions à chaque PR.
- Migration : 20261008120000_profiles.sql

### 2026-10-08 · L1-02 · PR #5 · Environnements et préprod
- Ajouté : `lib/env.ts` (`NEXT_PUBLIC_ENV`), protection HTTP Basic de la préprod dans `middleware.ts` (comparaison en temps constant, webhooks et crons exemptés), `X-Robots-Tag: noindex, nofollow` et `robots.ts` fermé hors production, bandeau « Environnement de test », clients Supabase server, client et admin (`server-only`), règle ESLint qui limite le client service role aux webhooks, crons et actions admin.
- Modifié : GA4 et GTM chargés uniquement en production ; fonctions Vercel à Paris (`cdg1`) ; CI construite et testée en mode production.

### 2026-10-08 · L1-01 · PR #4 · Projet Next.js 15 et reprise de la V1
- Ajouté : tests de non-régression du moteur d'estimation (24 cas, tous types de bien, résultats V1 figés avant le portage) ; Vitest, Playwright (21 parcours : pages, formulaire de contact, estimateur, page_view GA4), CI GitHub Actions (lint, typecheck, test, build, E2E).
- Modifié : passage de Vite + TanStack Router à Next.js 15 (App Router). Estimateur et moteur dans `leenkey/estimator/` sans changement de logique ; pages V1 dans `app/(public)/` ; 4 endpoints en route handlers aux mêmes chemins ; GA4, GTM (noscript compris), Vercel Analytics, en-tête no-cache sur `/pages/*`, redirections leenkey.com et www.
- Corrigé : modèle IA de l'analyse écrite (`claude-sonnet-5-5`, report du correctif Q22 de `main`).
- Vérifié : rendu identique au pixel près à la V1 sur les 9 pages, en 390 et 1280 px.
- Signalé : bug V1 du moteur (bien atypique à 0 € quand le budget travaux dépasse la valeur, Q29), figé dans les tests et non corrigé.

### 2026-10-05 · Session 0 · docs/session-0
- Ajouté : pack de démarrage V2 (CLAUDE.md fusionné avec le contexte V1, SPEC, DECISIONS, PLANNING, RECETTE, SECURITE, maquettes, FAQ de Cédric, commandes Claude Code).
- Modifié : intégration du pack corrigé du 2026-10-07 (décisions Hoguet, libellé « validé », paiement des 20 % à la préprod validée) puis du pack « Façade » (nouvelle direction artistique et maquettes) et corrections de cadrage de la session 0 (branche `v2` comme staging, hiérarchie des documents, statut `suspended`, `financing_documents`, bucket `offers`, quotas IA, outils, règles éditoriales, planning rééquilibré).

## v2.0.0-lot2 · à venir
## v2.0.0-lot3 · à venir
## v2.0.0 · mise en production · à venir
