import { isAppRequest } from "@/core/native/request";
import type { Metadata } from "next";
import { Button } from "@/components/shared/button";
import { CookieSettingsButton } from "@/components/shared/cookie-settings-button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SavedNotice } from "@/components/shared/saved-notice";
import { getUser, requireProfile } from "@/core/auth/session";
import {
  AccountRow,
  AccountSection,
  accountRowClass,
} from "@/leenkey/account/components/account-list";
import { RoleRows } from "@/leenkey/account/components/role-rows";
import { accountOverview } from "@/leenkey/account/queries";
import { signOut } from "@/leenkey/auth/actions";
import { PAYMENTS_ANCHOR } from "@/leenkey/billing/payments";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { frAccount } from "@/lib/i18n/sections/account";
import { frAuth } from "@/lib/i18n/sections/auth";
import { frSpaces } from "@/lib/i18n/sections/spaces";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { createClient } from "@/lib/supabase/server";
import { SpacePage } from "../_components/space-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { account: frAccount, auth: frAuth, spaces: frSpaces, twoFactor: frTwoFactor } as const;

const t = fr.account;

export const metadata: Metadata = { title: t.metaTitle };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const SAVED: Record<string, string> = {
  informations: t.saved.identity,
  email: t.saved.email,
  "mot-de-passe": t.saved.password,
  "double-authentification": fr.twoFactor.account.savedOn,
  "double-authentification-retiree": fr.twoFactor.account.savedOff,
};

// « Mon compte » (L1-39, SPEC-V2 8.14, DESIGN.md 13.1 G9): what the account
// holds, in rows of 56 px, each to the page that changes it; the spaces of
// the account (« Je vends », « J'achète »), cookies, its data (the export and
// the deletion, L2-10), sign-out.
export default async function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  const [profile, params] = await Promise.all([requireProfile(), searchParams]);
  const user = await getUser();
  const account = user ? await accountOverview(await createClient(), user) : null;
  const saved =
    typeof params.modifie === "string" && Object.hasOwn(SAVED, params.modifie)
      ? SAVED[params.modifie]
      : undefined;
  const fullName = [account?.firstName, account?.lastName].filter(Boolean).join(" ");

  return (
    <SpacePage title={t.title} roles={profile.roles} profileId={profile.id}>
      {saved ? (
        <div className="mt-6">
          <SavedNotice text={saved} />
        </div>
      ) : null}
      {params.export === "erreur" ? (
        <InlineAlert tone="danger" className="mt-6">
          {t.deletion.errors.export}
        </InlineAlert>
      ) : null}
      {!account ? (
        <InlineAlert tone="danger" className="mt-6">
          {fr.auth.errors.generic}
        </InlineAlert>
      ) : (
        <>
          <AccountSection id="compte-informations" title={t.sections.identity}>
            <AccountRow
              href={ROUTES.accountIdentity}
              label={t.rows.name}
              value={fullName || t.notSet}
            />
            <AccountRow
              href={ROUTES.accountIdentity}
              label={t.rows.phone}
              value={account.phone || t.notSet}
            />
          </AccountSection>

          <AccountSection id="compte-connexion" title={t.sections.signIn}>
            <AccountRow
              href={ROUTES.accountEmail}
              label={t.rows.email}
              value={account.email ?? t.notSet}
              detail={account.newEmail ? t.emailPending(account.newEmail) : null}
            />
            <AccountRow
              href={ROUTES.accountPassword}
              label={t.rows.password}
              value={t.rows.passwordValue}
            />
            <AccountRow
              href={ROUTES.accountTwoFactor}
              label={fr.twoFactor.account.row}
              value={
                (user?.factors ?? []).some((factor) => factor.status === "verified")
                  ? fr.twoFactor.account.rowOn
                  : fr.twoFactor.account.rowOff
              }
            />
          </AccountSection>

          <AccountSection id="compte-notifications" title={t.sections.notifications}>
            <AccountRow
              href={ROUTES.notificationSettings}
              label={t.rows.notifications}
              value={t.rows.notificationsValue}
            />
          </AccountSection>

          <AccountSection id="compte-espaces" title={t.sections.spaces} bare>
            <RoleRows
              roles={account.roles.filter((role) => role !== "admin")}
              suspended={account.suspended}
            />
          </AccountSection>

          {account.roles.includes("seller") ? (
            <AccountSection id="compte-formule" title={t.sections.plan}>
              <AccountRow
                href={ROUTES.plan}
                label={t.rows.plan}
                // Nothing is changed in the mobile application (DECISIONS.md 2026-12-23).
                value={(await isAppRequest()) ? t.rows.planValueInApp : t.rows.planValue}
              />
              <AccountRow
                href={`${ROUTES.plan}#${PAYMENTS_ANCHOR}`}
                label={t.rows.invoices}
                value={t.rows.invoicesValue}
              />
            </AccountSection>
          ) : null}

          <AccountSection id="compte-cookies" title={t.sections.privacy}>
            <li>
              <CookieSettingsButton
                className={`${accountRowClass} text-lk-label font-semibold text-lk-ink`}
              />
            </li>
          </AccountSection>

          <AccountSection id="compte-donnees" title={t.sections.data}>
            <AccountRow
              href={ROUTES.accountData}
              label={t.rows.export}
              value={t.rows.exportValue}
            />
            {account.roles.includes("admin") ? null : (
              <AccountRow
                href={ROUTES.accountDeletion}
                label={t.rows.delete}
                value={t.rows.deleteValue}
              />
            )}
          </AccountSection>

          <form action={signOut} className="mt-8">
            <Button type="submit" variant="secondary" className="w-full md:w-auto">
              {fr.spaces.signOut}
            </Button>
          </form>
        </>
      )}
    </SpacePage>
  );
}
