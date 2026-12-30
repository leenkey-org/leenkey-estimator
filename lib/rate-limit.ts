import "server-only";
import { createHmac } from "node:crypto";
import { createPublicClient } from "@/lib/supabase/public";
import type { createClient } from "@/lib/supabase/server";
import { addressScope, clientAddress } from "./client-address";

// Limits of requests per address (L1-38, CLAUDE.md section 11): sign-up (and a
// confirmation link sent again), failed sign-ins, password reset, contact
// form, report of a valuation by email, valuation written by the model.
// Counted in Postgres by rate_limit_hit
// (supabase/migrations/20261108160000_rate_limits.sql), the limits written
// there; the address known by a hash keyed with a key derived from
// CRON_SECRET, the function called with a second derived key that proves the
// caller is this server. Messages and the assistant have their own limits
// (messages_rate_limit, ai_quota_consume, ai_visitor_ask).

/** The client of the session of this request (lib/supabase/server.ts). */
type SessionClient = Awaited<ReturnType<typeof createClient>>;

export type RateBucket =
  | "signup"
  | "signin"
  | "reset"
  | "contact"
  | "report"
  | "estimate"
  /** Per account, not per address (allowAccount): the PDFs of /vendeur/formule/document. */
  | "document"
  /** The page and the downloads of a sale file sent to a notary (DECISIONS.md 2026-12-10). */
  | "notary"
  /** Per account (allowAccount): the wrong codes of the two-factor authentication (DECISIONS.md 2026-12-18). */
  | "mfa"
  /** Per account (allowAccount): the emails to a notary (S-16, docs/SECURITE.md 2026-12-27). */
  | "notary_send";

/** The limits of rate_limit_hit, in requests per window (tests/unit/security). */
export const RATE_LIMITS: Record<RateBucket, { limit: number; windowSeconds: number }> = {
  signup: { limit: 5, windowSeconds: 3600 },
  signin: { limit: 20, windowSeconds: 900 },
  reset: { limit: 5, windowSeconds: 3600 },
  contact: { limit: 5, windowSeconds: 3600 },
  report: { limit: 5, windowSeconds: 3600 },
  estimate: { limit: 20, windowSeconds: 3600 },
  document: { limit: 30, windowSeconds: 900 },
  notary: { limit: 60, windowSeconds: 900 },
  mfa: { limit: 10, windowSeconds: 900 },
  notary_send: { limit: 10, windowSeconds: 3600 },
};

const hmac = (key: string, text: string) => createHmac("sha256", key).update(text).digest("hex");

/** The keys of the limits, derived from CRON_SECRET; none without it. */
export function rateLimitKeys(
  secret = process.env.CRON_SECRET,
): { serverKey: string; hashKey: string } | null {
  if (!secret) return null;
  return {
    serverKey: hmac(secret, "leenkey:rate-limit:server"),
    hashKey: hmac(secret, "leenkey:rate-limit:hash"),
  };
}

/** What the base knows of an address in a bucket: a keyed hash. */
export function rateKey(hashKey: string, bucket: RateBucket, address: string): string {
  return hmac(hashKey, `${bucket}:${addressScope(address)}`);
}

/**
 * Counts a request of this address in the bucket; false once the limit is
 * passed. With `count: false`, counts nothing and says whether the next one
 * would pass (a sign-in counts its failures only). Lets it through without an
 * address (local, tests), without the secret, or when the base does not
 * answer: a limit never locks people out of their account because of an
 * outage (the error is logged).
 *
 * Called without the session of the visitor (public client, no cookie): a
 * cookie of session made up would otherwise turn the call into an error, and
 * the request through.
 */
export async function allowRequest(
  bucket: RateBucket,
  headers: Headers,
  { count = true }: { count?: boolean } = {},
): Promise<boolean> {
  const address = clientAddress(headers);
  const keys = rateLimitKeys();
  if (!address || !keys) return true;
  const { data, error } = await createPublicClient().rpc("rate_limit_hit", {
    p_server: keys.serverKey,
    p_bucket: bucket,
    p_key: rateKey(keys.hashKey, bucket, address),
    p_count: count,
  });
  if (error) {
    console.error("[rate-limit] count failed", { bucket, code: error.code });
    return true;
  }
  return data === true;
}

/**
 * Counts a request of a signed-in account in the bucket, whatever its
 * address; false once the limit is passed. With `count: false`, counts
 * nothing and says whether the next one would pass. As allowRequest: lets it
 * through without the secret or when the base does not answer, unless
 * `failClosed` (the codes of the two-factor authentication, S-18): then a
 * count that fails refuses. The base that does not answer serves no page
 * either, so nobody is locked out by it for longer than the outage, while
 * letting through would lift the limit on the second factor exactly when
 * nobody looks. Without the secret (a configuration, not an outage: a bare
 * local run) it still lets through: the limit that holds then is the one of
 * Supabase Auth (hook_mfa_verification_attempt).
 */
export async function allowAccount(
  bucket: RateBucket,
  accountId: string,
  { count = true, failClosed = false }: { count?: boolean; failClosed?: boolean } = {},
): Promise<boolean> {
  const keys = rateLimitKeys();
  if (!keys) return true;
  const { data, error } = await createPublicClient().rpc("rate_limit_hit", {
    p_server: keys.serverKey,
    p_bucket: bucket,
    p_key: accountKey(keys.hashKey, bucket, accountId),
    p_count: count,
  });
  if (error) {
    console.error("[rate-limit] count failed", { bucket, code: error.code, closed: failClosed });
    return !failClosed;
  }
  return data === true;
}

/** What the base knows of an account in a bucket: a keyed hash. */
const accountKey = (hashKey: string, bucket: RateBucket, accountId: string) =>
  hmac(hashKey, `${bucket}:account:${accountId}`);

/** PostgREST: no such function (a base that has not received rate_limit_refund yet). */
const NO_SUCH_FUNCTION = "PGRST202";

/**
 * Takes back the count of a code of the two-factor authentication that was
 * right (S-18): an attempt is counted before it is verified, so that
 * requests sent together never share a count, and the limit stays « 10 wrong
 * codes ». With the session of the account, at aal2 once its code is
 * verified (rate_limit_refund is not open to a visitor). Never throws: a
 * count kept only costs the account one attempt of its quarter of an hour;
 * a base without the function yet keeps every count.
 */
export async function refundAccount(
  supabase: SessionClient,
  bucket: "mfa",
  accountId: string,
): Promise<void> {
  const keys = rateLimitKeys();
  if (!keys) return;
  const { error } = await supabase.rpc("rate_limit_refund", {
    p_server: keys.serverKey,
    p_bucket: bucket,
    p_key: accountKey(keys.hashKey, bucket, accountId),
  });
  if (error && error.code !== NO_SUCH_FUNCTION) {
    console.error("[rate-limit] refund failed", { bucket, code: error.code });
  }
}

/** The answer of a route refused by its limit: 429, open to every origin as the V1 routes. */
export function tooManyRequestsResponse(message: string): Response {
  return Response.json(
    { error: message },
    { status: 429, headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
