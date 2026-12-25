# Leenkey, application mobile (coque Expo)

Le site `https://leenkey.fr` dans une vue web, avec les notifications push, l'appareil photo et les photos pour les champs de fichier, la session conservée et les liens des emails. Projet npm séparé du site ; construit et envoyé aux stores par EAS.

Tout est dit dans [`docs/APPLICATION-MOBILE.md`](../docs/APPLICATION-MOBILE.md) : le pont avec le site, les variables, les étapes à faire une fois par le propriétaire des comptes, la recette sur de vrais téléphones.

```bash
npm ci
npm run typecheck      # tsc --noEmit
npm run check:config   # identité, liens et autorisations résolus par Expo
npm run export         # bundles JavaScript d'iOS et d'Android
npm run doctor         # expo-doctor
```

`shared/` est généré depuis le site : ne pas le modifier ici, lancer `npm run mobile:sync` à la racine du dépôt.

Jamais dans ce dossier : `google-services.json`, une clé `.p8`, un keystore, un jeton. Ils vivent dans les identifiants du projet Expo ou dans les secrets de GitHub.
