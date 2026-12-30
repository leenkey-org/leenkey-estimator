"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { splitFullName } from "@/core/auth/identity";
import {
  assuranceOf,
  mfaNextPath,
  mfaStep,
  mfaVerifyPath,
  MFA_RESET_PATH,
  verifiedTotpFactorId,
} from "@/core/auth/mfa";
import { safeNextPath } from "@/core/auth/next-path";
import { getAuthSession, getUser, missingAcceptances, owesMfaCode } from "@/core/auth/session";
import { forgetOtherPushDevices, forgetPushDevice } from "@/core/notifications/push-cookie";
import { createClient } from "@/lib/supabase/server";
import { createStatelessClient } from "@/lib/supabase/public";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { allowAccount, allowRequest, refundAccount } from "@/lib/rate-limit";
import { frAuth } from "@/lib/i18n/sections/auth";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { twoFactorCodeSchema } from "@/lib/validations/two-factor";
import {
  acceptTermsSchema,
  fieldErrors,
  forgotPasswordSchema,
  resendSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validations/auth";
import {
  CONFIRM_COOKIE,
  decodeConfirmLink,
  EMAIL_CHANGE_HALF_PATH,
  EXPIRED_LINK_PATH,
  pathAfterEmailLink,
} from "./landing";
import { authErrorMessage, isAddressEmailLimit } from "./errors";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { homePathForRoles } from "./routes";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { auth: frAuth, twoFactor: frTwoFactor } as const;

const t = fr.auth.errors;

export type FormResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string>;
      /** Values to put back in the form (never the password). */
      values?: Record<string, string>;
      /** Sign-in refused because the email is not confirmed yet: offer to resend. */
      unconfirmed?: boolean;
    };

function formValues(formData: FormData, keys: string[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const key of keys) {
    const value = formData.get(key);
    if (typeof value === "string") values[key] = value;
  }
  return values;
}

/** Site the links of the emails come back to: NEXT_PUBLIC_SITE_URL, else this request's host. */
async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Malformed variable: fall back to the request.
    }
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : "http://localhost:3000";
}

async function rolesOf(userId: string): Promise<string[]> {
  return (await accountOf(userId)).roles;
}

/** The roles of an account, and whether it is closed (L2-10). */
async function accountOf(userId: string): Promise<{ roles: string[]; closed: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("roles, deleted_at")
    .eq("id", userId)
    .maybeSingle();
  return { roles: data?.roles ?? [], closed: Boolean(data?.deleted_at) };
}

// --- Sign-up ---------------------------------------------------------------

export async function signUp(
  _previous: FormResult<{ email: string }> | null,
  formData: FormData,
): Promise<FormResult<{ email: string }>> {
  const values = formValues(formData, [
    "role",
    "fullName",
    "email",
    "phone",
    "acceptTerms",
    "next",
  ]);
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return { ok: false, error: t.summary(Object.keys(errors).length), fieldErrors: errors, values };
  }
  // 5 sign-ups an hour per address (L1-38).
  if (!(await allowRequest("signup", await headers()))) {
    return { ok: false, error: t.tooManyRequests, values };
  }
  const input = parsed.data;
  const { firstName, lastName } = splitFullName(input.fullName);
  // SPEC-V2 8.2: a new seller starts with the creation of the property.
  const fallback = input.role === "seller" ? ROUTES.newProperty : homePathForRoles([input.role]);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${await siteOrigin()}/auth/confirm`,
      // Read by the signup trigger (profile, role, accepted versions) and
      // once the email is confirmed (where to go).
      data: {
        role: input.role,
        first_name: firstName,
        last_name: lastName,
        phone: input.phone || null,
        legal: LEGAL_VERSIONS,
        next_path: safeNextPath(input.next, fallback),
      },
    },
  });
  if (error && !isAddressEmailLimit(error, "signUp")) {
    const message = authErrorMessage(error, "signUp");
    const field = error.code === "weak_password" ? { password: message } : undefined;
    return { ok: false, error: message, fieldErrors: field, values };
  }
  // Email confirmation switched off in the project settings: already signed in.
  if (data.session) redirect(safeNextPath(input.next, fallback));
  // Same answer whether the email was new or already registered (no enumeration).
  return { ok: true, data: { email: input.email } };
}

export async function resendConfirmation(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const parsed = resendSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: t.emailInvalid };
  // Counted with the sign-ups: 5 emails an hour per address (L1-38).
  if (!(await allowRequest("signup", await headers()))) {
    return { ok: false, error: t.tooManyRequests };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/confirm` },
  });
  if (error && !isAddressEmailLimit(error, "resend")) {
    return { ok: false, error: authErrorMessage(error, "resend") };
  }
  return { ok: true, data: undefined };
}

/** « Confirmer » on /confirmation: the token kept by /auth/confirm is used only now. */
export async function confirmEmailLink(): Promise<void> {
  const store = await cookies();
  const link = decodeConfirmLink(store.get(CONFIRM_COOKIE.name)?.value);
  store.delete({ name: CONFIRM_COOKIE.name, path: CONFIRM_COOKIE.options.path });
  if (!link) redirect(EXPIRED_LINK_PATH);
  const { token_hash, type } = link;
  if (type === "email_change") await confirmEmailChange(token_hash);
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash });
  if (error) {
    console.error("[auth] verifyOtp failed", { code: error.code, type });
    redirect(EXPIRED_LINK_PATH);
  }
  redirect(await pathAfterEmailLink(supabase, type));
}

/**
 * A link of a change of address (L1-39), verified on a client without
 * cookies: it never signs this browser in, so that a link of someone else's
 * account (sent to trap a person) cannot put them in that account. The
 * first of the two links changes nothing yet; the second changes the
 * address, and its session is closed at once. The person signed in to the
 * account comes back to it; anyone else is told to sign in.
 */
async function confirmEmailChange(tokenHash: string): Promise<never> {
  const verifier = createStatelessClient();
  const { data, error } = await verifier.auth.verifyOtp({
    type: "email_change",
    token_hash: tokenHash,
  });
  if (error) {
    console.error("[auth] verifyOtp failed", { code: error.code, type: "email_change" });
    redirect(EXPIRED_LINK_PATH);
  }
  if (!data.session) redirect(EMAIL_CHANGE_HALF_PATH);
  const { error: signOutError } = await verifier.auth.signOut({ scope: "local" });
  if (signOutError) {
    console.error("[auth] email change session not closed", {
      user_id: data.user?.id,
      code: signOutError.code,
    });
  }
  const current = await getUser();
  redirect(
    current && current.id === data.user?.id
      ? `${ROUTES.account}?modifie=email`
      : `${EMAIL_CHANGE_HALF_PATH}?etat=fait`,
  );
}

// --- Sign-in and sign-out --------------------------------------------------

export async function signIn(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const values = formValues(formData, ["email", "next"]);
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return { ok: false, error: t.summary(Object.keys(errors).length), fieldErrors: errors, values };
  }
  // 20 failed sign-ins a quarter of an hour per address (L1-38): checked
  // first, counted only when the password is refused, so that people behind
  // one address (an office, a mobile network) who sign in do not use it up.
  const requestHeaders = await headers();
  if (!(await allowRequest("signin", requestHeaders, { count: false }))) {
    return { ok: false, error: t.tooManyRequests, values };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    if (error.code === "invalid_credentials") await allowRequest("signin", requestHeaders);
    return {
      ok: false,
      error: authErrorMessage(error, "signIn"),
      values,
      unconfirmed: error.code === "email_not_confirmed",
    };
  }
  // Two-factor authentication (DECISIONS.md 2026-12-18): the password is
  // right, the code of the authenticator app is still owed. Decided from
  // Supabase Auth alone, before any read of the tables: the API refuses this
  // session until the code is verified (verifyTwoFactor below).
  const assurance = assuranceOf(data.session.access_token, data.user.factors);
  if (mfaStep(assurance, { mandatory: false }) === "verify") {
    redirect(mfaVerifyPath(safeNextPath(parsed.data.next, "")));
  }
  // A closed account (L2-10) does not sign in again: its session ends here.
  const account = await accountOf(data.user.id);
  if (account.closed) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, error: fr.auth.login.closed, values };
  }
  redirect(safeNextPath(parsed.data.next, homePathForRoles(account.roles)));
}

/**
 * The code of the authenticator app, after the password (/connexion/
 * verification): the session goes to aal2, then on to where the sign-in was
 * going. 10 wrong codes a quarter of an hour per account (bucket « mfa »):
 * every attempt is counted before it is verified, a right code gives its
 * count back (S-18, docs/SECURITE.md 2026-12-27).
 */
export async function verifyTwoFactor(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const session = await getAuthSession();
  if (!session) redirect("/connexion");
  const { user, assurance } = session;
  const parsed = twoFactorCodeSchema.safeParse(Object.fromEntries(formData));
  const next = parsed.success ? parsed.data.next : undefined;
  const supabase = await createClient();
  if (mfaStep(assurance, { mandatory: false }) === "verify") {
    if (!parsed.success) {
      const errors = fieldErrors(parsed.error);
      return { ok: false, error: t.summary(1), fieldErrors: errors };
    }
    const factorId = verifiedTotpFactorId(user.factors);
    if (!factorId) {
      console.error("[auth] two-factor: no authenticator app among the factors", {
        user_id: user.id,
      });
      return { ok: false, error: fr.twoFactor.errors.unavailable };
    }
    // Counted before it is verified; a count that fails refuses (S-18).
    if (!(await allowAccount("mfa", user.id, { failClosed: true }))) {
      return { ok: false, error: fr.twoFactor.errors.tooManyAttempts };
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: parsed.data.code,
    });
    if (error) {
      if (error.code === "mfa_verification_failed") {
        return {
          ok: false,
          error: t.summary(1),
          fieldErrors: { code: fr.twoFactor.errors.codeWrong },
        };
      }
      // The limit of the site's own account of Supabase Auth, or the one of
      // hook_mfa_verification_attempt (which also closed every session).
      if (error.code === "over_request_rate_limit" || error.code === "mfa_verification_rejected") {
        return { ok: false, error: fr.twoFactor.errors.tooManyAttempts };
      }
      console.error("[auth] two-factor verification failed", {
        user_id: user.id,
        code: error.code,
        status: error.status,
      });
      return { ok: false, error: fr.twoFactor.errors.unavailable };
    }
    // The code was right: its count is given back (the limit is on the wrong ones).
    await refundAccount(supabase, "mfa", user.id);
  }
  // The session is at aal2 from here: the tables are readable.
  const account = await accountOf(user.id);
  // A closed account (L2-10) does not sign in again: its session ends here.
  if (account.closed) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/connexion?compte=ferme");
  }
  redirect(mfaNextPath(next, homePathForRoles(account.roles)));
}

/**
 * This device only: the other sessions of the account stay open. In the
 * mobile application, this phone stops receiving the push notifications of
 * the account first (APP-01).
 */
export async function signOut(): Promise<void> {
  // Also from the verification step of the two-factor authentication: the
  // session that owes its code is closed like any other.
  const supabase = await createClient();
  await forgetPushDevice(supabase);
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

// --- Password --------------------------------------------------------------

export async function requestPasswordReset(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const values = formValues(formData, ["email"]);
  const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: t.summary(1), fieldErrors: fieldErrors(parsed.error), values };
  }
  // 5 requests an hour per address (L1-38).
  if (!(await allowRequest("reset", await headers()))) {
    return { ok: false, error: t.tooManyRequests, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/confirm?type=recovery`,
  });
  // Unknown addresses get the same answer (no enumeration); only the limit
  // per visitor, which does not depend on the address, is worth telling. An
  // email limit (per address or for the project) only applies when an account
  // exists, so it is answered « sent » too.
  if (error?.code === "over_request_rate_limit") {
    return { ok: false, error: t.tooManyRequests, values };
  }
  if (error) console.error("[auth] resetPasswordForEmail failed", { code: error.code });
  return { ok: true, data: undefined };
}

export async function updatePassword(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  // A reset link of an account with two-factor authentication: the code
  // first (DECISIONS.md 2026-12-18), then back to the new password.
  if (await owesMfaCode()) redirect(mfaVerifyPath(MFA_RESET_PATH));
  const user = await getUser();
  if (!user) return { ok: false, error: fr.auth.reset.expired };
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return { ok: false, error: t.summary(Object.keys(errors).length), fieldErrors: errors };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const message = authErrorMessage(error, "updatePassword");
    return { ok: false, error: message, fieldErrors: { password: message } };
  }
  // New password: the sessions opened elsewhere with the old one are closed.
  const { error: othersError } = await supabase.auth.signOut({ scope: "others" });
  if (othersError) {
    console.error("[auth] signOut others failed", { user_id: user.id, code: othersError.code });
  }
  // Their push notifications too (APP-01): a phone signed out shows no more titles.
  await forgetOtherPushDevices(supabase);
  redirect(homePathForRoles(await rolesOf(user.id)));
}

// --- Terms -----------------------------------------------------------------

export async function acceptTerms(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const user = await getUser();
  if (!user) redirect("/connexion");
  const parsed = acceptTermsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { ok: false, error: t.termsRequired, fieldErrors: fieldErrors(parsed.error) };
  const missing = await missingAcceptances(user.id);
  if (missing.length > 0) {
    const versions = Object.fromEntries(
      missing.map((document) => [document, LEGAL_VERSIONS[document]]),
    );
    const supabase = await createClient();
    const { error } = await supabase.rpc("legal_accept", { p_versions: versions });
    if (error) {
      console.error("[auth] legal_accept failed", { user_id: user.id, code: error.code });
      return { ok: false, error: t.generic };
    }
  }
  redirect(safeNextPath(parsed.data.next, homePathForRoles(await rolesOf(user.id))));
}
