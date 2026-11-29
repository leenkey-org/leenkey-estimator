# Application mobile Leenkey (iOS et Android)

Tâches APP-01 (cadrage et construction, `docs/DECISIONS.md` 2026-11-29) et APP-02 (publication). Ce document dit comment l'application est faite, ce qu'il faut régler une fois (Firebase, Apple, Google), et comment la construire, la signer et la publier.

## 1. Ce qu'est l'application

- **Le site dans une coque native** (Capacitor 8) : l'application charge `https://leenkey.fr` et affiche le site tel quel. Toute évolution du site est dans l'application dès sa mise en ligne, sans nouvelle version sur les stores.
- **Une seule application** pour les vendeurs et les acquéreurs : mêmes comptes, mêmes rôles, mêmes écrans que le site.
- **Fonctions du téléphone** (ce qu'Apple demande, règle 4.2 de l'App Store) :
  - notifications push (messages, offres, visites, documents, étapes de la vente…) ;
  - appareil photo et photos du téléphone dans les champs de fichier existants (photos du bien, documents, pièce d'identité, justificatif de financement) ; sur Android, le sélecteur de photos et de fichiers seulement (l'appareil photo : `BACKLOG-V3.md`) ;
  - session conservée (cookies du site gardés par la coque) ;
  - liens de `leenkey.fr` (emails : message reçu, offre, confirmation d'adresse…) qui ouvrent l'application quand elle est installée.
- **Navigation** : `leenkey.fr` et `checkout.stripe.com` (paiement d'une formule) restent dans l'application ; toute autre adresse (Google Maps, sites externes, liens légaux d'un tiers) s'ouvre dans le navigateur du téléphone.
- **Mesure d'audience** : Google Analytics ne se charge jamais dans l'application, le bandeau des cookies n'y paraît pas, aucune demande de suivi (ATT) d'Apple. Vercel Analytics (sans cookie) compte les pages comme sur le site.
- **Hors connexion** : une page « Connexion impossible » (`mobile/www/index.html`) avec « Réessayer ».

## 2. Architecture

| Élément | Où | Rôle |
|---|---|---|
| Configuration de la coque | `capacitor.config.ts` | Identifiant `fr.leenkey.app`, nom « Leenkey », adresse chargée, adresses gardées dans l'application, marqueur du user agent |
| Projets natifs | `android/`, `ios/` | Générés par `npx cap add`, puis réglés à la main : `AndroidManifest.xml` (App Links, autorisation des notifications, pas de sauvegarde Google), `Info.plist` (textes de l'appareil photo et des photos), `App.entitlements` (push, domaines associés), `AppDelegate.swift` (jeton push par Firebase) |
| Marqueur du user agent | `lib/native-app.ts` | `LeenkeyApp` sur toutes les pages de l'application ; `LeenkeyPush` en plus quand le fichier Firebase de la plateforme était là au `npx cap sync` (sans lui, le site ne demande pas de jeton push : Android s'arrêterait) |
| Liens ouverts par l'application | `core/native/native-links.tsx` (racine du site) | Lien universel ou App Link (email) → la page ; notification touchée → son lien. Pages du site seulement, jamais `/api/*` ni un autre domaine (`core/native/links.ts`) |
| Autorisation et jeton push | `core/native/push-registration.tsx` (espaces connectés) | Après la connexion : demande d'autorisation (une fois, le téléphone retient la réponse), puis jeton envoyé au serveur (`registerPushDevice`) |
| Appareils | table `push_devices` (migration `20261129100000_push_devices.sql`) | Un jeton par ligne ; écrits par `push_device_register` / `push_device_unregister` / `push_devices_forget_others` ; lus et supprimés par leur propriétaire seulement (pas l'équipe) ; un jeton repris par un autre compte passe à ce compte ; 10 par compte ; supprimés à la fermeture du compte ; dans l'export des données sans leur jeton |
| Déconnexion | `signOut` (`leenkey/auth/actions.ts`) | Retire l'appareil du compte (jeton gardé dans le cookie `httpOnly` `lk_push_token`) avant de fermer la session ; un mot de passe changé ou réinitialisé (autres sessions fermées) retire les appareils des autres téléphones (`push_devices_forget_others`) |
| Envoi | déclencheur `notifications_push` → `/api/cron/send-push` → `core/notifications/push.ts` | À chaque notification non lue de moins d'une heure d'un compte qui a un appareil : appel de la route par pg_net (secrets `site_url` et `cron_secret` du Vault, comme les tâches planifiées) ; la route réclame la notification (`notifications.pushed_at`, une seule fois), puis l'envoie par Firebase Cloud Messaging HTTP v1 à chaque appareil actif, et désactive les jetons que Firebase ne connaît plus (`UNREGISTERED`) ou d'un autre projet (`SENDER_ID_MISMATCH`) ; tout autre refus est journalisé, l'appareil gardé |
| Contenu d'un push | `leenkey/notifications/push.ts` | Le **titre de la cloche** seulement (« Nouveau message de Chloé », « David vous a fait une offre d'achat ») : jamais le texte d'un message, un montant, une adresse ni le titre d'une annonce. Données : le lien de la notification. Pas de push pour les notifications de l'équipe |
| Liens universels et App Links | `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` | Tout `leenkey.fr` sauf `/api/*` (pas `www.leenkey.fr`, qui redirige vers `leenkey.fr`) ; 404 tant que leur variable manque ; ces deux fichiers seulement hors de la protection Basic de la préprod |

## 3. Variables d'environnement (serveur, Vercel)

| Variable | Rôle |
|---|---|
| `FCM_PROJECT_ID` | Identifiant du projet Firebase |
| `FCM_CLIENT_EMAIL` | `client_email` du compte de service Firebase |
| `FCM_PRIVATE_KEY` | `private_key` du même fichier JSON (retours à la ligne écrits `\n`, comme Vercel les garde) |
| `PUSH_MOCK` | `1` en tests : aucun push ne part, chacun compte comme envoyé (ignoré en production) |
| `APPLE_TEAM_ID` | Team ID du compte Apple Developer (10 caractères) : `apple-app-site-association` |
| `ANDROID_CERT_SHA256` | Empreintes SHA-256 des certificats de signature Android, séparées par des virgules : `assetlinks.json` |

Sans les trois `FCM_*`, aucun push ne part (une ligne dans le journal, jamais une erreur) : le site et l'application fonctionnent comme avant.

`LEENKEY_APP_URL` n'est pas une variable du site : elle se donne à `npx cap sync` pour une version de test de l'application (défaut `https://leenkey.fr`), par exemple `LEENKEY_APP_URL=http://192.168.1.20:3000 npx cap sync`. La préprod `leenkey-v2.vercel.app` ne convient pas en l'état : la coque ne présente pas l'authentification Basic du middleware (Q81, point 5).

Le Vault de chaque projet Supabase a déjà `site_url` et `cron_secret` (tâches planifiées) : rien à ajouter.

## 4. Firebase (une fois, au nom de Leenkey)

1. Créer un projet Firebase **au nom de SAS LEENKEY** (console.firebase.google.com), sans Google Analytics.
2. Ajouter une application **Android**, package `fr.leenkey.app` ; télécharger `google-services.json` et le poser dans `android/app/` (**jamais commité**, `.gitignore`).
3. Ajouter une application **iOS**, bundle `fr.leenkey.app` ; télécharger `GoogleService-Info.plist` et le poser dans `ios/App/App/` (**jamais commité**), puis l'ajouter à la cible « App » dans Xcode (glisser le fichier, cocher « App »).
4. **Clé APNs** : dans le compte Apple Developer, *Certificates, Identifiers & Profiles → Keys → +*, cocher « Apple Push Notifications service (APNs) », télécharger le fichier `.p8` (une seule fois possible) et noter son Key ID ; dans Firebase, *Paramètres du projet → Cloud Messaging → Application Apple → Clé d'authentification APNs → Importer* (fichier `.p8`, Key ID, Team ID).
5. **Compte de service** : *Paramètres du projet → Comptes de service → Générer une nouvelle clé privée* ; reporter `project_id`, `client_email` et `private_key` dans `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` et `FCM_PRIVATE_KEY` du projet Vercel de production (puis de la préprod si besoin). Garder le fichier JSON hors du dépôt et le supprimer de l'ordinateur ensuite.
6. iOS : ajouter le SDK Firebase dans Xcode (*File → Add Package Dependencies…*, `https://github.com/firebase/firebase-ios-sdk`, produit **FirebaseMessaging** dans la cible « App »). Dépendance native **à valider** (proposition de la PR) : sans elle, l'application se construit, mais iOS ne donne pas de jeton Firebase et ne reçoit pas de push (`AppDelegate.swift` la détecte).

   > **Attention : les deux vont ensemble.** `GoogleService-Info.plist` posé **sans** le paquet FirebaseMessaging : le marqueur `LeenkeyPush` est ajouté (il ne regarde que le fichier), l'application demande l'autorisation et envoie au serveur le jeton **APNs** du téléphone (64 caractères hexadécimaux), que Firebase refuse (`INVALID_ARGUMENT`) : chaque push échoue, journalisé `[push] refused by FCM`, sans désactiver l'appareil. Vérifier dans Xcode que FirebaseMessaging est bien lié à la cible « App » avant toute version distribuée.
7. `npx cap sync` après avoir posé les deux fichiers : le marqueur `LeenkeyPush` est ajouté au user agent de chaque plateforme qui a le sien.

## 5. Construire

Prérequis : Node 22, `npm ci`.

**Android** (JDK 21, Android Studio ou le SDK Android : plateforme 36, build-tools 36) :

```bash
npx cap sync android
cd android && ./gradlew assembleDebug       # APK de test : android/app/build/outputs/apk/debug/
```

**iOS** (Mac, Xcode 16 ou plus récent ; les dépendances sont des paquets Swift, sans CocoaPods) :

```bash
npx cap sync ios
npx cap open ios                            # ouvre ios/App/App.xcodeproj dans Xcode
```

Le workflow GitHub **Mobile** construit l'APK de débogage à chaque changement de `android/`, de `capacitor.config.ts` ou des dépendances, et, à la demande (*Actions → Mobile → Run workflow*), une version iOS pour le simulateur sans signature.

Après une mise à jour de Capacitor ou d'un plugin : `npm install`, puis `npx cap sync`.

## 6. Signer et publier

### Google Play

1. Compte Google Play Console **au nom de la société** (un compte de particulier impose 14 jours de test fermé avec 12 testeurs avant toute publication, `DECISIONS.md` 2026-11-13).
2. Clé d'envoi : `keytool -genkeypair -v -keystore leenkey-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000` ; la garder hors du dépôt (gestionnaire de mots de passe), avec son mot de passe.
3. Android Studio : *Build → Generate Signed App Bundle* (ou `./gradlew bundleRelease` avec un `signingConfig` lu depuis des variables), version dans `android/app/build.gradle` (`versionCode` +1 à chaque envoi, `versionName`).
4. Play Console : créer l'application, activer **Play App Signing**, envoyer le `.aab` en test interne d'abord.
5. `ANDROID_CERT_SHA256` : l'empreinte SHA-256 de la **clé de signature de l'application** (Play Console → *Intégrité de l'application*) et celle de la clé d'envoi, séparées par une virgule, dans Vercel ; vérifier `https://leenkey.fr/.well-known/assetlinks.json`, puis sur un téléphone : *Paramètres → Applications → Leenkey → Ouvrir par défaut* (« leenkey.fr » vérifié).
6. Fiche : textes, icône 512 px, image de présentation 1024 × 500, captures ; questionnaire « Sécurité des données » (compte, email, nom, photos, messages, identifiants de l'appareil pour les notifications ; données chiffrées en transit ; suppression du compte possible) ; politique de confidentialité `https://leenkey.fr/confidentialite`.

### App Store

1. Compte Apple Developer **au nom de SAS LEENKEY** (inscription relancée après la bascule de leenkey.fr, `DECISIONS.md` 2026-11-13), Team ID dans `APPLE_TEAM_ID` (Vercel) ; vérifier `https://leenkey.fr/.well-known/apple-app-site-association`.
2. *Identifiers* : `fr.leenkey.app` avec les capacités **Push Notifications** et **Associated Domains** (Xcode les active aussi depuis *Signing & Capabilities*, d'après `App.entitlements`).
3. Xcode : cible « App » → *Signing & Capabilities* → équipe de SAS LEENKEY, signature automatique ; version (*Marketing Version*) et build (*Current Project Version*, +1 à chaque envoi).
4. *Product → Archive*, puis *Distribute App → App Store Connect*.
5. **`aps-environment` en production.** `ios/App/App/App.entitlements` dit `development`, pour les versions installées depuis Xcode (APNs de développement). Une version de l'App Store doit être signée avec `production`, sinon aucun push n'arrive (le jeton est un jeton de développement). Avec la signature automatique, *Distribute App → App Store Connect* (ou *TestFlight*) signe de nouveau l'application avec le profil de distribution, qui porte `aps-environment = production`, et remplace la valeur. **À vérifier à chaque première publication** : dans l'archive exportée, `codesign -d --entitlements :- Payload/App.app` (après avoir décompressé le `.ipa`) doit montrer `production`. Une signature manuelle ou une exportation en ligne de commande (`xcodebuild -exportArchive`) qui garderait `development` demande un second fichier `App-Release.entitlements` (`production`) pour la configuration *Release* (`CODE_SIGN_ENTITLEMENTS` de la configuration *Release* dans `project.pbxproj`).
6. App Store Connect : fiche (textes, captures 6,9 pouces et 6,5 pouces, icône 1024 px fournie par le projet), catégorie « Immobilier » ou « Style de vie », politique de confidentialité, « App Privacy » (mêmes données que pour Google), âge 4+.

### Ce qu'il faut donner aux relecteurs d'Apple

- **Compte de démonstration** : un compte vendeur et acquéreur avec un bien publié, des messages et une offre (compte réel de la production, mot de passe donné dans *App Review Information*, jamais dans le dépôt). L'inscription demande la confirmation d'une adresse email : le compte doit être prêt avant l'envoi.
- **Note sur les paiements (règle 3.1.3(e))** : les formules Accompagné et Sérénité sont des **services rendus par des personnes, hors de l'application** (accompagnement par un conseiller immobilier de Leenkey : stratégie de prix, relecture de l'annonce, analyse des offres, suivi jusqu'à la signature chez le notaire) ; elles sont payées par Stripe, hors achat intégré, comme le permet la règle 3.1.3(e) (« Goods and Services Outside of the App »). La formule Autonomie est gratuite et donne accès à toute l'application.
- **Suppression du compte** (règle 5.1.1(v)) : *Mon compte → Supprimer mon compte* (`/compte/supprimer`), dans l'application même.
- **Fonctions natives** (règle 4.2) : notifications push, appareil photo et photos pour le bien et les documents, liens universels de `leenkey.fr`.
- **Contenu généré par les utilisateurs** (règle 1.2) : signalement d'une conversation, blocage par l'équipe (suspension), mentions légales et CGU.

## 7. Vérifier sur un téléphone

1. Installer la version de test, se connecter : la demande d'autorisation des notifications paraît une fois.
2. Depuis un autre compte, envoyer un message : le push « Nouveau message de … » arrive, sans le texte du message ; le toucher ouvre la conversation.
3. Se déconnecter, recevoir un message : aucun push sur ce téléphone.
4. Ouvrir un lien `https://leenkey.fr/…` d'un email : l'application s'ouvre sur la page.
5. Ajouter une photo au bien : appareil photo et photos (iOS), photos et fichiers (Android).
6. Payer une formule en mode test : Stripe Checkout s'affiche dans l'application, le retour arrive sur le tableau de bord du bien. Vérifier aussi une carte de test 3-D Secure (une page de la banque hors de `checkout.stripe.com` s'ouvrirait dans le navigateur).
7. Un lien externe (Google Maps, un site tiers) s'ouvre dans le navigateur.
