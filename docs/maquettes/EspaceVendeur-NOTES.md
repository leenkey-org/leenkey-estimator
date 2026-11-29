# Espace vendeur à deux niveaux : notes de maquette

Demande de Cédric du 2026-11-26, principe validé le 2026-11-27 (« maquette d'abord, puis on fige »). Maquettes statiques : `EspaceVendeur.dc.html` et `MaVente.dc.html`, captures dans `png/` (390 et 1 280 px). Charte D claire (pas la capture sombre de Cédric), jetons réels de `app/globals.css`, données du seed. **Proposé par Claude Code, à valider** : rien n'est encore codé.

## Ce que chaque partie reprend

| Partie | Écran existant repris (route actuelle) | Ce qui change |
|---|---|---|
| Mon espace vendeur | `/vendeur` : `StatTile`, `PropertyCards`, `StepProgress`, libellé « Prochaine action », `NotificationItem` de `/notifications` | Devient la liste de toutes les ventes : 3 tuiles, onglets En cours / Brouillons / Terminées, une carte par bien (statut, formule, étape, prochaine action, compteurs, « Gérer ma vente »), dernières notifications. Le cockpit d'un bien en sort. |
| Ma vente · Tableau de bord | cockpit de `/vendeur?bien=` (`SellerHeader`, `NextActionCard`, `OfferReceivedCard`, `TaskList`, `AdvisorCard`, chiffres, `RecentConversations`) | Le même, sans la liste des biens en bas ; en-tête de nuit plus compact. |
| Étapes, Visites, Offres, Documents | onglets de `/vendeur/biens/[id]/…` | Inchangés, dans le cadre de « Ma vente » (la maquette le montre avec Visites). |
| Informations du bien, Annonce et photos | `/vendeur/biens/[id]` (Infos), `/photos`, `/annonce` | Inchangés ; Infos passe sous `/infos`. |
| Contacts | `RecentConversations` et la messagerie `/messages` | Nouvelle rubrique : les conversations de ce bien seulement ; une conversation s'ouvre dans `/messages/[id]` comme aujourd'hui. |
| Conseiller Leenkey | `AdvisorCard` et les interventions (`advisor_intervention_summary`) | Rubrique qui les regroupe. |
| Formule | `/vendeur/formule?bien=` | La rubrique y mène (même écran). |

Compteurs montrés, tous lisibles aujourd'hui : conversations non lues (`unread` par conversation), offres à traiter (`awaitingAnswer`), visites à venir, vues sur 7 jours (`listing_views`), contacts et qualifiés (`saleFigures`). « Actions à faire » = nombre de biens dont la prochaine action attend le vendeur (`getNextAction` par bien) : calcul à écrire, pas une donnée nouvelle.

## Routes proposées

- `/vendeur` = Mon espace vendeur. `/vendeur?bien=<id>` redirige vers `/vendeur/biens/<id>` ; `/vendeur/dossier` redirige vers `/vendeur`.
- `/vendeur/biens/[id]` = Ma vente, Tableau de bord ; puis `/etapes`, `/infos`, `/annonce` (et `/photos`), `/contacts`, `/visites`, `/offres`, `/documents`, `/conseiller`.
- La formule reste `/vendeur/formule?bien=<id>` ; les messages de tous les biens restent `/messages`, ceux d'un bien sont dans sa rubrique Contacts.
- Colonne de gauche ajoutée le 2026-11-26 : sur `/vendeur`, elle reste (compte, Mon espace vendeur, Messages, Acheter, Mon compte ; « Ma vente » et « Dossier » fusionnent). Dans « Ma vente », elle devient la colonne du bien : retour, « Changer de bien », les dix rubriques ; elle remplace la liste latérale des onglets de la fiche (à partir de 1 280 px, `DECISIONS.md` 2026-11-24). Sous 1 024 px, les rubriques défilent en onglets sous l'en-tête.
- BottomNav vendeur : Mes ventes, Acheter, Messages, Compte (au lieu de Ma vente, Dossier, Acheter, Messages, Compte).

## Pas redessiné

Le contenu des rubriques Étapes, Informations, Annonce, Photos, Offres, Documents, Conseiller et Formule (écrans actuels tels quels) ; la messagerie ; la création d'un bien ; le bilan d'une vente terminée ; le menu « Changer de bien » existe déjà dans `SellerHeader` (dessiné ouvert hors écran).

## Questions pour Cédric (avec notre recommandation)

1. Un vendeur qui n'a qu'un bien arrive-t-il directement sur « Ma vente » ? **Recommandé : oui**, avec un lien « Vendre un autre bien » à la place de « Changer de bien » (variante dessinée dans les deux fichiers).
2. « Annonce et photos » : une rubrique (photos sous l'annonce) ou deux ? **Recommandé : une rubrique**, les deux écrans actuels en sous-onglets.
3. « Actions à faire » : une par bien (la prochaine action) ou toutes les tâches de l'étape ? **Recommandé : une par bien**, le chiffre suit les cartes.
4. Sur les cartes de « Mon espace vendeur », pas de vues (elles restent dans le tableau de bord du bien) : cela vous convient-il ? **Recommandé : oui**, la carte garde ce qui demande une action.
5. Une vente terminée : « Voir le bilan de ma vente » ouvre « Ma vente » en lecture (bilan, documents, offres), sans actions. **Recommandé : oui.**

## Taille de la mise en œuvre

1. Routes et redirections (`/infos`, `?bien=`, `/vendeur/dossier`) : **S**.
2. Cadre de « Ma vente » (colonne du bien, onglets sous 1 024 px, en-tête compact) : **M**.
3. Tableau de bord déplacé de `/vendeur` vers `/vendeur/biens/[id]` : **M**.
4. Mon espace vendeur (tuiles, onglets, cartes et compteurs par bien en une requête) : **M**.
5. Rubriques Contacts et Conseiller, lien Formule : **S**.
6. Navigation (BottomNav, colonne), tests E2E, accessibilité et captures : **S**.
