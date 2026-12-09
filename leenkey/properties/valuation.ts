import { formatDate, formatPrice } from "@/lib/format";
import { frProperties } from "@/lib/i18n/sections/properties";
import type { Valuation } from "./components/price-step";
import type { SellerEstimation } from "./queries";
import { sheetHref } from "./sheet";
import type { Database } from "@/types/database";

type ListingStatus = Database["public"]["Enums"]["listing_status"];

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties } as const;

const t = fr.properties.price;

/**
 * The reminder of the analysis of value of the property, by its price (step
 * 3, and its change once the listing is sent: L1-13, L1-14b); null without
 * an analysis.
 */
export function valuationOf(estimation: SellerEstimation | null): Valuation | null {
  if (!estimation) return null;
  const range = (cents: number | null) => (cents === null ? null : formatPrice(cents));
  return {
    title: t.valuation(estimation.madeAt ? formatDate(estimation.madeAt) : null),
    text: t.valuationValue(
      formatPrice(estimation.valueCents),
      range(estimation.lowCents),
      range(estimation.highCents),
    ),
    valueCents: estimation.valueCents,
  };
}

// « Mon avis de valeur » on the page of the property (DECISIONS.md
// 2026-12-02, avenant n° 2): the analysis made again from what the property
// already says, by the wizard of the estimator.

/** The page of the wizard for this property. */
export const valuationHref = (propertyId: string) => `/vendeur/biens/${propertyId}/valorisation`;

/** Where its result leads back: the section on the page of the property. */
export const valuationBackHref = (propertyId: string) =>
  `${sheetHref(propertyId, "infos")}#valorisation`;

/**
 * A suspended listing is read only for its seller (the analysis could not
 * be attached), a sold one has no use for it.
 */
export function canValue(status: ListingStatus | null): boolean {
  return status !== "suspended" && status !== "sold";
}
