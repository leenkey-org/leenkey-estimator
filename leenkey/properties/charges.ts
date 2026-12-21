// The charges of a co-ownership (DECISIONS.md 2026-12-20). The seller gives
// the yearly amount of the share of the provisional budget, in whole euros,
// and a listing shows it per year with its monthly equivalent. The column
// stays properties.charges_monthly_cents (no migration): the yearly amount is
// stored as its twelfth, to the nearest cent, and read back as twelve times
// that month, to the nearest euro. Exact for any whole-euro yearly amount:
// the rounding of the month moves the year by 6 cents at most.
//
// Every conversion between the month and the year of these charges goes
// through this module: never « × 12 » nor « / 12 » elsewhere.

import { formatPrice } from "@/lib/format";
import { frListing } from "@/lib/i18n/sections/listing";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { listing: frListing } as const;

const t = fr.listing.facts;

/** What properties.charges_monthly_cents stores for a yearly amount in whole euros. */
export function chargesMonthlyCents(yearlyEuros: number): number {
  return Math.round((yearlyEuros * 100) / 12);
}

/** The yearly amount, in whole euros, of what properties.charges_monthly_cents stores. */
export function chargesYearlyEuros(monthlyCents: number): number {
  return Math.round((monthlyCents * 12) / 100);
}

/** Both amounts of the stored month, in cents: what a listing shows, the year first. */
export function chargesAmounts(monthlyCents: number): {
  yearlyCents: number;
  monthlyCents: number;
} {
  return { yearlyCents: chargesYearlyEuros(monthlyCents) * 100, monthlyCents };
}

/** « 1 800 € / an (soit 150 € / mois) »: the charges as a listing shows them. */
export function chargesValue(monthlyCents: number): string {
  const amounts = chargesAmounts(monthlyCents);
  return t.chargesValue(formatPrice(amounts.yearlyCents), formatPrice(amounts.monthlyCents));
}
