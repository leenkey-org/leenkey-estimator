import { formatDay, formatPrice } from "@/lib/format";
import { frListing } from "@/lib/i18n/sections/listing";
import {
  LEASE_KINDS,
  OCCUPANCY_OPTIONS,
  type LeaseKind,
  type Occupancy,
} from "@/lib/validations/property";

// Free or sold rented (DECISIONS.md 2026-12-05, avenant n° 2): what a buyer
// reads of it on the page of a published listing (public_listing_occupancy),
// the same on the seller's own page. Never the deposit, the payments of the
// rent nor the residence use. Pure: unit tested.

const t = frListing.facts;

export type ListingOccupancy = {
  status: Occupancy;
  leaseKind: LeaseKind | null;
  rentMonthlyCents: number | null;
  /** The next term of the lease (« 2027-08-31 »). */
  endDate: string | null;
};

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  values.find((candidate) => candidate === value) ?? null;

/** A row of public_listing_occupancy; null when the seller has not said. */
export function listingOccupancyOf(
  row: {
    occupancy: string | null;
    lease_kind: string | null;
    rent_monthly_cents: number | null;
    end_date: string | null;
  } | null,
): ListingOccupancy | null {
  const status = oneOf(OCCUPANCY_OPTIONS, row?.occupancy ?? null);
  if (!row || !status) return null;
  return status === "libre"
    ? { status, leaseKind: null, rentMonthlyCents: null, endDate: null }
    : {
        status,
        leaseKind: oneOf(LEASE_KINDS, row.lease_kind),
        rentMonthlyCents: row.rent_monthly_cents,
        endDate: row.end_date,
      };
}

/**
 * « Libre à la vente », or « Vendu loué · location meublée · loyer 780 € /
 * mois hors charges · échéance le 31 août 2027 » (what is known of the lease).
 */
export function occupancyValue(occupancy: ListingOccupancy): string {
  if (occupancy.status === "libre") return t.free;
  return [
    t.rented,
    occupancy.leaseKind ? t.leaseKinds[occupancy.leaseKind] : null,
    occupancy.rentMonthlyCents !== null
      ? t.rentValue(formatPrice(occupancy.rentMonthlyCents))
      : null,
    occupancy.endDate ? t.leaseEndValue(formatDay(occupancy.endDate)) : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");
}
