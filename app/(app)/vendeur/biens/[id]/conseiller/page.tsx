import { isAppRequest } from "@/core/native/request";
import type { Metadata } from "next";
import Link from "next/link";
import { Headset } from "lucide-react";
import { Button } from "@/components/shared/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { interventionsHref } from "@/leenkey/advisor/interventions";
import { propertyInterventions } from "@/leenkey/advisor/queries";
import { hasEntitlement } from "@/leenkey/billing/entitlements";
import { AdvisorCard } from "@/leenkey/messaging/components/advisor-card";
import { advisorConversation } from "@/leenkey/properties/dashboard";
import { propertyForSheet } from "@/leenkey/properties/load";
import { propertySaleOverview } from "@/leenkey/properties/sale-overview";
import { planHref, propertyName } from "@/leenkey/properties/sheet";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties, sellerSpace: frSellerSpace } as const;

const t = fr.sellerSpace.advisor;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const property = await propertyForSheet((await params).id);
  const name = property ? propertyName(property) : fr.properties.creation.title;
  return { title: fr.sellerSpace.sale.metaTitle(t.title, name) };
}

// « Conseiller Leenkey » of « Ma vente » (avenant n° 2, DECISIONS.md
// 2026-12-08): the card of the adviser of the dashboard (AdvisorCard, L1-34:
// the conversation, or the invitation to the plans without the right) with
// the counter of the interventions its plan sells (DECISIONS.md 2026-11-23),
// and the way to the requests. A right, never a plan name (CLAUDE.md 14).
export default async function SaleAdvisorPage({ params }: Props) {
  const property = await propertyForSheet((await params).id);
  if (!property) return null;
  const now = new Date();
  const overview = await propertySaleOverview(property);
  const found = overview ? advisorConversation(overview.conversations, property.id) : null;
  const advisor = found && !found.closed ? found : null;
  const [right, interventions] = await Promise.all([
    advisor ? Promise.resolve(true) : hasEntitlement(property.id, "advisor"),
    propertyInterventions(property.id),
  ]);
  const summary = interventions.ok ? interventions.data : null;
  return (
    <div className="flex max-w-180 flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-lk-h2 font-bold text-wide text-lk-ink">{t.title}</h2>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.intro}</p>
      </div>
      {!overview ? (
        <InlineAlert tone="danger" live={false}>
          {t.error}
        </InlineAlert>
      ) : advisor || !right ? (
        <AdvisorCard
          conversation={advisor}
          plansHref={(await isAppRequest()) ? null : planHref(property.id)}
          interventions={summary ? { summary, href: interventionsHref(property.id) } : null}
          now={now}
        />
      ) : (
        // The right without a conversation yet: the adviser writes first.
        <div className="flex items-start gap-3.5 rounded-lk-2xl border border-dashed border-lk-line-strong bg-lk-surface px-4 py-4">
          <span
            aria-hidden="true"
            className="lk-gradient-soft flex size-10 shrink-0 items-center justify-center rounded-full"
          >
            <Headset strokeWidth={1.75} className="lk-icon-gradient size-5" />
          </span>
          <p className="pt-1 text-lk-compact text-lk-ink-2">{t.waiting}</p>
        </div>
      )}
      {summary ? (
        <div>
          <Button asChild variant="secondary">
            <Link href={interventionsHref(property.id)}>{t.interventions}</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
