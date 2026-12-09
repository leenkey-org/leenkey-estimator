import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/shared/button";
import { EmptyState } from "@/components/shared/empty-state";
import { InlineAlert } from "@/components/shared/inline-alert";
import { requireProfile } from "@/core/auth/session";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { BuyerVisitsList } from "@/leenkey/visits/components/buyer-visits-list";
import { buyerUpcomingVisits } from "@/leenkey/visits/queries";
import { frBuyerSpace } from "@/lib/i18n/sections/buyerSpace";
import { SpacePage } from "../../_components/space-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { buyerSpace: frBuyerSpace } as const;

const t = fr.buyerSpace.visits;

export const metadata: Metadata = { title: t.metaTitle };

// « Mes visites » (Cédric, DECISIONS.md 2026-12-09): the entry of the buyer
// navigation that was missing. The visits to come of the buyer, as on their
// home (BuyerVisitsList), each to its page (/visites/[id]); a visit is
// booked from the invitation of a seller (L3-02), never from here.
export default async function BuyerVisitsPage() {
  const profile = await requireProfile();
  const visits = await buyerUpcomingVisits(profile.id);

  return (
    <SpacePage
      title={t.title}
      roles={profile.roles}
      profileId={profile.id}
      back={{ href: ROUTES.buyer, label: t.back }}
    >
      <p className="mt-3 text-lk-secondary text-pretty text-lk-ink-2">{t.intro}</p>
      {!visits.ok ? (
        <InlineAlert tone="danger" className="mt-6">
          {t.loadError}
        </InlineAlert>
      ) : visits.data.length === 0 ? (
        <EmptyState
          className="mt-12"
          title={t.empty.title}
          description={t.empty.text}
          action={
            <Button asChild>
              <Link href={ROUTES.search}>{t.empty.action}</Link>
            </Button>
          }
        />
      ) : (
        <div className="mt-6">
          <BuyerVisitsList visits={visits.data} />
        </div>
      )}
    </SpacePage>
  );
}
