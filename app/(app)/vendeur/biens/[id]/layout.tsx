import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/shared/button";
import { InlineAlert } from "@/components/shared/inline-alert";
import { requireProfile } from "@/core/auth/session";
import { currentStep } from "@/core/steps/progress";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { SaleFrame } from "@/leenkey/properties/components/sale-frame";
import type { SaleNavItem } from "@/leenkey/properties/components/sale-nav";
import { dashboardMode, stepHeading } from "@/leenkey/properties/dashboard";
import { propertyForSheet } from "@/leenkey/properties/load";
import { photoUrl } from "@/leenkey/properties/photo-files";
import { sellerProperties } from "@/leenkey/properties/queries";
import { propertySaleOverview } from "@/leenkey/properties/sale-overview";
import { propertyName, saleSections, sheetHref } from "@/leenkey/properties/sheet";
import { formatDateShort, formatPrice } from "@/lib/format";
import { frPlan } from "@/lib/i18n/sections/plan";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  plan: frPlan,
  properties: frProperties,
  saleDashboard: frSaleDashboard,
  sellerSpace: frSellerSpace,
} as const;

const PLANS: Record<string, string> = fr.plan;

type Props = { children: ReactNode; params: Promise<{ id: string }> };

// « Ma vente » (avenant n° 2, DECISIONS.md 2026-11-27 and 2026-12-08): the
// space of one property of the seller, around each of its sections (the
// dashboard, the steps, the information, the listing and its photos, the
// contacts, the visits, the offers, the documents, the adviser; the plan on
// its own page). Its header and the counters of its sections are read once
// for the frame and the dashboard (propertySaleOverview). A property that is
// not theirs: a 404 (propertyForSheet).
export default async function SaleLayout({ children, params }: Props) {
  const [{ id }, profile] = await Promise.all([params, requireProfile()]);
  const property = await propertyForSheet(id);
  if (!property) {
    return (
      <div className="mx-auto w-full max-w-lk-settings px-5 py-6 md:px-10 md:py-10">
        <InlineAlert
          tone="danger"
          className="mt-6"
          action={
            <Button asChild variant="ghost" size="sm">
              <Link href={sheetHref(id)}>{fr.properties.sheet.retry}</Link>
            </Button>
          }
        >
          {fr.properties.sheet.loadError}
        </InlineAlert>
      </div>
    );
  }
  const [list, overview] = await Promise.all([
    sellerProperties(profile.id),
    propertySaleOverview(property),
  ]);
  const properties = list.ok ? list.data : [property];
  const progress = overview?.sale.progress ?? null;
  const heading = progress ? stepHeading(progress) : null;
  const step = progress ? currentStep(progress) : null;
  const counters = overview?.sale.counters ?? null;
  const listing = property.listing;
  const t = fr.sellerSpace.sale;
  const counts: Partial<Record<string, { count: number; label: string }>> = counters
    ? {
        contacts: { count: counters.unread, label: t.badges.contacts(counters.unread) },
        visites: { count: counters.visitsToCome, label: t.badges.visits(counters.visitsToCome) },
        offres: { count: counters.offersToAnswer, label: t.badges.offers(counters.offersToAnswer) },
      }
    : {};
  const sections: SaleNavItem[] = saleSections(property.id)
    // A sale over: no plan to change (as the header of the old cockpit).
    .filter((section) => section.key !== "formule" || dashboardMode(property) !== "sold")
    .map(({ key, ...section }) => ({
      ...section,
      count: counts[key]?.count,
      countLabel: counts[key]?.label,
    }));
  return (
    <SaleFrame
      property={{
        id: property.id,
        name: propertyName(property),
        photoSrc: property.coverPath ? photoUrl(property.coverPath) : null,
        figures: listing
          ? fr.saleDashboard.figures(
              formatPrice(listing.priceCents),
              listing.publishedAt ? formatDateShort(listing.publishedAt) : null,
            )
          : null,
        address: `${property.address.line} · ${property.address.postalCode} ${property.address.city}`,
        status: property.listingStatus ?? "draft",
      }}
      progress={
        heading && progress
          ? { ...heading, title: step?.title ?? "", plan: PLANS[progress.template] ?? "" }
          : null
      }
      choices={properties.map((item) => ({
        id: item.id,
        label: propertyName(item),
        href: sheetHref(item.id),
        status: item.listingStatus ?? "draft",
        current: item.id === property.id,
      }))}
      sections={sections}
      roles={profile.roles}
      profileId={profile.id}
      backHref={ROUTES.seller}
      newPropertyHref={ROUTES.newProperty}
    >
      {children}
    </SaleFrame>
  );
}
