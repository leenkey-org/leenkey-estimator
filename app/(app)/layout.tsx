import { Suspense, type ReactNode } from "react";
import { FacadeRoot } from "@/components/shared/facade-root";
import { BOTTOM_NAV_OFFSET } from "@/components/shared/nav-items";
import { SiteFooter } from "@/components/shared/site-footer";
import Link from "next/link";
import { InlineAlert } from "@/components/shared/inline-alert";
import { currentPath, getUser, MFA_ENROLL_PATH, requireProfile } from "@/core/auth/session";
import { PushRegistration } from "@/core/native/push-registration";
import { AssistantPanel } from "@/leenkey/ai/components/assistant-panel";
import { SiteTopNav } from "@/leenkey/navigation/components/site-top-nav";
import { SpaceBottomNav } from "@/leenkey/navigation/components/space";
import { SpaceSidebar } from "@/leenkey/navigation/components/space-sidebar";
import { SpaceSwitcher } from "@/leenkey/navigation/components/space-switcher";
import { accountInitial } from "@/leenkey/navigation/config";
import { frNav } from "@/lib/i18n/sections/nav";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { APP_PUSH_USER_AGENT } from "@/lib/native-app";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { nav: frNav, twoFactor: frTwoFactor } as const;

// Signed-in seller and buyer areas: session, profile and accepted terms
// (the middleware already sends signed-out visitors to /connexion). TopNav
// from 768 px, tabs of the space below (docs/DESIGN.md 4.2, 10.6), SiteFooter
// at the end (legal links and « Gérer mes cookies », L1-36), at the bottom of
// the screen on a short page. The space (tabs, sentence of the notifications
// panel) follows the address in the browser (SpaceProvider, root layout):
// this layout is not rendered again on a client navigation. From 1 024 px,
// the column of the space on the left of the page (SpaceSidebar, DECISIONS.md
// 2026-11-26): the account (its name and its email, as on « Mon compte »), its
// spaces and the pages of the space. Below 768 px, the switcher of the spaces
// of an account that sells and buys, under the TopNav (DECISIONS.md 2026-12-09).
export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await requireProfile();
  // Read once per request (cache): the email shown on « Mon compte ».
  const user = await getUser();
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  // An account of the team before its mandatory two-factor setup (DECISIONS.md
  // 2026-12-18) has no back office yet: said on every page of the area but
  // the setup itself, which says it already.
  const enrollFirst =
    profile.mfaEnrollmentRequired === true && !(await currentPath()).startsWith(MFA_ENROLL_PATH);
  return (
    <FacadeRoot className={cn("flex min-h-dvh flex-col bg-lk-bg", BOTTOM_NAV_OFFSET)}>
      <SiteTopNav />
      {/* Below 768 px, an account that sells and buys goes from one space to the other (DECISIONS.md 2026-12-09). */}
      <SpaceSwitcher roles={profile.roles} variant="bar" />
      <div className="group/space flex-1 lg:flex">
        <SpaceSidebar
          roles={profile.roles}
          initial={accountInitial(profile.firstName)}
          name={name || null}
          email={user?.email ?? null}
        />
        <main className="min-w-0 lg:flex-1">
          {enrollFirst ? (
            <div className="px-4 pt-4 md:px-8">
              <InlineAlert
                tone="warning"
                action={
                  <Link
                    href={`${MFA_ENROLL_PATH}?obligatoire=1&next=%2Fadmin`}
                    className="font-semibold underline"
                  >
                    {fr.twoFactor.account.start}
                  </Link>
                }
              >
                {fr.twoFactor.account.mandatory}
              </InlineAlert>
            </div>
          ) : null}
          {children}
        </main>
      </div>
      <SiteFooter />
      <SpaceBottomNav roles={profile.roles} label={fr.nav.label} />
      {/* The assistant of the seller from 768 px (L1-28): its button at the bottom right. */}
      <Suspense fallback={null}>
        <AssistantPanel roles={profile.roles} />
      </Suspense>
      {/* The mobile application (APP-01): its push notifications, after sign-in. */}
      <PushRegistration profileId={profile.id} userAgentMarker={APP_PUSH_USER_AGENT} />
    </FacadeRoot>
  );
}
