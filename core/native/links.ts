import { internalLink } from "@/core/notifications/types";

// The links the native shell hands to the site (APP-01), generic: a link of
// an email or of another application that opened the application (universal
// link, App Link), the link carried by a push notification tapped. Only a
// page of the site is opened, never another host, never an API route.

function isApiPath(path: string): boolean {
  return path === "/api" || path.startsWith("/api/") || path.startsWith("/api?");
}

/** The page to open for an address that opened the application; null: none. */
export function appLinkPath(url: string, hosts: readonly string[]): string | null {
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
  return path && !isApiPath(path) ? path : null;
}

/** The page to open for a push notification tapped (its data « link »); null: none. */
export function pushLinkPath(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const link = (data as { link?: unknown }).link;
  const path = typeof link === "string" ? internalLink(link) : null;
  return path && !isApiPath(path) ? path : null;
}
