# Application mobile Leenkey (iOS et Android)

Tâches APP-01 (cadrage et construction, `docs/DECISIONS.md` 2026-11-29) et APP-02 (publication). **Coque Expo depuis le 2026-12-25** (décision de Younes, `docs/DECISIONS.md` 2026-12-25) : elle remplace la coque Capacitor, que personne n'a jamais installée (aucune version publiée). Achat des formules hors de l'application : `docs/DECISIONS.md` 2026-12-23. Ce document dit ce qu'est l'application, comment elle parle au site, ce qu'il faut régler une fois (Expo, Firebase, Apple, Google) et comment la construire et la publier **sans Mac**.

## 1. Ce qu'est l'application

- **Le site dans une coque native** : une application Expo (SDK 58, React Native 0.88, dossier `mobile-app/`) qui affiche `https://leenkey.fr` dans une vue web plein écran. Le site reste la seule interface : toute évolution du site est dans l'application dès sa mise en ligne, sans nouvelle version sur les stores.
- **Une seule application** pour les vendeurs et les acquéreurs : mêmes comptes, mêmes rôles, mêmes écrans que le site. Identifiant `fr.leenkey.app` sur iOS et Android, nom « Leenkey », version 1.0.0.
- **Construite par EAS**, le service de build d'Expo (« Expo Build ») : les projets iOS et Android sont générés à chaque build à partir de `mobile-app/app.config.ts` (aucun dossier `ios/` ni `android/` dans le dépôt), compilés et signés sur les machines d'Expo. Personne n'a besoin d'un Mac, ni pour construire ni pour envoyer aux stores.
- **Fonctions du téléphone** (ce qu'Apple demande, règle 4.2 de l'App Store) :
  - notifications push (messages, offres, visites, documents, étapes de la vente…) ;
  - appareil photo et photos du téléphone dans les champs de fichier existants (photos du bien, documents, pièce d'identité, justificatif de financement), sur iOS comme sur Android ;
  - session conservée (cookies du site gardés par la coque d'une ouverture à l'autre) ;
  - liens de `leenkey.fr` (emails : message reçu, offre, confirmation d'adresse…) qui ouvrent l'application quand elle est installée, sauf `/souscrire` (voir « Formules » ci-dessous).
- **Navigation** (`mobile-app/src/navigation.ts`, règles de `core/native/links.ts`) : les pages de `leenkey.fr` restent dans l'application ; toute autre adresse (Google Maps, sites externes, `mailto:`, `tel:`, toute page de paiement) est confiée au téléphone, qui l'ouvre dans son navigateur ou l'application concernée. `/souscrire` et tout chemin de `APP_WEB_ONLY_PATHS` s'ouvrent dans le navigateur du téléphone, bien qu'ils soient sur `leenkey.fr`. Un lien qui demande une nouvelle fenêtre (`target="_blank"`) suit la même règle, dans la même vue. Sur Android, le bouton « retour » remonte l'historique des pages avant de quitter l'application.
- **Fichiers à télécharger** (factures, PDF d'une offre, fiche d'une visite, fichier d'agenda `.ics`, export des données) : sur Android, le gestionnaire de téléchargements du téléphone (dossier « Téléchargements », avec la session) ; sur iOS, le fichier est récupéré avec la session puis présenté par la feuille de partage du téléphone (« Enregistrer dans Fichiers », imprimer, ouvrir ailleurs). Si la récupération échoue, l'adresse est confiée au navigateur.
- **Formules : achetées sur le site, actives dans l'application** (décision de Younes, `DECISIONS.md` 2026-12-23 ; App Store Review Guidelines 3.1.1 et 3.1.3, politique de paiement de Google Play). Même comportement sur iOS et Android :
  - dans l'application, **aucun bouton d'achat, aucun prix d'une formule non achetée, aucun lien vers une commande** : « Ma formule » (`/vendeur/formule`) montre la formule en vigueur, ce qu'elle comprend, ses dates, les factures et « Renoncer au contrat » (entièrement utilisable), puis une phrase sans lien : « Les formules ne se souscrivent pas depuis l'application. » ; les propositions de formule, « Voir les formules » et les boutons « Choisir … » de `/tarifs` n'y paraissent pas ; l'assistant dit ce que comprennent les formules, jamais comment en acheter une ; le serveur refuse toute commande venue de l'application ;
  - une formule achetée sur le site est active dans l'application sans rien faire : même compte, mêmes droits ;
  - hors de l'application, un email qui mène à une commande pointe vers `https://leenkey.fr/souscrire` (bien et formule en paramètres), que l'application n'ouvre jamais : le navigateur du téléphone l'ouvre, demande la connexion, puis montre la page des formules du site ;
  - aucune étape de la vente n'est retenue pour autant (SPEC-V2 11 bis) : publier, échanger, visiter, recevoir, accepter ou refuser une offre restent entiers.
- **Mesure d'audience** : Google Analytics ne se charge jamais dans l'application, le bandeau des cookies n'y paraît pas, aucune demande de suivi (ATT) d'Apple, aucun outil de mesure dans la coque. Vercel Analytics (sans cookie) compte les pages comme sur le site.
- **Hors connexion** : un écran « Connexion impossible » avec « Réessayer » (`mobile-app/src/OfflineScreen.tsx`), qui recharge la dernière page.

## 2. Architecture

| Élément | Où | Rôle |
|---|---|---|
| Projet Expo | `mobile-app/` | **Projet npm séparé** (son `package.json`, son `package-lock.json`), hors du TypeScript, d'ESLint, de Vitest et du build Vercel du site. Un écran (`App.tsx`), la vue web (`react-native-webview`), les notifications (`expo-notifications`), les liens (`expo-linking`), les téléchargements sur iOS (`expo-file-system`, `expo-sharing`) |
| Configuration | `mobile-app/app.config.ts` | Identifiant `fr.leenkey.app`, nom, icônes, textes d'autorisation (appareil photo, photos), domaines associés d'iOS, filtre d'intention d'Android, pas de sauvegarde Google, identifiant du projet Expo |
| Profils de build | `mobile-app/eas.json` | `development` (client de développement), `preview` (distribution interne : APK sur Android, ad hoc sur iOS), `production` (stores, numéro de build incrémenté par EAS) ; `submit.production` sans aucun secret |
| Ce que le site partage | `lib/native-app.ts`, `core/native/links.ts`, `core/native/bridge.ts` → `mobile-app/shared/` | Une seule source, dans le site ; `npm run mobile:sync` (racine du dépôt, Node 22.18 ou plus récent) recopie les trois fichiers et écrit `app-config.json` pour `app.config.ts`. Un test du site et le workflow **Mobile** échouent si la copie est en retard. Ne jamais modifier `mobile-app/shared/` à la main |
| Marqueur du user agent | `lib/native-app.ts` | `LeenkeyApp` à la fin du user agent de toutes les pages de l'application (`applicationNameForUserAgent` de la vue web, qui s'ajoute au user agent du téléphone sur iOS et sur Android) ; `LeenkeyPush` en plus quand ce téléphone peut recevoir des push (vrai téléphone, projet Expo renseigné, fichier Firebase présent au build sur Android) |
| Demande venue de l'application | `core/native/request.ts` (`isAppRequest()`) | Le serveur lit le user agent de la demande et passe un booléen aux composants : rien ne se vend dans l'application (`DECISIONS.md` 2026-12-23). Un composant client ne lit pas le user agent quand le serveur peut lui passer la valeur |
| Entrée d'une commande hors de l'application | `/souscrire` (`app/(public)/souscrire`, `leenkey/billing/subscribe.ts`) | Dans un navigateur : connexion, puis `/vendeur/formule` avec le bien et la formule vérifiés. Dans l'application (adresse tapée, ancien lien) : la phrase neutre, aucune commande. `APP_WEB_ONLY_PATHS` la tient hors des liens que la coque ouvre, et la coque la confie au navigateur |
| Pont avec le site | `core/native/bridge.ts` (contrat), `core/native/platform.ts`, `push-setup.ts` | Voir la section 3 |
| Liens ouverts par l'application | `mobile-app/App.tsx`, `core/native/native-links.tsx` (racine du site) | Lien universel ou App Link (email), notification touchée : la coque vérifie l'adresse (`appLinkPath`, `pushLinkPath`), puis démarre la vue web sur cette page (application fermée) ou la donne à la page, qui y va sans recharger le site. Pages du site seulement, jamais `/api/*`, `/souscrire` ni un autre domaine |
| Autorisation et jeton push | `mobile-app/src/push.ts`, `core/native/push-registration.tsx` (espaces connectés) | Après la connexion, la page prévient la coque ; la coque demande l'autorisation (une fois, le téléphone retient la réponse), obtient le **jeton push Expo** et le rend à la page, qui l'envoie au serveur (`registerPushDevice`) |
| Appareils | table `push_devices` (migration `20261129100000_push_devices.sql`, inchangée) | Un jeton par ligne ; le jeton Expo `ExponentPushToken[xxxx]` y est rangé **`expo:xxxx`** (`core/notifications/expo-token.ts`) : la contrainte de la colonne refuse les crochets, et aucune migration n'a été jouée pour cela. Écrits par `push_device_register` / `push_device_unregister` / `push_devices_forget_others` ; lus et supprimés par leur propriétaire seulement ; 10 par compte ; supprimés à la fermeture du compte |
| Déconnexion | `signOut` (`leenkey/auth/actions.ts`), menu du compte | Le serveur retire l'appareil du compte (jeton gardé dans le cookie `httpOnly` `lk_push_token`) avant de fermer la session ; la page prévient la coque, qui efface les notifications encore affichées par le téléphone. Un mot de passe changé ou réinitialisé retire les appareils des autres téléphones |
| Envoi | déclencheur `notifications_push` → `/api/cron/send-push` → `leenkey/notifications/send-push.ts` → `core/notifications/expo-push.ts` | À chaque notification non lue de moins d'une heure d'un compte qui a un appareil : la route réclame la notification (`notifications.pushed_at`, une seule fois), puis envoie **une demande au service de push d'Expo** pour tous les téléphones du compte (100 messages par demande au plus), qui la remet à Firebase (Android) et à APNs (iOS). Expo répond par un « ticket » par téléphone, puis par un « reçu » : la route lit les reçus une fois, deux secondes plus tard. `DeviceNotRegistered` (ticket ou reçu) désactive l'appareil ; tout autre refus est journalisé, l'appareil gardé. Un jeton sans le préfixe `expo:` (aucun aujourd'hui) garde l'envoi direct par Firebase d'avant (`core/notifications/push.ts`) |
| Contenu d'un push | `leenkey/notifications/push.ts` | Le **titre de la cloche** seulement (« Nouveau message de Chloé », « David vous a fait une offre d'achat ») : jamais le texte d'un message, un montant, une adresse ni le titre d'une annonce. Données : le lien de la notification. Pas de push pour les notifications de l'équipe. C'est tout ce qu'Expo, Google et Apple reçoivent |
| Liens universels (iOS) | `ios.associatedDomains` de `app.config.ts`, `/.well-known/apple-app-site-association` | Tout `leenkey.fr` sauf `/api/*`, `/souscrire` et `/souscrire/*` (`exclude: true`, placés avant `*`) ; 404 tant que `APPLE_TEAM_ID` manque. Apple met ce fichier en cache (jusqu'à quelques jours) : une exclusion ajoutée n'est pas immédiate sur un téléphone qui a déjà l'application |
| App Links (Android) | `android.intentFilters` de `app.config.ts`, `/.well-known/assetlinks.json` | Un filtre d'intention ne sait pas exclure un chemin : il **liste** la page d'accueil et chaque premier segment d'adresse du site (`APP_LINK_PATH_PREFIXES` de `lib/native-app.ts`), sans `/souscrire`, `/api` ni `/img`. `tests/unit/platform/native-app.test.ts` compare la liste aux dossiers de `app/` ; `mobile-app/scripts/check-config.mjs` compare le filtre à la liste. **Un nouveau premier segment** s'ajoute à la liste, puis `npm run mobile:sync`, et demande une nouvelle version de l'application pour que ses liens l'ouvrent ; d'ici là ils s'ouvrent dans le navigateur. `assetlinks.json` : 404 tant que `ANDROID_CERT_SHA256` manque. Ces deux fichiers `/.well-known/` seulement sont hors de la protection Basic de la préprod |
| Icônes | `mobile-app/assets/`, `scripts/mobile-app-icons.cjs` | Tirées du logo du site (`public/brand/logo.svg`, la maison et la clé), sans nouveau dessin. La coque Capacitor portait l'icône par défaut de Capacitor |

## 3. Le pont entre le site et la coque

Le contrat tient dans un fichier, `core/native/bridge.ts` (copié dans `mobile-app/shared/bridge.ts`). Chaque côté vérifie ce qu'il reçoit ; un message inconnu est ignoré.

**1. La coque se présente** avant les scripts de la page : `window.LeenkeyNative`, en lecture seule.

```ts
window.LeenkeyNative = {
  platform: "ios" | "android",
  version: "1.0.0",   // version de l'application
  push: true | false, // ce téléphone peut recevoir des push (comme « LeenkeyPush » dans le user agent)
};
```

Sa présence est ce qui fait d'une page une page « dans l'application » pour le navigateur (`isNativeApp()`, `core/native/platform.ts`) ; le serveur, lui, lit le user agent. Sur Android, où l'injection avant le chargement n'est pas garantie, le même objet se lit aussi par `window.ReactNativeWebView.injectedObjectJson()` : `nativeInfo()` essaie les deux.

**2. La page parle à la coque** par `window.ReactNativeWebView.postMessage(<JSON>)` (`postToShell()`), deux messages :

| Message | Quand | Ce que fait la coque |
|---|---|---|
| `{ "type": "signed-in" }` | un compte est connecté sur cette page (`PushRegistration`, une fois par compte et par montage des espaces connectés) | demande l'autorisation des notifications si elle n'a jamais été demandée, obtient le jeton push Expo, répond par `push-token` |
| `{ "type": "signed-out" }` | « Se déconnecter » du menu du compte | efface les notifications encore affichées par le téléphone |

La coque n'écoute que les messages d'une page du site, de moins de 2 048 caractères.

**3. La coque parle à la page** par un événement `leenkey:native` sur `window`, dont le `detail` est le JSON d'un message :

| Message | Quand | Ce que fait la page |
|---|---|---|
| `{ "type": "push-token", "token": "ExponentPushToken[…]" }` | après `signed-in`, si l'autorisation est donnée | `registerPushDevice` : le serveur vérifie le jeton et l'enregistre pour le compte (`expo:…`) |
| `{ "type": "open", "path": "/messages/…" }` | un lien d'email a ouvert l'application déjà lancée, une notification a été touchée | `router.push(path)` après une nouvelle vérification ; la page annule l'événement (`preventDefault`). Si personne ne l'annule, la coque charge l'adresse elle-même |

Ajouter un message : le type et son contrôle dans `core/native/bridge.ts`, `npm run mobile:sync`, puis les deux côtés. Un message ajouté côté coque demande une nouvelle version de l'application.

## 4. Variables

**Serveur du site (Vercel)**

| Variable | Rôle |
|---|---|
| `EXPO_ACCESS_TOKEN` | Facultatif. Jeton d'accès Expo envoyé en `Authorization: Bearer` au service de push. À remplir seulement si la « sécurité renforcée des push » est activée sur le projet Expo (expo.dev → *Access tokens*) : sans elle, Expo n'en demande pas |
| `PUSH_MOCK` | `1` en tests : aucun push ne part, chacun compte comme envoyé (ignoré en production) |
| `APPLE_TEAM_ID` | Team ID du compte Apple Developer (10 caractères) : `apple-app-site-association` |
| `ANDROID_CERT_SHA256` | Empreintes SHA-256 des certificats de signature Android, séparées par des virgules : `assetlinks.json` (le keystore gardé par EAS, et la clé de signature de Google Play) |
| `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` | Plus nécessaires : l'envoi direct par Firebase ne sert qu'à un jeton Firebase déjà enregistré, et il n'y en a aucun |

Aucune variable n'est nécessaire au site pour envoyer un push par Expo : les clés de Firebase et d'Apple sont gardées par le projet Expo. Le Vault de chaque projet Supabase a déjà `site_url` et `cron_secret` (tâches planifiées) : rien à ajouter.

**Projet Expo (expo.dev → projet → *Environment variables*, par environnement `development` / `preview` / `production`)**

| Variable | Rôle |
|---|---|
| `GOOGLE_SERVICES_JSON` | Type **fichier**, visibilité **secret** : le `google-services.json` de Firebase, pour les push sur Android. Sans lui, l'application Android se construit et ne reçoit pas de push (pas de `LeenkeyPush`) |
| `EXPO_PUBLIC_LEENKEY_APP_URL` | Facultatif, pour une version de test : l'adresse affichée à la place de `https://leenkey.fr` (texte simple). La préprod `leenkey-v2.vercel.app` ne convient pas en l'état : la coque ne présente pas l'authentification Basic du middleware (Q81, point 5) |

**Dans le dépôt, sans secret** : `COMMITTED_PROJECT_ID` et `COMMITTED_OWNER` en tête de `mobile-app/app.config.ts` (l'identifiant du projet Expo et son organisation, visibles dans chaque build), et `ascAppId` dans `mobile-app/eas.json` (le numéro de l'application dans App Store Connect).

**Secrets du dépôt GitHub** (workflow **Mobile build**) : `EXPO_TOKEN`, et pour iOS `ASC_API_KEY_P8`, `ASC_API_KEY_ID`, `ASC_API_ISSUER_ID`, `APPLE_TEAM_ID`.

## 5. À faire une fois, par le propriétaire des comptes (sans Mac)

Aucune valeur de cette liste ne va dans le dépôt ni dans une conversation : chacune a sa place, dite à chaque étape. Les commandes `eas` se lancent depuis n'importe quel ordinateur (Windows, Linux, Mac) avec Node 22 : `cd mobile-app && npm ci`, puis `npx eas-cli@latest <commande>`.

1. **Compte Expo.** Créer un compte sur expo.dev, puis une **organisation au nom de Leenkey** (le projet lui appartient, pas à une personne) ; y inviter Younes. Le plan gratuit suffit pour commencer (limites en section 9).
2. **Projet Expo.** `npx eas-cli@latest login`, puis `npx eas-cli@latest init` dans `mobile-app/` (choisir l'organisation). La commande affiche l'identifiant du projet : l'écrire dans `COMMITTED_PROJECT_ID`, et le nom de l'organisation dans `COMMITTED_OWNER`, en tête de `mobile-app/app.config.ts`, puis les fusionner dans `v2` par une PR. Ce ne sont pas des secrets.
3. **Jeton d'accès pour GitHub.** expo.dev → *Access tokens* → créer un jeton (de préférence celui d'un « robot » de l'organisation, rôle *Developer*) → dépôt GitHub → *Settings → Secrets and variables → Actions* → secret `EXPO_TOKEN`.
4. **Firebase, pour les push sur Android** (Expo remet les push d'Android à Firebase Cloud Messaging v1) :
   1. créer un projet Firebase **au nom de SAS LEENKEY** (console.firebase.google.com), sans Google Analytics ; y ajouter une application **Android**, package `fr.leenkey.app` ;
   2. télécharger `google-services.json` → expo.dev → projet → *Environment variables* → `GOOGLE_SERVICES_JSON`, type **fichier**, visibilité **secret**, pour les trois environnements ;
   3. Firebase → *Paramètres du projet → Comptes de service → Générer une nouvelle clé privée* → expo.dev → projet → *Credentials → Android → `fr.leenkey.app` → Service credentials → FCM V1 service account key → Add a service account key* ;
   4. supprimer les deux fichiers de l'ordinateur. Aucune application iOS n'est à créer dans Firebase, et aucun SDK Firebase n'est dans l'application iOS : Expo parle à APNs directement.
5. **Apple Developer** (compte **au nom de SAS LEENKEY**, inscription relancée après la bascule de leenkey.fr, `DECISIONS.md` 2026-11-13) :
   1. **Team ID** (developer.apple.com → *Membership*) → Vercel `APPLE_TEAM_ID` (production), et secret GitHub `APPLE_TEAM_ID` ; vérifier `https://leenkey.fr/.well-known/apple-app-site-association` ;
   2. **clé de l'API App Store Connect** : appstoreconnect.apple.com → *Utilisateurs et accès → Intégrations → API App Store Connect → Clés d'équipe → +*, rôle **Admin** (une clé individuelle ne sait pas gérer les certificats). Télécharger le fichier `.p8` (une seule fois possible) → secrets GitHub `ASC_API_KEY_P8` (le contenu du fichier), `ASC_API_KEY_ID` (Key ID), `ASC_API_ISSUER_ID` (Issuer ID). Garder le `.p8` dans un gestionnaire de mots de passe, pas sur un bureau ;
   3. **premier build iOS, une fois, à la main** : `npx eas-cli@latest build --platform ios --profile production`. La commande demande l'identifiant Apple (et son code à deux facteurs), enregistre `fr.leenkey.app` avec les capacités *Push Notifications* et *Associated Domains*, crée le certificat de distribution, le profil et la **clé APNs** (répondre oui à « Setup Push Notifications » et « Generate a new Apple Push Notifications service key »). Tout est gardé par le projet Expo ; rien n'est écrit sur l'ordinateur. Les builds suivants passent par GitHub sans rien demander ;
   4. **fiche de l'application** : appstoreconnect.apple.com → *Apps → + → Nouvelle app* (iOS, « Leenkey », français, identifiant de lot `fr.leenkey.app`, SKU `leenkey`). Copier son « identifiant Apple » (un nombre, *Informations sur l'app*) dans `mobile-app/eas.json` : `"ascAppId": "<nombre>"` sous `submit.production.ios`, par une PR. Sans lui, un envoi automatique à TestFlight échoue.
6. **Google Play** (compte Play Console **au nom de la société** : un compte de particulier impose 14 jours de test fermé avec 12 testeurs avant toute publication, `DECISIONS.md` 2026-11-13) :
   1. créer l'application dans la Play Console (« Leenkey », package `fr.leenkey.app`), activer **Play App Signing** ;
   2. créer un compte de service Google pour les envois (guide : expo.fyi/creating-google-service-account), l'inviter dans la Play Console, puis déposer sa clé JSON dans expo.dev → *Credentials → Android → `fr.leenkey.app` → Service credentials → Google service account key for Expo Submit* ; supprimer le fichier de l'ordinateur ;
   3. après le premier build Android : `npx eas-cli@latest credentials --platform android` (ou expo.dev → *Credentials*) donne l'empreinte **SHA-256** du keystore d'EAS ; la Play Console (*Intégrité de l'application*) donne celle de la **clé de signature de l'application**. Les deux, séparées par une virgule, dans Vercel `ANDROID_CERT_SHA256` ; vérifier `https://leenkey.fr/.well-known/assetlinks.json`.

## 6. Construire et installer une version de test

Tout part de GitHub : *Actions → **Mobile build** → Run workflow*, avec la plateforme, le profil et, pour `production`, l'envoi au store. Le workflow s'arrête avec un message clair s'il manque un secret, l'identifiant du projet Expo, ou si l'on demande l'envoi d'un build qui n'est pas de production. Il lance le build et rend la main : la suite se lit sur expo.dev → projet → *Builds* (un build gratuit attend dans la file basse priorité).

- **Android, version de test** : plateforme `android`, profil `preview`. À la fin du build, expo.dev donne un lien et un QR code : l'ouvrir sur le téléphone Android, télécharger l'APK, autoriser l'installation depuis le navigateur. Les liens d'emails n'ouvrent l'application que lorsque l'empreinte du keystore d'EAS est dans `ANDROID_CERT_SHA256` (étape 6.3).
- **iPhone, par TestFlight** (le plus simple, aucun téléphone à déclarer) : plateforme `ios`, profil `production`, envoi coché. Le build part dans App Store Connect ; après 10 à 15 minutes de traitement il paraît dans *TestFlight*. Y ajouter les testeurs internes (membres de l'équipe App Store Connect) ; chacun installe l'application **TestFlight** sur son iPhone et accepte l'invitation.
- **iPhone, sans TestFlight** (profil `preview`, distribution ad hoc) : chaque iPhone est d'abord déclaré par `npx eas-cli@latest device:create` (un lien à ouvrir sur l'iPhone), puis `npx eas-cli@latest build --platform ios --profile preview` lancé à la main la première fois (le profil de provisionnement doit connaître les téléphones). Limite d'Apple : 100 téléphones par an.
- **Android, vers Google Play** : plateforme `android`, profil `production`, envoi coché : le `.aab` part sur la piste de **test interne**, en brouillon.
- **Version de développement** (profil `development`) : une application avec le client de développement d'Expo, pour modifier la coque en direct avec `npx expo start` dans `mobile-app/`. Jamais envoyée à un store.

Le numéro de version (`version` de `app.config.ts`, « 1.0.0 ») se change à la main ; le numéro de build est tenu par EAS et augmente seul à chaque build `production`.

Le workflow GitHub **Mobile** (automatique, à chaque changement de `mobile-app/` ou des fichiers partagés) ne construit aucun binaire : il installe, vérifie les fichiers partagés, les types (`tsc`), la configuration (`npm run check:config`) et exporte les bundles JavaScript d'iOS et d'Android (`expo export`).

### Suivi des versions de test

| Date | Plateforme | Résultat | Lien |
|---|---|---|---|
| 2026-12-25 | Android, profil `preview` | Compilation réussie (première version, lancée par Younes) ; pas encore installée sur un téléphone | https://expo.dev/accounts/leenkey/projects/leenkey/builds/e139eb25-d8b8-443d-ae32-dfa38de9c629 |
| 2026-12-25 | iPhone, Expo Go (`npx expo start --go --tunnel`) | Le site s'affiche dans la coque ; calage de l'écran à reprendre (barre du bas, glissement latéral) | — |

### Calage de l'écran

La vue web descend jusqu'au bord bas de l'écran. La coque donne à la page, avant qu'elle se dessine, l'espace que le téléphone garde en bas (`--lk-safe-bottom`, `mobile-app/src/layout.ts`) : les barres du site (onglets, zone de saisie, actions d'un formulaire) s'en servent pour leur marge, leur fond touche donc le bord. Dans un navigateur, la même variable vaut `env(safe-area-inset-bottom)` (`app/globals.css`). L'effet élastique est coupé (`bounces`, `overscroll-behavior`), sans quoi une page tirée au-delà de sa fin emporte les barres fixes et montre une marge sur les côtés.

## 7. Vérifier sur de vrais téléphones

Rien de ce qui suit n'a pu être vérifié sans compte Expo, compte Apple ni téléphone : c'est la recette de la coque, à dérouler sur un iPhone **et** un Android.

1. Installer la version de test, ouvrir : le site paraît sous la barre d'état, sans barre d'adresse ; le bandeau des cookies ne paraît pas.
2. Se connecter : la demande d'autorisation des notifications paraît une fois. Fermer complètement l'application, la rouvrir : la session est toujours là.
3. Depuis un autre compte, envoyer un message : le push « Nouveau message de … » arrive, sans le texte du message ; le toucher ouvre la conversation (application ouverte, en arrière-plan, puis fermée).
4. Se déconnecter : les notifications affichées disparaissent ; recevoir un message : aucun push sur ce téléphone.
5. Ouvrir un lien `https://leenkey.fr/…` d'un email : l'application s'ouvre sur la page (application fermée, puis déjà ouverte).
6. Ajouter une photo au bien, un document, une pièce d'identité : le choix propose l'appareil photo et les photos, sur iOS et sur Android ; la photo prise est bien envoyée.
7. Écrire un message : le champ reste visible au-dessus du clavier (Android surtout).
8. Télécharger une facture, le PDF d'une offre, le fichier d'agenda d'une visite : Android l'enregistre dans « Téléchargements » (notification du téléphone) ; iOS montre la feuille de partage, et le fichier est bien le bon (pas une page de connexion).
9. **Formules : rien ne s'achète dans l'application, tout y est actif** (`DECISIONS.md` 2026-12-23). Sur iOS et sur Android, avec un compte vendeur :
   1. *Ma formule* d'un bien en Autonomie : la formule, les factures, la phrase « Les formules ne se souscrivent pas depuis l'application. » ; aucune formule à choisir, aucun prix, aucun bouton. *Ma vente*, *Documents*, une offre reçue, l'assistant : aucune proposition de formule, aucun « Voir les formules ».
   2. `/tarifs` (menu du site) : le contenu des formules, « Commencer gratuitement », pas de « Choisir Accompagné » ni « Choisir Sérénité ». Demander à l'assistant « comment souscrire Accompagné ? » : il ne donne ni lien ni marche à suivre.
   3. Dans le **navigateur du même téléphone**, acheter une formule en mode test pour ce bien (`https://…/souscrire?bien=<id>`) : le retour de Stripe reste dans le navigateur ou ouvre l'application sur la confirmation du paiement, selon le téléphone (les deux conviennent ; le noter). Rouvrir l'application : *Ma formule* montre la formule payée et sa date de fin, le conseiller répond, l'analyse complète des documents s'affiche.
   4. Dans les 14 jours : « Renoncer au contrat » fonctionne dans l'application jusqu'au bout (choix, confirmation, email reçu).
   5. **Le lien d'achat ouvre le navigateur, pas l'application** : depuis un email (ou l'application Notes), toucher `https://leenkey.fr/souscrire?bien=<id>` : le navigateur s'ouvre (connexion, puis la page des formules du site). Toucher `https://leenkey.fr/vendeur/formule?bien=<id>` : l'application s'ouvre sur « Ma formule ». Sur iOS, si `/souscrire` ouvre encore l'application : le fichier d'association est en cache (désinstaller et réinstaller l'application, ou attendre le rafraîchissement d'Apple), puis revérifier. Sur Android : *Paramètres → Applications → Leenkey → Ouvrir par défaut* doit montrer « leenkey.fr » vérifié ; `adb shell am start -a android.intent.action.VIEW -d "https://leenkey.fr/souscrire"` ne doit pas ouvrir l'application, et `… -d "https://leenkey.fr/messages"` doit l'ouvrir.
   6. **Dans l'application, taper l'adresse `/souscrire`** n'est pas possible (pas de barre d'adresse) ; un ancien lien du site vers `/souscrire` ouvre le navigateur du téléphone, jamais une commande dans l'application.
   7. Chaque lien d'email ouvre l'application sur Android (le filtre liste les chemins) : message, offre, visite, document, confirmation d'adresse (`/auth/confirm`), réinitialisation du mot de passe.
10. Un lien externe (Google Maps « Itinéraire », un site tiers, une adresse email, un numéro de téléphone) s'ouvre hors de l'application ; revenir à l'application : la page est restée.
11. Android : le bouton « retour » remonte les pages, puis quitte l'application depuis la première.
12. Couper le réseau, ouvrir l'application : « Connexion impossible », puis « Réessayer » une fois le réseau revenu.
13. iOS : le « glisser depuis le bord » revient à la page précédente.

## 8. Publier

### Fiches des stores

- **Google Play** : textes, icône 512 px, image de présentation 1024 × 500, captures ; questionnaire « Sécurité des données » (compte, email, nom, photos, messages, identifiant de l'appareil pour les notifications ; données chiffrées en transit ; suppression du compte possible) ; politique de confidentialité `https://leenkey.fr/confidentialite`. Passer le build du test interne à la production depuis la Play Console.
- **App Store Connect** : textes, captures 6,9 pouces et 6,5 pouces, icône 1024 px (`mobile-app/assets/icon.png`), catégorie « Immobilier » ou « Style de vie », politique de confidentialité, « App Privacy » (mêmes données que pour Google ; pas de suivi), âge 4+. Choisir le build de TestFlight, puis « Soumettre pour vérification ».
- Les captures se font sur un vrai téléphone (ou un émulateur Android) avec la version de test : aucun Mac n'est nécessaire.

### Ce qu'il faut donner aux relecteurs d'Apple

- **Compte de démonstration** : un compte vendeur et acquéreur avec un bien publié, des messages et une offre (compte réel de la production, mot de passe donné dans *App Review Information*, jamais dans le dépôt). L'inscription demande la confirmation d'une adresse email : le compte doit être prêt avant l'envoi.
- **Note sur les paiements (règles 3.1.1, 3.1.3(e) et 3.1.3(d))**, à reprendre dans *App Review Information → Notes* :
  - **Rien ne s'achète dans l'application** : elle ne contient aucun bouton d'achat, aucun lien externe ni aucun appel à l'action vers un moyen de paiement, et n'affiche le prix d'aucune formule que le compte n'a pas (règle 3.1.1). L'écran « Ma formule » montre la formule du compte, ses factures et le droit de rétractation, avec la phrase « Les formules ne se souscrivent pas depuis l'application. », sans lien.
  - Les formules Accompagné et Sérénité sont des **services rendus par des personnes, hors de l'application** : l'accompagnement d'un vendeur par un conseiller immobilier de Leenkey pour la vente de son bien (compréhension du rapport de valeur et du marché, relecture de l'annonce, compréhension des offres reçues, préparation du dossier, suivi administratif jusqu'à la signature chez le notaire), comme le prévoit la règle 3.1.3(e) (« Goods and Services Outside of the App ») ; les échanges avec le conseiller sont un service de personne à personne (3.1.3(d)). Elles se souscrivent sur le site de Leenkey, hors de l'application. Un paiement unique pour 12 mois, par bien : ce n'est pas un abonnement renouvelé automatiquement.
  - La formule Autonomie est gratuite et donne accès à toute l'application : publier une annonce, échanger avec les acquéreurs, organiser les visites, recevoir, accepter ou refuser une offre ne dépendent d'aucune formule.
  - **Limite connue** (`DECISIONS.md` 2026-12-23) : la règle 3.1.3(b) n'ouvre l'accès à ce qui est acheté sur le site que si ces éléments sont aussi proposés en achat intégré, ce qui n'est pas le cas ; la note s'appuie donc sur 3.1.3(e) et (d). Une formule payante comprend aussi des fonctions numériques (assistant étendu, analyse complète des documents) : un refus sur ce point reste possible, risque accepté par Younes. En cas de refus : répondre dans le *Resolution Center* avec cette note, sans rien ajouter dans l'application qui mène à un paiement.
  - Le compte de démonstration a une formule payante sur un bien et aucune sur un autre : le relecteur voit les deux états de « Ma formule ».
- **Suppression du compte** (règle 5.1.1(v)) : *Mon compte → Supprimer mon compte* (`/compte/supprimer`), dans l'application même.
- **Fonctions natives** (règle 4.2) : notifications push, appareil photo et photos pour le bien et les documents, liens universels de `leenkey.fr`, fichiers remis au téléphone.
- **Contenu généré par les utilisateurs** (règle 1.2) : signalement d'une conversation, blocage par l'équipe (suspension), mentions légales et CGU.

## 9. Limites du plan gratuit d'Expo

Lues le **2026-12-25** sur expo.dev/pricing et docs.expo.dev/billing :

- **15 builds Android et 15 builds iOS par mois**, remis à zéro le premier jour du mois ; au-delà, plus de build avant le mois suivant (aucun dépassement facturé sur le plan gratuit) ;
- file d'attente **basse priorité** (un build peut attendre longtemps aux heures chargées) et **45 minutes** au plus par build ;
- un seul build iOS à la fois ;
- le service de push d'Expo n'a pas de quota payant ; il refuse au-delà de 600 notifications par seconde et par projet, très loin de l'usage de Leenkey ;
- plan suivant : « Starter », 19 $ par mois, avec 45 $ de builds prioritaires compris, puis facturation à l'usage. À prendre le mois d'une publication si les 15 builds ne suffisent pas, puis à résilier.

Un build n'est nécessaire que lorsque la coque change (`mobile-app/`, un nouveau premier segment d'adresse, une nouvelle version d'Expo) : le site, lui, se met à jour sans build.

## 10. Limites connues et risques

- **Règle 4.2 d'Apple** (« minimum functionality ») : une application qui n'est qu'un site dans une vue web peut être refusée. Ce qui la distingue d'un site : les push, l'appareil photo et les photos, les liens universels, les fichiers remis au téléphone, la session gardée. Le risque demeure ; en cas de refus, répondre avec la liste de la section 8 avant d'ajouter quoi que ce soit.
- **Reçus des push** : Expo dit qu'un téléphone n'est plus joignable (`DeviceNotRegistered`) le plus souvent dans le reçu, disponible quelques secondes à quelques minutes après l'envoi. La route les lit une fois, deux secondes plus tard ; un reçu qui n'est pas prêt n'est jamais relu (il faudrait une table des tickets et une tâche planifiée : une migration, `BACKLOG-V3.md`). Un téléphone qui a désinstallé l'application peut donc rester actif en base quelques envois de plus, sans effet pour personne.
- **Un push qui échoue n'est pas renvoyé** : la cloche et l'email restent (comme avant).
- **Vérification des liens** : sur iOS, Apple met `apple-app-site-association` en cache ; sur Android, la vérification se fait à l'installation et demande l'empreinte du certificat qui a signé **cette** version (APK de test : keystore d'EAS ; version du store : clé de Google Play). Sans vérification, le lien s'ouvre dans le navigateur, rien n'est cassé.
- **Cookies sur iOS** : la session tient par les cookies de la vue web, gardés sur le téléphone et partagés avec le reste de l'application (`sharedCookiesEnabled`) ; le téléchargement d'un fichier sur iOS en dépend. Si un fichier téléchargé est une page de connexion (point 8 de la recette), le signaler : l'adresse sera alors confiée au navigateur.
- **Android 9 et plus ancien** : le téléchargement d'un fichier demande l'autorisation d'enregistrer des fichiers.
- **Partager une annonce** (`navigator.share`) : une vue web ne le propose pas toujours ; le bouton du site retombe alors sur la copie du lien.
- **Un nouveau premier segment d'adresse** du site demande une nouvelle version de l'application pour que ses liens l'ouvrent sur Android.
