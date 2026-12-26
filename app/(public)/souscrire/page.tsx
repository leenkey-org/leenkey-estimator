import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { loginPath } from "@/core/auth/next-path";
import { currentPath, getProfile } from "@/core/auth/session";
import { isAppRequest } from "@/core/native/request";
import { subscribeTarget } from "@/leenkey/billing/subscribe";
import { PublicPage } from "@/leenkey/site/components/public-page";
import { frBilling } from "@/lib/i18n/sections/billing";

// The texts this module shows (lib/i18n/sections, P-06).
const t = frBilling.inApp;

export const metadata: Metadata = {
  title: frBilling.metaTitle,
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Where the emails lead to order a plan (DECISIONS.md 2026-12-23): a page of
// the website only. Universal links and App Links leave « /souscrire » out
// (lib/native-app.ts APP_WEB_ONLY_PATHS, mobile-app/app.config.ts), so the browser
// of the phone opens it, not the mobile application: sign-in, then the plans
// page of the site for the property and the plan the address carries (read
// again and checked there, never trusted here). Reached in the application
// all the same (an address typed, an old link): one sentence, no link, no
// order.
export default async function SubscribePage({ searchParams }: Props) {
  if (await isAppRequest()) {
    return (
      <PublicPage>
        <EmptyState className="px-5 py-16" titleAs="h1" title={t.title} description={t.notice} />
      </PublicPage>
    );
  }
  if (!(await getProfile())) redirect(loginPath(await currentPath()));
  redirect(subscribeTarget(await searchParams));
}
