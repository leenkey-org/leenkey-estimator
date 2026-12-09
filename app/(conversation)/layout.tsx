import type { ReactNode } from "react";
import type { Viewport } from "next";
import { FacadeRoot } from "@/components/shared/facade-root";
import { SiteFooter } from "@/components/shared/site-footer";
import { getUser, requireProfile } from "@/core/auth/session";
import { SiteTopNav } from "@/leenkey/navigation/components/site-top-nav";
import { SpaceSidebar } from "@/leenkey/navigation/components/space-sidebar";
import { accountInitial } from "@/leenkey/navigation/config";

// A conversation of the messaging (docs/DESIGN.md 12.9, G6): on a phone, its
// header and its message field instead of the tabs, which would cover the
// field, and no footer under the field; TopNav and footer from 768 px.
// Session, profile and accepted terms as in (app). The keyboard of a phone
// shrinks the page, so that the field stays above it (Chrome, Firefox). From
// 1 280 px, the column of the space the visitor came from, as on /messages
// (Cédric, DECISIONS.md 2026-12-09: « Mon espace » stays one click away);
// none on the assistant nor in the back office (spaceSidebarFrom).
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function ConversationLayout({ children }: { children: ReactNode }) {
  const profile = await requireProfile();
  // Read once per request (cache): the email shown on « Mon compte ».
  const user = await getUser();
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  return (
    <FacadeRoot className="flex min-h-dvh flex-col bg-lk-bg">
      <SiteTopNav />
      <div className="group/space flex flex-1 flex-col xl:flex-row">
        <SpaceSidebar
          roles={profile.roles}
          initial={accountInitial(profile.firstName)}
          name={name || null}
          email={user?.email ?? null}
        />
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
      <SiteFooter className="hidden md:block" />
    </FacadeRoot>
  );
}
