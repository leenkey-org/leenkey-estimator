import type { ReactNode } from "react";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListingStatusPanel } from "@/leenkey/properties/components/property-sheet";
import { propertyForSheet } from "@/leenkey/properties/load";
import { listingDeletionFacts } from "@/leenkey/properties/queries";
import { sheetHref } from "@/leenkey/properties/sheet";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { sellerSpace: frSellerSpace } as const;

const t = fr.sellerSpace.sale.listingTabs;

type Props = { children: ReactNode; params: Promise<{ id: string }> };

// « Annonce et photos », one section of « Ma vente » (DECISIONS.md
// 2026-12-08, answer 2 of the notes): the two screens of the page of the
// property (L1-14, /annonce and /photos) as its two sub-tabs, under the
// status of the listing and the actions it allows (pause, sold, delete…),
// which were at the top of the page of the property.
export default async function ListingSectionLayout({ children, params }: Props) {
  const { id } = await params;
  const property = await propertyForSheet(id);
  if (!property) return children;
  const deletion = property.listing
    ? await listingDeletionFacts(property.id, property.listing.id)
    : null;
  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-lk-h2 font-bold text-wide text-lk-ink">{t.label}</h2>
      <ListingStatusPanel property={property} deletion={deletion} />
      <LinkTabs
        label={t.label}
        tabs={[
          { href: sheetHref(property.id, "annonce"), label: t.listing },
          { href: sheetHref(property.id, "photos"), label: t.photos },
        ]}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
