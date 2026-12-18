import { appEnv } from "@/lib/env";
import { safeNextPath } from "./next-path";

// Two-factor authentication (TOTP of Supabase Auth, DECISIONS.md 2026-12-18):
// what a session must still do, decided from Supabase Auth alone (the level
// written in the access token, the factors of the user). Never from the
// tables: the API refuses a session that owes its code (mfa_pre_request).
// No server-only import: the middleware and the tests read this module.

export type AssuranceLevel = "aal1" | "aal2";

export type Assurance = {
  /** The level of the session: aal2 once a code was verified in it. */
  level: AssuranceLevel | null;
  /** The account has a verified factor: every session owes its code. */
  enrolled: boolean;
};

/** The code is asked (the account is enrolled, the session is not at aal2). */
export const MFA_VERIFY_PATH = "/connexion/verification";

/** The new password of a reset link: asked after the code, never a `next` otherwise. */
export const MFA_RESET_PATH = "/reinitialiser";

type FactorLike = { status?: string | null; factor_type?: string | null; id?: string };

/**
 * The level claimed by an access token Supabase Auth has just checked
 * (auth.getUser() on the same session): its payload is read, not verified
 * again. Anything unreadable is the lowest level.
 */
export function tokenAssuranceLevel(accessToken: string | null | undefined): AssuranceLevel | null {
  const payload = accessToken?.split(".")[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const claims: unknown = JSON.parse(atob(padded));
    if (!claims || typeof claims !== "object" || !("aal" in claims)) return null;
    return claims.aal === "aal2" ? "aal2" : claims.aal === "aal1" ? "aal1" : null;
  } catch {
    return null;
  }
}

/** The verified authenticator app of an account, if any (its id is asked by the challenge). */
export function verifiedTotpFactorId(
  factors: readonly FactorLike[] | null | undefined,
): string | null {
  const factor = (factors ?? []).find(
    (candidate) => candidate.status === "verified" && candidate.factor_type === "totp",
  );
  return factor?.id ?? null;
}

export function assuranceOf(
  accessToken: string | null | undefined,
  factors: readonly FactorLike[] | null | undefined,
): Assurance {
  return {
    level: tokenAssuranceLevel(accessToken),
    // As the database (mfa_satisfied): any verified factor.
    enrolled: (factors ?? []).some((factor) => factor.status === "verified"),
  };
}

export type MfaStep =
  /** Nothing more to do. */
  | "none"
  /** The code of the authenticator app is owed by this session. */
  | "verify"
  /** The account must set its authenticator app up first (the team). */
  | "enroll";

/**
 * What a session still owes. `mandatory`: the account must be protected (an
 * admin); otherwise the protection is the choice of the account.
 */
export function mfaStep(assurance: Assurance, { mandatory }: { mandatory: boolean }): MfaStep {
  if (assurance.enrolled) return assurance.level === "aal2" ? "none" : "verify";
  return mandatory ? "enroll" : "none";
}

/**
 * Whether the team must be enrolled before the back office: always, except
 * on the local stack with ADMIN_2FA_OPTIONAL=1 (the end-to-end tests sign in
 * as the admin of the seed, which has no authenticator app). Never read
 * outside NEXT_PUBLIC_ENV=local, as STRIPE_MOCK.
 */
export function staffMfaMandatory(): boolean {
  return !(process.env.ADMIN_2FA_OPTIONAL === "1" && appEnv() === "local");
}

/** The verification step, which comes back to `path` afterwards. */
export function mfaVerifyPath(path: string | null | undefined): string {
  const next = mfaNextPath(path, "");
  return next ? `${MFA_VERIFY_PATH}?next=${encodeURIComponent(next)}` : MFA_VERIFY_PATH;
}

/** Where the verified code leads: a path of this site, the reset form, or `fallback`. */
export function mfaNextPath(raw: string | null | undefined, fallback: string): string {
  return raw === MFA_RESET_PATH ? MFA_RESET_PATH : safeNextPath(raw, fallback);
}

/**
 * Pages a session that owes its code may still open (the middleware sends
 * every other page to the verification step): the step itself, and the email
 * links, which carry their own token and decide where they lead.
 */
export function mfaExemptPath(pathname: string): boolean {
  return (
    pathname === MFA_VERIFY_PATH ||
    pathname === "/auth" ||
    pathname.startsWith("/auth/") ||
    pathname === "/confirmation" ||
    pathname.startsWith("/confirmation/")
  );
}
