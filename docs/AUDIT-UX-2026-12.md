# Audit UX et corrections (avenant n° 2)

Date : 9 décembre 2026. Évolution payante de l'avenant n° 2 : « Revue des parcours et des écrans, corrections de lisibilité, de hiérarchie et d'ergonomie. » Périmètre convenu avec Cédric : des corrections dans les écrans et les parcours existants (textes, hiérarchie, espacements, lisibilité, cohérence, états, mobile), pas la refonte d'écrans ou de parcours entiers. Repères : les retours de Cédric du 30 novembre 2026 (lisibilité, simplicité, hiérarchisation, « afficher immédiatement l'information essentielle et rendre les détails accessibles dans un second temps », vocabulaire à harmoniser), `docs/DESIGN.md` (sections 13.2, 15 et 16) et les règles éditoriales de `CLAUDE.md` (section 16).

## Méthode

- Pile locale avec les données de test (build de production de `v2` au commit `64bf54c`), comptes `seller_a`, `buyer_c` et `admin`, et un visiteur non connecté.
- Chaque parcours principal parcouru à 390 px et à 1 280 px : site public (accueil, recherche, annonce, `/tarifs`, `/estimer`, FAQ, contact, `/vendre`, pages légales), inscription et connexion, espace acquéreur (accueil, favoris, alertes, documents partagés, projet d'achat), espace vendeur (« Mon espace vendeur », « Ma vente » et ses dix rubriques, création d'un bien ouverte sans envoi, modification, formule), messagerie, assistant, compte et notifications, back office (tableau de bord, annonces et fiche d'une annonce, utilisateurs, dossiers, offres, signalements, remboursements, messages, interventions, assistant, diagnostics). Soit 76 écrans à deux largeurs.
- Sur chaque écran : capture pleine page, contrôle axe (violations sérieuses et critiques), défilement horizontal, titre de l'onglet, lecture des textes.
- Les corrections ont été vérifiées sur un build de la branche, avec les mêmes données : captures avant et après, axe et défilement horizontal de nouveau sur les écrans touchés.

**Résultat d'ensemble.** Aucune violation axe sérieuse ou critique et aucun défilement horizontal de la page, à 390 comme à 1 280 px, sur les 152 captures. Les constats portent sur le vocabulaire, la hiérarchie de quelques blocs, un tableau du back office trop large et des détails de lisibilité.

## Constats

Gravité : **majeure** (une information ou une action essentielle n'est pas visible), **moyenne** (gêne réelle, incohérence visible d'un écran à l'autre), **mineure** (finition).

| # | Écran | Constat | Gravité | Statut |
|---|---|---|---|---|
| 1 | Back office, Annonces (`/admin/annonces`), 1 024 à 1 400 px | Le tableau (sept colonnes) dépasse son cadre : à 1 280 px, la colonne « Pré-analyse » et le bouton « Valider et publier » sont hors de l'écran, il faut faire défiler le tableau pour valider une annonce. | Majeure | **Corrigé** : cellules plus serrées jusqu'à 1 536 px, colonne du bien de 256 px au plus (le titre passe à la ligne). Le tableau tient dans les 974 px du cadre à 1 280 px. Entre 1 024 et 1 279 px il défile encore (proposition P-01). |
| 2 | Mon projet d'achat (`/acquereur/profil`), 390 px | « Investissement », le troisième choix de « Votre projet », déborde de son bouton et touche le bord de l'écran. | Moyenne | **Corrigé** dans le composant (`SegmentedPicker`) : une option n'est jamais plus étroite que son mot le plus long, un libellé long passe sur deux lignes. Vaut pour tous les sélecteurs de ce type. |
| 3 | Mon projet d'achat et accueil acquéreur | Le même dossier porte deux noms : « Votre dossier acquéreur » sur l'accueil, « Votre dossier de financement » sur la page du projet. | Moyenne | **Corrigé** : « Votre dossier acquéreur » partout, et « le statut de votre dossier » dans l'encart. |
| 4 | Création d'un bien, fin de création, assistant du vendeur | Le lien « Retour à Ma vente » mène à `/vendeur`, qui s'appelle « Mon espace vendeur » depuis le 8 décembre. | Moyenne | **Corrigé** : « Retour à mon espace vendeur ». |
| 5 | Mon compte, « Mes espaces » | « Je vends » ouvre « Ma vente », qui est en fait « Mon espace vendeur ». | Moyenne | **Corrigé** : « Mon espace vendeur ». |
| 6 | Menu du compte, Mon compte, espace acquéreur | L'espace client porte quatre noms : « Cockpit » (menu, titre de l'onglet), « Cockpit acquéreur » (Mon compte), « Mon espace » (retours des pages), « Vue d'ensemble » (colonne de l'espace). | Moyenne | **Corrigé** (P-02 (a), retours de Cédric du 2026-12-09) : « Mon espace vendeur » et « Mon espace acquéreur » partout, « Mon espace » seulement dans la barre d'onglets. |
| 7 | Pièces à déposer : dossier de vente, justificatif de financement, pièce d'identité | Champ de fichier brut du navigateur (« Choisir un fichier · Aucun fichier choisi » collés dans le cadre), sans le style des autres champs. | Moyenne | **Corrigé** dans le composant `Input` : le bouton du navigateur devient une pilule de la charte, le nom du fichier à côté. Le texte reste celui du navigateur (sa langue). |
| 8 | Accueil, 390 px | Le bouton rond de l'assistant recouvre la fin du bouton principal « Valoriser mon bien gratuitement » au premier écran (même chose sur `/tarifs`, `/vendre`, `/faq`). | Moyenne | **Proposé** (P-03) : le bouton de l'assistant est commun à tout le site, sa place se décide pour toutes les pages. |
| 9 | Étapes de la vente (données de référence) | Tâche « Stratégie de prix définie avec le conseiller » : le conseiller ne définit pas la stratégie de prix (cadre « loi Hoguet », `DECISIONS.md` 2026-11-20). | Moyenne | **Proposé** (P-04) : le libellé est une donnée de référence (`supabase/seed/02_sale_steps.sql`), à changer en base, hors de cet audit (aucune migration). |
| 10 | Ma vente, tableau de bord, « Prochaine action » | « Message reçu 18 nov.. » : deux points à la suite, et pas de « le » devant une date. | Mineure | **Corrigé** : « Message reçu le 18 nov. », « Message reçu hier. ». Test unitaire ajouté. |
| 11 | Ma vente, Étapes | Le compte d'une étape s'écrit « 5 sur 6 », celui du tableau de bord « 1 tâche sur 4 faite ». | Mineure | **Corrigé** : « 5 tâches sur 6 faites » sur les deux écrans. |
| 12 | Espace acquéreur, page du projet d'achat | Lien de retour « Espace acquéreur » ici, « Mon espace » sur les alertes et les documents partagés. | Mineure | **Corrigé** : « Mon espace acquéreur » (retours de Cédric du 2026-12-09). |
| 13 | Titres d'onglet du navigateur (13 pages) | Sans « · Leenkey » ou sans leur espace : « Mes alertes », « Documents partagés », « Notifications · Mon compte », « Diagnostics » (back office), « Documents », « Offres », « Visites » (rubriques de Ma vente), « Toutes les étapes · Leenkey », « Faire une offre », « Mon offre d'achat », « Offre reçue », « Accepter l'offre », « Réserver une visite », « Ma visite ». | Mineure | **Corrigé** : « … · Leenkey », « … · Ma vente · Leenkey » pour les rubriques d'un bien, « … · Back office · Leenkey » pour le back office, comme les autres pages. |
| 14 | Ma vente, Documents | La réserve « Cette liste est une aide… » vient avant la liste des pièces, après deux autres paragraphes : quatre paragraphes avant l'information utile. | Mineure | **Corrigé** : la réserve passe en fin de page. Le reste de l'introduction : proposition P-05. |
| 15 | Création d'un bien, adresse ; Informations du bien | « : l'annonce montre la commune… » : les deux-points commencent une ligne à 390 px (espace ordinaire devant). | Mineure | **Corrigé** sur ces deux textes (espace insécable). Le même risque existe pour environ mille textes : proposition P-06. |
| 16 | `/tarifs` | Surtitre « Freemium » et « Mon économie vs agence », « −… vs agence » : anglicismes. | Mineure | **Corrigé** (P-07, accord de Cédric du 2026-12-09) : surtitre supprimé, « face à une agence ». |
| 17 | Accueil, « Trois étapes » | Première étape « Estimez » : le vocabulaire du site est « valorisation, analyse de valeur ». | Mineure | **Corrigé** (P-07, accord de Cédric du 2026-12-09) : « Valorisez ». |
| 18 | Conversation côté vendeur, 390 px | La mention sur le contrôle des justificatifs (trois lignes) reste en haut de chaque conversation et réduit le fil ; le sous-titre « Avec Chloé · Informations dé… » est coupé. | Mineure | **Proposé** (P-08). |
| 19 | Annonce, barre d'action mobile | « Demander une visite » et « Faire une offre » ne sont que deux icônes à côté de « Contacter ». | Mineure | **Proposé** (P-09). |
| 20 | Accueil acquéreur | Deux boutons principaux sur le même écran (« Voir les biens », « Compléter mon dossier ») : DESIGN 13.2 en demande un seul. | Mineure | **Proposé** (P-10). |
| 21 | Ma vente, Visites | L'alerte avant la première visite énumère huit diagnostics dans une phrase. | Mineure | **Proposé** (P-05). |
| 22 | Annonce | « Enregistrer » ajoute aux « Favoris » : deux mots pour la même chose. | Mineure | **Proposé** (P-02) : « Enregistrer » est une décision de Younes (L1-60). |
| 23 | Mon compte, 390 px | « Un fichier JSON de ce que contient votre compte » est coupé, et « JSON » n'est pas parlant. | Mineure | **Proposé** (P-02). |
| 24 | Ma vente, Tableau de bord et Offres | La rubrique « Tableau de bord » répète son nom en titre ; la rubrique « Offres » s'intitule « Offres reçues ». | Mineure | **Hors périmètre** : l'espace vendeur vient d'être livré et attend les retours de Cédric en préprod (`DECISIONS.md` 2026-12-08). |
| 25 | Tout le site | Accessibilité automatique (axe) et défilement horizontal à 390 px. | — | **Conforme** : aucune violation sérieuse ou critique, aucun défilement horizontal, avant comme après les corrections. |

**Bilan** : 24 constats (1 majeur, 8 moyens, 15 mineurs) ; 13 corrigés, 10 proposés, 1 hors périmètre ; plus le contrôle d'ensemble (25), conforme.

## Retours de Cédric du 9 décembre 2026

Cinq retours sur les espaces, traités dans le même avenant (`DECISIONS.md` 2026-12-09, « Retours de Cédric sur les espaces »).

| # | Retour | Gravité | Statut |
|---|---|---|---|
| C-1 | « Cockpit » à renommer « Mon espace » ; « Mon espace vendeur » ou « Mon espace acquéreur » quand on sait de quel espace il s'agit ; un seul nom par chose. | Moyenne | **Corrigé** : menu du compte, menu mobile, colonne, titre et onglet de l'accueil acquéreur, Mon compte, retours, email d'annonce suspendue ; « Mon espace » dans la barre d'onglets (remplace « Mes ventes »). |
| C-2 | Messages : la colonne de l'espace disparaît, revenir à « Mon espace » est difficile. | Majeure | **Corrigé** : colonne de l'espace sur `/messages` et une conversation à partir de 1 280 px ; « Mon espace » premier onglet sous 768 px. |
| C-3 | Espace acquéreur : « Mes visites » manque ; « Mon espace acquéreur » comme titre. | Moyenne | **Corrigé** : page `/acquereur/visites`, entrée « Mes visites » (colonne) et « Visites » (onglets) ; titre « Mon espace acquéreur ». |
| C-4 | Passer d'un espace à l'autre seulement par « Mon compte ». | Moyenne | **Corrigé** : sélecteur dans la colonne, le menu du compte et, sous 768 px, un bandeau pour un compte qui vend et achète ; « Je vends aussi » / « J'achète aussi » vers « Mes espaces » de Mon compte pour un compte d'un rôle. |
| C-5 | Partage des documents : le vendeur ne sait pas ce qui est partagé et ne peut pas choisir document par document. | Majeure | **Corrigé** : choix document par document (par catégorie, « Déjà partagé », « Tout le dossier », « Les diagnostics »), aussi pour accorder une demande d'accès ; liste dépliable de ce que lit chaque acquéreur, « Retirer le partage » par document. Sans migration. |

## Propositions qui demandent une décision de Cédric

- **P-01 · Back office de 1 024 à 1 279 px.** Le tableau des annonces défile encore sur un écran de portable étroit. Proposition : regrouper « Vendeur » et « Reçue » sous le titre du bien en dessous de 1 280 px. Petit changement de structure du tableau.
- **P-02 · Vocabulaire de l'espace client.** ((a) retenu par Cédric le 2026-12-09 et appliqué, voir plus haut ; (b) et (c) en attente.) Un seul nom par chose : (a) l'espace client, aujourd'hui « Cockpit », « Mon espace », « Vue d'ensemble » : proposition « Mon espace acquéreur » et « Mon espace vendeur » partout (menu, Mon compte, retours, colonne), le mot « Cockpit » n'apparaissant plus ; (b) le cœur d'une annonce : « Enregistrer » à côté du titre, « Favoris » partout ailleurs : proposition « Ajouter aux favoris » ; (c) « Télécharger mes données » : « Une copie de vos données (fichier JSON) ».
- **P-03 · Bouton de l'assistant sur téléphone.** Il recouvre le bouton principal du premier écran de l'accueil et des pages vitrines. Proposition : le faire apparaître après un premier défilement, ou le remonter au-dessus de la zone des boutons.
- **P-04 · Tâche « Stratégie de prix définie avec le conseiller ».** Proposition, dans l'esprit du 2026-11-20 : « Prix de mise en vente préparé avec les explications du conseiller ». Changement de la donnée de référence en préprod puis en prod.
- **P-05 · Textes administratifs de « Ma vente ».** Rubrique Documents : réduire l'introduction à une phrase et mettre les explications (dossier notaire, état daté) dans un « En savoir plus » repliable. Rubrique Visites : les diagnostics manquants en liste à puces sous une phrase courte (« Déposez vos diagnostics avant la première visite »). À faire avec les retours de Cédric sur l'espace vendeur.
- **P-06 · Typographie française.** Espace insécable devant « : ? ! ; » dans tous les textes de l'interface (environ mille), pour qu'aucun signe ne commence une ligne. Changement mécanique mais étendu, à faire en une passe dédiée avec ses tests.
- **P-07 · Textes de Cédric.** (Retenu par Cédric le 2026-12-09 et appliqué : surtitre « Freemium » supprimé, « face à une agence » aux deux endroits, « Valorisez ».) Reformulations proposées (règle Q18) : `/tarifs`, surtitre « Freemium » → « Formules » ; « Mon économie vs agence » → « Mon économie face à une agence » ; « −… vs agence » → « −… par rapport à une agence » ; accueil, étape « Estimez » → « Valorisez ».
- **P-08 · Conversation côté vendeur.** Garder la mention sur les justificatifs (exigée) mais la montrer une fois, repliée sous le statut de financement, au lieu d'un bandeau permanent de trois lignes ; sous-titre de l'en-tête sur deux lignes à 390 px.
- **P-09 · Barre d'action de l'annonce sur téléphone.** Libellés courts sous les deux icônes (« Visite », « Offre ») pour qu'on comprenne sans les toucher.
- **P-10 · Accueil acquéreur.** Un seul bouton principal : « Compléter mon dossier » en principal tant que le dossier est incomplet, « Voir les biens » en secondaire.

## Fichiers modifiés

- Composants : `components/shared/segmented-picker.tsx`, `components/shared/input.tsx`.
- Écrans : `app/(admin)/admin/annonces/page.tsx`, `app/(app)/vendeur/biens/[id]/documents/page.tsx`.
- Textes : `lib/i18n/sections/` (`account`, `adminDiagnostics`, `alerts`, `assistant`, `buyerSpace`, `notifications`, `offer`, `properties`, `saleDashboard`, `saleFile`, `visits`).
- Tests : `tests/unit/properties/dashboard.test.ts` (date courte de la prochaine action) ; specs E2E `tests/e2e/buyer-space.spec.ts` (« Mon espace ») et `tests/e2e/property-creation.spec.ts` (« Retour à mon espace vendeur »).

Aucune migration, aucune dépendance, aucun email modifié.
