"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@supabase/supabase-js";
import { verifiedTotpFactorId } from "@/core/auth/mfa";
import { safeNextPath } from "@/core/auth/next-path";
import { getUser } from "@/core/auth/session";
import type { FormResult } from "@/leenkey/auth/actions";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { frAccount } from "@/lib/i18n/sections/account";
import { frAuth } from "@/lib/i18n/sections/auth";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { allowAccount, refundAccount } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validations/auth";
import { twoFactorCodeSchema, twoFactorEnrollSchema } from "@/lib/validations/two-factor";
import type { TwoFactorChange } from "@/emails/two-factor-changed";
import { emailTwoFactorChanged } from "./two-factor-emails";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { account: frAccount, auth: frAuth, twoFactor: frTwoFactor } as const;

// Two-factor authentication on « Mon compte » (DECISIONS.md 2026-12-18): an
// authenticator app (TOTP) set up, confirmed by a first code, switched off
// with a current code. Everything with the session of the person, through
// Supabase Auth (mfa.enroll, challengeAndVerify, unenroll): never the
// service role. The secret of the app is shown once, at the setup, and is
// never stored by the site.

const t = fr.twoFactor.errors;

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** The security notice to the holder; never blocks the change. */
async function notify(supabase: ServerClient, user: User, change: TwoFactorChange): Promise<void> {
  if (!user.email) return;
  const { data } = await supabase
    .from("profiles")
    .select("first_name")
    .eq("id", user.id)
    .maybeSingle();
  await emailTwoFactorChanged({
    to: user.email,
    firstName: data?.first_name ?? null,
    change,
    accountId: user.id,
  });
}

/**
 * 10 wrong codes a quarter of an hour per account (bucket « mfa »). Every
 * attempt is counted BEFORE it is verified (S-18, docs/SECURITE.md
 * 2026-12-27: counted afterwards, requests sent together all passed), and a
 * right code gives its count back. A count that fails refuses the attempt
 * (lib/rate-limit.ts, failClosed). Supabase Auth counts too, whatever calls
 * it (hook_mfa_verification_attempt): its refusal reads the same.
 */
async function verifyCode(
  supabase: ServerClient,
  userId: string,
  factorId: string,
  code: string,
  context: string,
): Promise<"ok" | FormResult> {
  if (!(await allowAccount("mfa", userId, { failClosed: true }))) {
    return { ok: false, error: t.tooManyAttempts };
  }
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (!error) {
    await refundAccount(supabase, "mfa", userId);
    return "ok";
  }
  if (error.code === "mfa_verification_failed") {
    return { ok: false, error: fr.auth.errors.summary(1), fieldErrors: { code: t.codeWrong } };
  }
  if (error.code === "over_request_rate_limit" || error.code === "mfa_verification_rejected") {
    return { ok: false, error: t.tooManyAttempts };
  }
  if (error.code === "mfa_factor_not_found") return { ok: false, error: t.setupExpired };
  console.error(`[account] two-factor ${context} failed`, {
    user_id: userId,
    code: error.code,
    status: error.status,
  });
  return { ok: false, error: t.unavailable };
}

export type TwoFactorSetup = {
  factorId: string;
  /** The QR code of the app, an SVG image as a data URI. */
  qrCode: string;
  /** The same key, to type when the QR code cannot be scanned. */
  secret: string;
};

/**
 * « Activer la double authentification »: a new factor, not verified yet,
 * with its QR code and its key. The setups started and never confirmed are
 * removed first (Supabase Auth refuses two factors of the same name).
 * Nothing on the page changes until the first code: no revalidatePath.
 */
export async function startTwoFactorSetup(): Promise<FormResult<TwoFactorSetup>> {
  const user = await getUser();
  if (!user) return { ok: false, error: fr.account.errors.session };
  const supabase = await createClient();
  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) {
    console.error("[account] two-factor factors not read", {
      user_id: user.id,
      code: factors.error.code,
    });
    return { ok: false, error: t.unavailable };
  }
  if (factors.data.all.some((factor) => factor.status === "verified")) {
    return { ok: false, error: t.alreadyOn };
  }
  for (const factor of factors.data.all) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
    if (error) {
      console.error("[account] two-factor stale setup not removed", {
        user_id: user.id,
        code: error.code,
      });
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "Leenkey" });
  if (error) {
    console.error("[account] two-factor setup failed", {
      user_id: user.id,
      code: error.code,
      status: error.status,
    });
    return { ok: false, error: t.unavailable };
  }
  // The SVG as Supabase Auth draws it, encoded whole: a raw « # » of a colour
  // would end a data URI.
  const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, "");
  return {
    ok: true,
    data: {
      factorId: data.id,
      qrCode: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      secret: data.totp.secret,
    },
  };
}

/**
 * The first code of the app confirms the setup: the factor is verified, the
 * session goes to aal2, the holder is told by email. Then back to the
 * account, or to the page that asked for the setup (the back office).
 */
export async function confirmTwoFactorSetup(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: fr.account.errors.session };
  const parsed = twoFactorEnrollSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    if (errors.factorId) return { ok: false, error: errors.factorId };
    return { ok: false, error: fr.auth.errors.summary(1), fieldErrors: errors };
  }
  const supabase = await createClient();
  const verified = await verifyCode(
    supabase,
    user.id,
    parsed.data.factorId,
    parsed.data.code,
    "setup",
  );
  if (verified !== "ok") return verified;
  console.info("[account] two-factor enabled", { user_id: user.id });
  await notify(supabase, user, "enabled");
  // The roles of the session follow (an admin opens the back office from now on).
  revalidatePath("/", "layout");
  redirect(safeNextPath(parsed.data.next, `${ROUTES.account}?modifie=double-authentification`));
}

/**
 * « Désactiver »: a current code of the app first (the phone is in the hands
 * of the person now, not only an open session), then the factor is removed
 * and the holder told by email.
 */
export async function disableTwoFactor(
  _previous: FormResult | null,
  formData: FormData,
): Promise<FormResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: fr.account.errors.session };
  const parsed = twoFactorCodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: fr.auth.errors.summary(1), fieldErrors: fieldErrors(parsed.error) };
  }
  const factorId = verifiedTotpFactorId(user.factors);
  if (!factorId) return { ok: false, error: t.notOn };
  const supabase = await createClient();
  const verified = await verifyCode(supabase, user.id, factorId, parsed.data.code, "disable");
  if (verified !== "ok") return verified;
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) {
    console.error("[account] two-factor not disabled", {
      user_id: user.id,
      code: error.code,
      status: error.status,
    });
    return { ok: false, error: t.unavailable };
  }
  console.info("[account] two-factor disabled", { user_id: user.id });
  await notify(supabase, user, "disabled");
  revalidatePath("/", "layout");
  redirect(`${ROUTES.account}?modifie=double-authentification-retiree`);
}
