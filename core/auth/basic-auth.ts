// HTTP Basic authentication for the preprod (CLAUDE.md section 4).
// Runs in the middleware (Edge runtime): no Node crypto, so the comparison is
// written to take the same time whatever the position of the first difference.

export function safeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function isAuthorized(header: string | null, user: string, password: string): boolean {
  if (!header?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = atob(header.slice(6).trim());
  } catch {
    return false;
  }
  const separator = decoded.indexOf(":");
  if (separator < 0) return false;
  const givenUser = decoded.slice(0, separator);
  const givenPassword = decoded.slice(separator + 1);
  // Both comparisons always run, so a wrong user and a wrong password take the same time.
  const userOk = safeEqual(givenUser, user);
  const passwordOk = safeEqual(givenPassword, password);
  return userOk && passwordOk;
}

/**
 * The two files Apple and Android read to tie the site to its mobile
 * application (APP-01), and the logo of the emails, which a mail client
 * fetches without the password of the preprod (« Refonte des e-mails »,
 * DECISIONS.md 2026-12-08), with the small icons of the email to the notary
 * (public/emails, 2026-12-17).
 */
const PUBLIC_FILES = new Set([
  "/.well-known/apple-app-site-association",
  "/.well-known/assetlinks.json",
  "/brand/logo-email.png",
  ...["pin", "home", "surface", "rooms", "documents", "lock"].map(
    (name) => `/emails/icon-${name}.png`,
  ),
]);

// Paths that carry their own authentication (Stripe signature, CRON_SECRET),
// and the public files above: no secret in them.
export function isExemptPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/webhooks/") ||
    pathname.startsWith("/api/cron/") ||
    PUBLIC_FILES.has(pathname)
  );
}
