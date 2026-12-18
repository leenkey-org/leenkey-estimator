import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { mfaNextPath, mfaStep } from "@/core/auth/mfa";
import { getAuthSession, getProfile } from "@/core/auth/session";
import { signOut } from "@/leenkey/auth/actions";
import { homePathForRoles } from "@/leenkey/auth/routes";
import { frLegal } from "@/lib/i18n/sections/legal";
import { frSpaces } from "@/lib/i18n/sections/spaces";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { AuthShell } from "../../_components/auth-shell";
import { VerifyForm } from "./verify-form";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { legal: frLegal, spaces: frSpaces, twoFactor: frTwoFactor } as const;

const t = fr.twoFactor.verify;

export const metadata: Metadata = { title: t.metaTitle };
// Depends on the session of the request, never prerendered.
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// The code of the authenticator app, after the password (DECISIONS.md
// 2026-12-18). Nothing here reads the tables: the API refuses the session
// until the code is verified. Signing out stays possible.
export default async function TwoFactorVerificationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const next = mfaNextPath(typeof params.next === "string" ? params.next : null, "") || undefined;
  const session = await getAuthSession();
  if (!session) redirect(next ? `/connexion?next=${encodeURIComponent(next)}` : "/connexion");
  if (mfaStep(session.assurance, { mandatory: false }) !== "verify") {
    const profile = await getProfile();
    redirect(next ?? homePathForRoles(profile?.roles));
  }

  return (
    <AuthShell title={t.title} lead={t.lead}>
      <VerifyForm next={next} />
      <p className="mt-6 text-lk-compact text-pretty text-lk-ink-3">
        {t.lost(fr.legal.contactEmail)}
      </p>
      <form
        action={signOut}
        className="mt-4 flex flex-wrap items-center gap-x-2 text-lk-compact text-lk-ink-2"
      >
        <span>{t.other}</span>
        <button
          type="submit"
          className="min-h-11 rounded-lk-sm font-semibold text-lk-blue underline underline-offset-2 focus-visible:outline-solid focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue"
        >
          {fr.spaces.signOut}
        </button>
      </form>
    </AuthShell>
  );
}
