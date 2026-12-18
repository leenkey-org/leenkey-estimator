import type { Metadata } from "next";
import { safeNextPath } from "@/core/auth/next-path";
import { getUser, requireProfile } from "@/core/auth/session";
import { InlineAlert } from "@/components/shared/inline-alert";
import { TwoFactorDisable } from "@/leenkey/account/components/two-factor-disable";
import { TwoFactorSetupForm } from "@/leenkey/account/components/two-factor-setup";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { frAccount } from "@/lib/i18n/sections/account";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { SpacePage } from "../../_components/space-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { account: frAccount, twoFactor: frTwoFactor } as const;

const t = fr.twoFactor.account;

export const metadata: Metadata = { title: t.metaTitle };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Two-factor authentication of the account (DECISIONS.md 2026-12-18): its
// state, the setup of an authenticator app (QR code, key, first code), or
// its removal with a current code. Optional for a seller or a buyer; an
// account of the team is sent here before the back office (requireAdmin)
// and goes back to it once the app is set up.
export default async function AccountTwoFactorPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [profile, params] = await Promise.all([requireProfile(), searchParams]);
  const user = await getUser();
  const enrolled = (user?.factors ?? []).some((factor) => factor.status === "verified");
  const mustEnroll = profile.mfaEnrollmentRequired === true;
  const next = mustEnroll
    ? safeNextPath(typeof params.next === "string" ? params.next : null, ROUTES.admin)
    : undefined;

  return (
    <SpacePage
      title={t.title}
      roles={profile.roles}
      profileId={profile.id}
      back={{ href: ROUTES.account, label: fr.account.back }}
    >
      <p className="mt-6 text-lk-body font-semibold text-lk-ink">
        {enrolled ? t.statusOn : t.statusOff}
      </p>
      {mustEnroll ? (
        <InlineAlert tone="warning" className="mt-4">
          {t.mandatory}
        </InlineAlert>
      ) : null}
      {enrolled ? (
        <TwoFactorDisable staff={profile.roles.includes("admin")} />
      ) : (
        <TwoFactorSetupForm next={next} />
      )}
    </SpacePage>
  );
}
