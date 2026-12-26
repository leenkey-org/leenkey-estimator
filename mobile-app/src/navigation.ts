import { appLinkPath, isUnderPath, navigationTarget } from "../shared/links";
import { APP_URL, IS_TEST_URL, LINK_HOSTS, WEB_ONLY_PATHS } from "./config";

// Where an address goes (DECISIONS.md 2026-11-29 and 2026-12-23): the pages
// of the site stay in the web view; every other address (Stripe, Google
// Maps, another site, mailto:, tel:) and the pages kept for the browser
// (« /souscrire ») are handed to the phone. The rules are the site's
// (shared/links.ts).

export type Target = "inside" | "outside" | "ignore";

export function targetOf(url: string): Target {
  const target = navigationTarget(url, LINK_HOSTS, WEB_ONLY_PATHS);
  if (!IS_TEST_URL || target === "ignore") return target;
  // A test build: the address it was built for is the site.
  if (url === APP_URL) return "inside";
  for (const separator of ["/", "?", "#"]) {
    if (url.startsWith(`${APP_URL}${separator}`)) {
      const rest = url.slice(APP_URL.length);
      const path = rest.startsWith("/") ? rest : `/${rest}`;
      return isUnderPath(path, WEB_ONLY_PATHS) ? "outside" : "inside";
    }
  }
  return "outside";
}

/** The page of the site for a link that opened the application; null: not one it opens. */
export function pathOfLink(url: string | null): string | null {
  return url ? appLinkPath(url, LINK_HOSTS, WEB_ONLY_PATHS) : null;
}

/** The address the web view loads for a page of the site. */
export function addressOf(path: string): string {
  return `${APP_URL}${path}`;
}

/**
 * Whether a navigation of the main page may go on in the web view. Schemes
 * that are not a page (data:, blob:, file:, javascript:) never replace the
 * page; « about:blank » is left to the web view.
 */
export function staysInWebView(url: string): boolean {
  const target = targetOf(url);
  if (target === "inside") return true;
  return target === "ignore" && /^about:/i.test(url.trim());
}
