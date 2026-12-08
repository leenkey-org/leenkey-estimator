import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { FinancingMention } from "@/components/shared/financing-badge";
import { InlineAlert } from "@/components/shared/inline-alert";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { RecentConversations } from "@/leenkey/messaging/components/recent-conversations";
import { propertyConversations } from "@/leenkey/properties/dashboard";
import { propertyForSheet } from "@/leenkey/properties/load";
import { propertySaleOverview } from "@/leenkey/properties/sale-overview";
import { propertyName } from "@/leenkey/properties/sheet";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties, sellerSpace: frSellerSpace } as const;

const t = fr.sellerSpace.contacts;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const property = await propertyForSheet((await params).id);
  const name = property ? propertyName(property) : fr.properties.creation.title;
  return { title: fr.sellerSpace.sale.metaTitle(t.title, name) };
}

// « Contacts » of « Ma vente » (avenant n° 2, DECISIONS.md 2026-12-08): the
// conversations of the buyers about this property only, the latest first,
// each opening in the messaging (/messages/[id]) as on the dashboard
// (RecentConversations); the messaging keeps those of every property. Read
// with the frame (propertySaleOverview, listConversations: RLS, its
// participants only).
export default async function SaleContactsPage({ params }: Props) {
  const property = await propertyForSheet((await params).id);
  if (!property) return null;
  const overview = await propertySaleOverview(property);
  const conversations = overview ? propertyConversations(overview.conversations, property.id) : [];
  return (
    <section aria-labelledby="contacts" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="contacts" className="text-lk-h2 font-bold text-wide text-lk-ink">
            {t.title}
          </h2>
          <Link
            href={ROUTES.messages}
            className="-my-3 inline-flex min-h-11 items-center rounded-lk-sm text-lk-label font-semibold text-lk-blue underline underline-offset-2 hover:no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid"
          >
            {t.all}
          </Link>
        </div>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.intro}</p>
      </div>
      {!overview ? (
        <InlineAlert tone="danger" live={false}>
          {t.error}
        </InlineAlert>
      ) : conversations.length ? (
        <>
          <RecentConversations conversations={conversations} now={new Date()} />
          <FinancingMention />
        </>
      ) : (
        <div className="flex items-start gap-3.5 rounded-lk-2xl border border-dashed border-lk-line-strong bg-lk-surface px-4 py-4">
          <span
            aria-hidden="true"
            className="lk-gradient-soft flex size-10 shrink-0 items-center justify-center rounded-full"
          >
            <MessageCircle strokeWidth={1.75} className="lk-icon-gradient size-5" />
          </span>
          <p className="pt-1 text-lk-compact text-lk-ink-2">{t.empty}</p>
        </div>
      )}
    </section>
  );
}
