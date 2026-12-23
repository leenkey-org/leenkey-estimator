import { internalLink } from "@/core/notifications/types";

// The links the native shell hands to the site (APP-01), generic: a link of
// an email or of another application that opened the application (universal
// link, App Link), the link carried by a push notification tapped. Only a
// page of the site is opened, never another host, never an API route, never
// a page kept for the browser (`webOnly`: each path and what is under it).

function isApiPath(path: string): boolean {
  return path === "/api" || path.startsWith("/api/") || path.startsWith("/api?");
}

function isUnder(path: string, roots: readonly string[]): boolean {
  const pathname = path.split(/[?#]/)[0];
  return roots.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

/** The page to open for an address that opened the application; null: none. */
export function appLinkPath(
  url: string,
  hosts: readonly string[],
  webOnly: readonly string[] = [],
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) {
    return null;
  }
  if (!hosts.includes(parsed.hostname.toLowerCase())) return null;
  const path = internalLink(`${parsed.pathname}${parsed.search}${parsed.hash}`);
  return path && !isApiPath(path) && !isUnder(path, webOnly) ? path : null;
}

/** The page to open for a push notification tapped (its data « link »); null: none. */
export function pushLinkPath(data: unknown, webOnly: readonly string[] = []): string | null {
  if (!data || typeof data !== "object") return null;
  const link = (data as { link?: unknown }).link;
  const path = typeof link === "string" ? internalLink(link) : null;
  return path && !isApiPath(path) && !isUnder(path, webOnly) ? path : null;
}
