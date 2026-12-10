// Pages left out of every measurement of the audience (GA4, Vercel
// Analytics) and without the cookie banner: their address holds a key, the
// link of a sale file sent to a notary (DECISIONS.md 2026-12-10), which must
// never reach a third party.
const UNMEASURED_PREFIXES = ["/notaire/"] as const;

export function isUnmeasuredPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname && UNMEASURED_PREFIXES.some((prefix) => pathname.startsWith(prefix)));
}
