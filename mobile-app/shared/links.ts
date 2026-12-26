// GENERATED from core/native/links.ts by scripts/sync-mobile-shared.mjs: do not edit.
// Change the source, then run `npm run mobile:sync` at the root of the repository.

// The links the native shell opens in the site (APP-01), generic: a link of
// an email or of another application that opened the application (universal
// link, App Link), the link carried by a push notification tapped. Only a
// page of the site is opened, never another host, never an API route, never
// a page kept for the browser (`webOnly`: each path and what is under it).
// Used by the site and by the shell: no import, copied to mobile-app/shared/
// by `npm run mobile:sync`.

/** A path of the site (« /messages/… »), never another host (« //hote », « https:… »): as internalLink (core/notifications/types.ts). */
function sitePath(link: string | null): string | null {
  if (!link || !/^\/(?![/\\])/.test(link) || /[\s\\]/.test(link)) return null;
  // « . » and « .. » (written or escaped) would be resolved by the browser
  // after the checks below: such a path is never opened.
  const segments = link.split(/[?#]/)[0].split("/");
  return segments.some((segment) => /^(\.|%2e){1,2}$/i.test(segment)) ? null : link;
}

/** The path without its query, its escapes read as the server reads them (« /%73ouscrire » is « /souscrire »). */
function plainPathname(path: string): string {
  const pathname = path.split(/[?#]/)[0];
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function isApiPath(path: string): boolean {
  const pathname = plainPathname(path);
  return pathname === "/api" || pathname.startsWith("/api/");
}

/** Whether a path of the site is one of these pages or under one of them. */
export function isUnderPath(path: string, roots: readonly string[]): boolean {
  const pathname = plainPathname(path);
  return roots.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

/**
 * The parts of an https address of one of these hosts (no user, no port);
 * null for anything else. Read without the URL class, which the JavaScript
 * engine of the shell does not implement entirely.
 */
export function siteAddress(
  url: string,
  hosts: readonly string[],
): { host: string; path: string } | null {
  const match = /^https:\/\/([^/?#\s]*)([^\s]*)$/i.exec(url.trim());
  if (!match) return null;
  const authority = match[1].toLowerCase();
  // No user, no password, no port, no escape: a plain host name.
  if (!/^[a-z0-9.-]+$/.test(authority) || !hosts.includes(authority)) return null;
  const rest = match[2];
  const path = sitePath(rest === "" ? "/" : rest.startsWith("/") ? rest : `/${rest}`);
  return path ? { host: authority, path } : null;
}

/** The page to open for an address that opened the application; null: none. */
export function appLinkPath(
  url: string,
  hosts: readonly string[],
  webOnly: readonly string[] = [],
): string | null {
  const address = siteAddress(url, hosts);
  const path = address?.path;
  return path && !isApiPath(path) && !isUnderPath(path, webOnly) ? path : null;
}

/** The page to open for a push notification tapped (its data « link »); null: none. */
export function pushLinkPath(data: unknown, webOnly: readonly string[] = []): string | null {
  if (!data || typeof data !== "object") return null;
  const link = (data as { link?: unknown }).link;
  const path = typeof link === "string" ? sitePath(link) : null;
  return path && !isApiPath(path) && !isUnderPath(path, webOnly) ? path : null;
}

/**
 * Where an address asked of the web view of the shell goes (a link tapped, a
 * redirect, a window opened): « inside » (a page of the site, shown in the
 * application), « outside » (everything else: another site, a payment page,
 * mailto:, tel:, a page kept for the browser, handed to the phone), or
 * « ignore » (nothing to do: about:blank, a script).
 */
export function navigationTarget(
  url: string,
  hosts: readonly string[],
  webOnly: readonly string[] = [],
): "inside" | "outside" | "ignore" {
  const trimmed = url.trim();
  if (/^(about|javascript|data|blob|file|content|intent):/i.test(trimmed) || trimmed === "") {
    return "ignore";
  }
  const address = siteAddress(trimmed, hosts);
  if (!address) return "outside";
  return isUnderPath(address.path, webOnly) ? "outside" : "inside";
}
