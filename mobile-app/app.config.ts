import type { ExpoConfig } from "expo/config";
// Generated from lib/native-app.ts of the site (`npm run mobile:sync` at the
// root of the repository): Expo reads this file alone, a TypeScript import
// would not be resolved.
import shared from "./shared/app-config.json";

const APP_ID: string = shared.appId;
const APP_LINK_HOSTS: string[] = shared.linkHosts;
const APP_LINK_PATH_PREFIXES: string[] = shared.linkPathPrefixes;
const APP_WEB_ONLY_PATHS: string[] = shared.webOnlyPaths;

// The mobile application of Leenkey (APP-01, DECISIONS.md 2026-11-29 and
// 2026-12-25, docs/APPLICATION-MOBILE.md): the site in an Expo shell, with
// push notifications, the camera and the photos of the phone for the file
// inputs, the session kept and the links of the emails opening the
// application. Built by EAS: the native projects are generated from this
// file at each build (no ios/ nor android/ folder in the repository).
//
// The Expo project the application belongs to: neither is a secret (both are
// readable in every build). `eas init` creates the project and prints its
// id: write it here, with the account or organisation that owns it, and
// commit (docs/APPLICATION-MOBILE.md, section 5). Until then the application
// builds locally but asks no push token, and EAS refuses to build it.
const COMMITTED_PROJECT_ID = "51bc540d-a948-4569-bb69-ba8225af8c3e";
const COMMITTED_OWNER = "leenkey";

// Read at build time, never committed with a value:
// - GOOGLE_SERVICES_JSON: the path of google-services.json (Firebase, for the
//   Android push). On EAS: a « file » environment variable of the project.
//   Without it the Android application builds and receives no push.
// - EXPO_PUBLIC_LEENKEY_APP_URL: the address shown, for a test build only
//   (default https://leenkey.fr).
// - EAS_PROJECT_ID, EAS_OWNER: replace the two constants above (a fork, a test).

const DEFAULT_URL = "https://leenkey.fr";

function appUrl(): string {
  const value = process.env.EXPO_PUBLIC_LEENKEY_APP_URL?.trim().replace(/\/+$/, "");
  return value && /^https?:\/\/[^/\s]+$/.test(value) ? value : DEFAULT_URL;
}

const url = appUrl();
const projectId = process.env.EAS_PROJECT_ID?.trim() || COMMITTED_PROJECT_ID || undefined;
const owner = process.env.EAS_OWNER?.trim() || COMMITTED_OWNER || undefined;
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim() || undefined;

// Android cannot leave a path out of an intent filter: the pages that open
// the application are listed (shared/native-app.ts, checked against the
// folders of the site by its unit tests). « /souscrire », where a plan is
// ordered, is never one of them (DECISIONS.md 2026-12-23).
const linkPaths = APP_LINK_PATH_PREFIXES.filter(
  (prefix) => !APP_WEB_ONLY_PATHS.some((path) => path.startsWith(prefix)),
);

const config: ExpoConfig = {
  name: "Leenkey",
  slug: "leenkey",
  ...(owner ? { owner } : {}),
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#ffffff",
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
    // Universal links, verified by /.well-known/apple-app-site-association
    // (every page except /api/* and /souscrire).
    associatedDomains: APP_LINK_HOSTS.map((host) => `applinks:${host}`),
    infoPlist: {
      CFBundleDevelopmentRegion: "fr",
      NSCameraUsageDescription:
        "Leenkey utilise l'appareil photo pour photographier votre bien et vos documents quand vous les ajoutez.",
      NSPhotoLibraryUsageDescription:
        "Leenkey accède à vos photos pour ajouter celles de votre bien et vos documents.",
      // A file input may offer « Take a video »: iOS then asks for the microphone.
      NSMicrophoneUsageDescription:
        "Leenkey utilise le micro uniquement si vous enregistrez une vidéo à joindre.",
      // Never asked by a version of the stores: only the development build
      // looks for the computer of the developer (expo-dev-client).
      NSLocalNetworkUsageDescription:
        "Utilisé uniquement par les versions de développement de Leenkey pour joindre l'ordinateur du développeur.",
      // Only https, and no encryption of its own.
      ITSAppUsesNonExemptEncryption: false,
    },
    // No data collected by the shell itself; no tracking (no ATT prompt).
    privacyManifests: { NSPrivacyTracking: false },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: {
      backgroundColor: "#ffffff",
      foregroundImage: "./assets/android-icon-foreground.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    // The session cookies stay on the phone: no Google backup.
    allowBackup: false,
    predictiveBackGestureEnabled: false,
    // Push notifications (Android 13 and later ask the person). No CAMERA:
    // without it the file inputs offer the camera application of the phone,
    // which needs no permission (react-native-webview).
    // WRITE_EXTERNAL_STORAGE: asked by Android 9 and before only, when a file
    // is downloaded (an invoice, a PDF); ignored by later versions.
    permissions: [
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
    blockedPermissions: [
      "android.permission.CAMERA",
      "android.permission.RECORD_AUDIO",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ],
    ...(googleServicesFile ? { googleServicesFile } : {}),
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        category: ["BROWSABLE", "DEFAULT"],
        data: APP_LINK_HOSTS.flatMap((host) => [
          { scheme: "https", host, path: "/" },
          ...linkPaths.map((pathPrefix) => ({ scheme: "https", host, pathPrefix })),
        ]),
      },
    ],
  },
  plugins: [
    [
      "expo-splash-screen",
      { image: "./assets/splash-icon.png", imageWidth: 160, backgroundColor: "#ffffff" },
    ],
    [
      "expo-notifications",
      { icon: "./assets/notification-icon.png", color: "#2563EB", defaultChannel: "default" },
    ],
    "expo-sharing",
  ],
  extra: {
    appUrl: url,
    // Android can get a push token only with its Firebase file.
    androidPush: Boolean(googleServicesFile),
    ...(projectId ? { eas: { projectId } } : {}),
  },
};

export default config;
