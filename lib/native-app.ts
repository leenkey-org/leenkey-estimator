// The mobile application of Leenkey (APP-01, DECISIONS.md 2026-11-29): the site
// in a Capacitor shell, which ends its user agent with these words
// (capacitor.config.ts, appendUserAgent). Read by the browser and by the server.

/** Bundle identifier (iOS) and package name (Android), as in capacitor.config.ts. */
export const APP_ID = "fr.leenkey.app";

/** Every page shown in the application. */
export const APP_USER_AGENT = "LeenkeyApp";
/** The application can receive push notifications (its Firebase file was there at sync). */
export const APP_PUSH_USER_AGENT = "LeenkeyPush";

/**
 * The host whose links open the application (universal links, App Links), as
 * declared in App.entitlements and AndroidManifest.xml. www.leenkey.fr is not
 * one: it redirects to leenkey.fr, and the emails link to leenkey.fr.
 */
export const APP_LINK_HOSTS = ["leenkey.fr"] as const;

/**
 * Pages of the site that never open in the application: a link to them (an
 * email) stays in the browser of the phone. « /souscrire » is where a plan
 * is ordered from outside the application (DECISIONS.md 2026-12-23): left
 * out of apple-app-site-association and of the intent filter of
 * AndroidManifest.xml, and never opened by the shell (core/native/links.ts).
 */
export const APP_WEB_ONLY_PATHS = ["/souscrire"] as const;

const word = (name: string) => new RegExp(`(?:^|\\s)${name}(?:\\s|$|/)`);

export function isAppUserAgent(userAgent: string | null | undefined): boolean {
  return Boolean(userAgent && word(APP_USER_AGENT).test(userAgent));
}

export function appCanPush(userAgent: string | null | undefined): boolean {
  return isAppUserAgent(userAgent) && word(APP_PUSH_USER_AGENT).test(userAgent ?? "");
}
