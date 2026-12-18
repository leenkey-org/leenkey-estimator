import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  LEGAL_VERSIONS,
  missingLegalDocuments,
  termsExempt,
  type LegalDocument,
} from "@/lib/legal/versions";
import { assuranceOf, mfaStep, mfaVerifyPath, staffMfaMandatory, type Assurance } from "./mfa";
import { loginPath, safeNextPath } from "./next-path";

/** Request header set by the middleware: path and query of the current page. */
export const PATH_HEADER = "x-lk-path";

export async function currentPath(): Promise<string> {
  return (await headers()).get(PATH_HEADER) ?? "/";
}

export type AuthSession = { user: User; assurance: Assurance };

/**
 * The session as Supabase Auth knows it (one Auth call per request), with
 * its level of two-factor authentication (DECISIONS.md 2026-12-18), even
 * when it still owes its code. For the verification step and what must work
 * during it only; everything else reads getUser().
 */
export const getAuthSession = cache(async (): Promise<AuthSession | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  // The token getUser() has just checked: only its level is read here.
  const { data: stored } = await supabase.auth.getSession();
  return {
    user: data.user,
    assurance: assuranceOf(stored.session?.access_token, data.user.factors),
  };
});

/** True when the session of this request owes the code of its authenticator app. */
export async function owesMfaCode(): Promise<boolean> {
  const session = await getAuthSession();
  return session !== null && mfaStep(session.assurance, { mandatory: false }) === "verify";
}

/**
 * Signed-in user of this request. A session that owes the code of its
 * authenticator app is nobody yet: every page, query and server action reads
 * the user here (or the profile below), so none of them works with the
 * password alone once the account is protected. The database refuses such a
 * session too (mfa_pre_request).
 */
export const getUser = cache(async (): Promise<User | null> => {
  const session = await getAuthSession();
  if (!session || mfaStep(session.assurance, { mandatory: false }) === "verify") return null;
  return session.user;
});

/** Where an account of the team sets its authenticator app up before the back office. */
export const MFA_ENROLL_PATH = "/compte/double-authentification";

export type SessionProfile = {
  id: string;
  firstName: string | null;
  /** Beside the first name on the card of the account (column of the signed-in areas). */
  lastName?: string | null;
  /**
   * The roles the session may use: an admin who has not set the mandatory
   * two-factor authentication up yet is not an admin here (the guards of
   * the back office and of its actions read this list).
   */
  roles: string[];
  /** An account of the team that must set its authenticator app up first. */
  mfaEnrollmentRequired?: boolean;
};

export const getProfile = cache(async (): Promise<SessionProfile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, first_name, last_name, roles, deleted_at")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    console.error("[auth] profile read failed", { user_id: user.id, code: error.code });
    return null;
  }
  if (!data || data.deleted_at) return null;
  const session = await getAuthSession();
  const mustEnroll =
    data.roles.includes("admin") &&
    session !== null &&
    mfaStep(session.assurance, { mandatory: staffMfaMandatory() }) === "enroll";
  return {
    id: data.id,
    firstName: data.first_name,
    lastName: data.last_name,
    roles: mustEnroll ? data.roles.filter((role) => role !== "admin") : data.roles,
    ...(mustEnroll ? { mfaEnrollmentRequired: true } : {}),
  };
});

/**
 * Legal texts whose current version this user has not accepted yet, and
 * whether they accepted any text before (new version vs first acceptance).
 */
export async function acceptanceStatus(
  profileId: string,
): Promise<{ missing: LegalDocument[]; acceptedBefore: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("legal_acceptances")
    .select("document, version")
    .eq("profile_id", profileId);
  if (error) {
    console.error("[auth] acceptances read failed", { user_id: profileId, code: error.code });
    return { missing: Object.keys(LEGAL_VERSIONS) as LegalDocument[], acceptedBefore: false };
  }
  return { missing: missingLegalDocuments(data), acceptedBefore: data.length > 0 };
}

export async function missingAcceptances(profileId: string): Promise<LegalDocument[]> {
  return (await acceptanceStatus(profileId)).missing;
}

// requireProfile only, read once per request: a page and each of its reads
// check the session. Not shared with acceptTerms, which writes in between.
const sessionAcceptances = cache(acceptanceStatus);

/**
 * Signed-in area: a session, a profile and the current CGU and privacy
 * versions accepted (otherwise /conditions, then back here), except on the
 * pages of TERMS_EXEMPT_PATHS. A session that owes the code of its
 * authenticator app goes to the verification step first.
 */
export async function requireProfile(): Promise<SessionProfile> {
  const path = await currentPath();
  if (await owesMfaCode()) redirect(mfaVerifyPath(path));
  const profile = await getProfile();
  if (!profile) redirect(loginPath(path));
  if (!termsExempt(path) && (await sessionAcceptances(profile.id)).missing.length > 0) {
    redirect(`/conditions?next=${encodeURIComponent(path)}`);
  }
  return profile;
}

/**
 * Back office: an admin profile, otherwise a 404; an admin who has not set
 * two-factor authentication up yet is sent to do it. Called by every admin page,
 * query and action, not only by the layout: a layout is not rendered again on
 * a client navigation, and can be skipped by a crafted router request.
 */
export async function requireAdmin(): Promise<SessionProfile> {
  const profile = await requireProfile();
  // Two-factor authentication is mandatory for the team (DECISIONS.md
  // 2026-12-18): no page nor action of the back office before it is set up.
  if (profile.mfaEnrollmentRequired) {
    const next = safeNextPath(await currentPath(), "");
    redirect(
      next
        ? `${MFA_ENROLL_PATH}?obligatoire=1&next=${encodeURIComponent(next)}`
        : `${MFA_ENROLL_PATH}?obligatoire=1`,
    );
  }
  if (!profile.roles.includes("admin")) notFound();
  return profile;
}
