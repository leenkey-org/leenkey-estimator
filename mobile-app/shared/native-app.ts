// GENERATED from lib/native-app.ts by scripts/sync-mobile-shared.mjs: do not edit.
// Change the source, then run `npm run mobile:sync` at the root of the repository.

// The mobile application of Leenkey (APP-01, DECISIONS.md 2026-11-29 and
// 2026-12-25): the site in an Expo shell (mobile-app/), which ends its user
// agent with these words (applicationNameForUserAgent of its web view). Read
// by the browser, by the server and by the shell itself: this file has no
// import, and `npm run mobile:sync` copies it to mobile-app/shared/
// (tests/unit/platform/native-app.test.ts fails when the copy is stale).

/** Bundle identifier (iOS) and package name (Android), as in mobile-app/app.config.ts. */
export const APP_ID = "fr.leenkey.app";

/** Every page shown in the application. */
export const APP_USER_AGENT = "LeenkeyApp";
/** The application can receive push notifications (a real phone, its push project configured). */
export const APP_PUSH_USER_AGENT = "LeenkeyPush";

/**
 * The host whose links open the application (universal links, App Links), as
 * declared by mobile-app/app.config.ts. www.leenkey.fr is not one: it
 * redirects to leenkey.fr, and the emails link to leenkey.fr.
 */
export const APP_LINK_HOSTS = ["leenkey.fr"] as const;

/**
 * Pages of the site that never open in the application: a link to them (an
 * email) stays in the browser of the phone. « /souscrire » is where a plan
 * is ordered from outside the application (DECISIONS.md 2026-12-23): left
 * out of apple-app-site-association and of the Android intent filter, never
 * opened by the shell (core/native/links.ts), and sent to the browser of the
 * phone when a page of the site leads to it.
 */
export const APP_WEB_ONLY_PATHS = ["/souscrire"] as const;

/**
 * The first segments of the addresses of the site whose links open the
 * application on Android, with the home page: an intent filter cannot leave
 * a path out, so the pages are listed (the folders of app/, without
 * « /souscrire », « /api » nor « /img »). The test above compares the list
 * to the folders of app/. A new first segment is added here, then
 * `npm run mobile:sync`, and needs a new version of the application for its
 * links to open it; until then they open in the browser.
 */
export const APP_LINK_PATH_PREFIXES = [
  "/acheter",
  "/acquereur",
  "/admin",
  "/annonce",
  "/assistant",
  "/auth",
  "/cgu",
  "/cgv",
  "/compte",
  "/concept",
  "/conditions",
  "/confidentialite",
  "/confirmation",
  "/connexion",
  "/contact",
  "/cookies",
  "/design",
  "/documents",
  "/estimer",
  "/faq",
  "/inscription",
  "/intelligence-artificielle",
  "/investir",
  "/mentions-legales",
  "/messages",
  "/mot-de-passe-oublie",
  "/notaire",
  "/offres",
  "/qui-sommes-nous",
  "/reinitialiser",
  "/signalement",
  "/tarifs",
  "/vendeur",
  "/vendre",
  "/visites",
] as const;

const word = (name: string) => new RegExp(`(?:^|\\s)${name}(?:\\s|$|/)`);

export function isAppUserAgent(userAgent: string | null | undefined): boolean {
  return Boolean(userAgent && word(APP_USER_AGENT).test(userAgent));
}

export function appCanPush(userAgent: string | null | undefined): boolean {
  return isAppUserAgent(userAgent) && word(APP_PUSH_USER_AGENT).test(userAgent ?? "");
}

/** What the shell adds to the user agent of its web view. */
export function appUserAgentSuffix(canPush: boolean): string {
  return canPush ? `${APP_USER_AGENT} ${APP_PUSH_USER_AGENT}` : APP_USER_AGENT;
}
