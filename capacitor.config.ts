import { existsSync } from "node:fs";
import type { CapacitorConfig } from "@capacitor/cli";

// The mobile application (APP-01, DECISIONS.md 2026-11-29, docs/APPLICATION-MOBILE.md):
// the site in a native shell (Capacitor), with push notifications, the camera
// and the photos of the phone for the file inputs, the session kept and the
// links of the emails opening the application.
//
// Remote URL: the shell loads the site itself, https://leenkey.fr by default.
// LEENKEY_APP_URL replaces it for a test build (`LEENKEY_APP_URL=https://… npx
// cap sync`), read when the native projects are synced, not at run time.
//
// The user agent of the application ends with « LeenkeyApp » (lib/native-app.ts):
// the site leaves Google Analytics out of it. « LeenkeyPush » is added when the
// Firebase file of the platform is there at sync time: without it, the site
// never asks for the push token (Android would stop on it).

const serverUrl = process.env.LEENKEY_APP_URL?.trim() || "https://leenkey.fr";

// The Capacitor CLI runs from the root of the repository.
const userAgent = (firebaseFile: string) =>
  existsSync(firebaseFile) ? "LeenkeyApp LeenkeyPush" : "LeenkeyApp";

const config: CapacitorConfig = {
  appId: "fr.leenkey.app",
  appName: "Leenkey",
  // Shown only when the site cannot be reached (server.errorPath).
  webDir: "mobile/www",
  server: {
    url: serverUrl,
    // Pages opened inside the application; any other address opens in the
    // browser of the phone. No payment page among them: a plan is never
    // bought in the application (DECISIONS.md 2026-12-23).
    allowNavigation: ["leenkey.fr"],
    errorPath: "index.html",
    // A test build on a local server in http (Android refuses it otherwise).
    cleartext: serverUrl.startsWith("http://"),
  },
  android: {
    appendUserAgent: userAgent("android/app/google-services.json"),
  },
  ios: {
    appendUserAgent: userAgent("ios/App/App/GoogleService-Info.plist"),
    // The page goes under the status bar as on Safari: the site handles its margins.
    contentInset: "automatic",
  },
  plugins: {
    PushNotifications: {
      // A notification received while the application is open shows too (iOS).
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
