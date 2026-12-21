import "server-only";
import { chargesYearlyEuros } from "./charges";
import { cache } from "react";
import { requireProfile } from "@/core/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  HEATING_OPTIONS,
  LEASE_KINDS,
  OCCUPANCY_OPTIONS,
  ORIENTATION_OPTIONS,
  PROPERTY_FEATURES,
  RENT_PAYMENTS,
  RESIDENCE_USES,
  type Characteristics,
  type PropertyFeature,
} from "@/lib/validations/property";
import { DPE_CLASSES, PROPERTY_TYPES } from "@/lib/validations/search";
import type { Database } from "@/types/database";
import { openWithdrawal } from "@/leenkey/billing/withdrawal-open";
import { readPhotos, type SellerPhoto } from "./photos";

// Properties of the signed-in seller (L1-11), with their session: RLS only
// shows their own, not deleted.

type ListingStatus = Database["public"]["Enums"]["listing_status"];

export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: "unavailable" };

/** The listing of the property, created by step 3 (L1-13) with its price. */
export type SellerListing = {
  id: string;
  reference: string;
  /** Address of its public page, /annonce/{slug}. */
  slug: string;
  title: string;
  description: string;
  priceCents: number;
  status: ListingStatus;
  /** Why Leenkey refused it (rejected), until it is sent again. */
  rejectionReason: string | null;
  /** Why Leenkey suspended it (suspended), until the suspension is lifted. */
  suspensionReason: string | null;
  publishedAt: string | null;
  soldAt: string | null;
  /** Final price given when marked as sold, never public (SPEC-V2 section 4). */
  soldPriceCents: number | null;
};

/** The analysis of value the property comes from (estimator, L1-13). */
export type SellerEstimation = {
  valueCents: number;
  lowCents: number | null;
  highCents: number | null;
  /** When the analysis was made; null when it cannot be read. */
  madeAt: string | null;
};

export type SellerProperty = {
  id: string;
  address: { line: string; postalCode: string; city: string };
  /** Values of the form of step 2 (amounts in euros). */
  characteristics: Omit<Characteristics, "propertyId">;
  /**
   * The charges of the co-ownership as stored, per month: what computes on
   * the month reads it (the analysis of value); the form and the texts show
   * `characteristics.chargesYearlyEuros` (DECISIONS.md 2026-12-20).
   */
  chargesMonthlyCents: number | null;
  /** Exposure, not asked at step 2 (seed, V1 analysis): shown as on the listing. */
  orientation: string | null;
  listingStatus: ListingStatus | null;
  listing: SellerListing | null;
  estimation: SellerEstimation | null;
  /** When the analysis of value it was created from was made (L1-13b). */
  fromEstimation: string | null;
  /** Base of the files of the main photo (photo-files.ts), null without photos. */
  coverPath: string | null;
  createdAt: string;
};

const COLUMNS =
  "id, type, address_line, postal_code, city, orientation, surface_m2, carrez_m2, rooms, bedrooms, floor, floors_total, build_year, is_new_build, dpe_class, ges_class, heating, has_balcony, has_terrace, has_garden, has_parking, has_cellar, has_elevator, charges_monthly_cents, property_tax_yearly_cents, copro_lots, is_coownership, coownership_dispute, dpe_exempt, dpe_exemption_reason, dpe_date, energy_cost_min_cents, energy_cost_max_cents, energy_price_year, dpe_number, dpe_kind, energy_kwh_m2_year, ges_kg_m2_year, occupancy, residence_use, created_at, estimation_value_cents, estimation_low_cents, estimation_high_cents, estimation:estimations(created_at), listing:listings(id, reference, slug, title, description, price_cents, status, rejection_reason, suspension_reason, published_at, sold_at, sold_price_cents), photos(storage_path, is_cover), lease:property_leases(lease_kind, start_date, end_date, rent_monthly_cents, charges_monthly_cents, deposit_cents, payments)";

type Row = NonNullable<Awaited<ReturnType<typeof readOne>>["data"]>;

/** Typed by the select (types/database.ts): the row of one property. */
async function readOne(id: string, ownerId: string) {
  const supabase = await createClient();
  return supabase
    .from("properties")
    .select(COLUMNS)
    .eq("id", id)
    .eq("owner_id", ownerId)
    .is("deleted_at", null)
    .maybeSingle();
}

const FEATURE_COLUMNS: Record<PropertyFeature, keyof Row> = {
  balcony: "has_balcony",
  terrace: "has_terrace",
  garden: "has_garden",
  parking: "has_parking",
  cellar: "has_cellar",
  elevator: "has_elevator",
};

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  values.find((candidate) => candidate === value) ?? null;
const euros = (cents: number | null) => (cents === null ? null : cents / 100);

function toSellerProperty(row: Row): SellerProperty {
  const listing = Array.isArray(row.listing) ? row.listing[0] : row.listing;
  const estimation = Array.isArray(row.estimation) ? row.estimation[0] : row.estimation;
  // One lease per property at most (property_leases.property_id is unique).
  const lease = (Array.isArray(row.lease) ? row.lease[0] : row.lease) ?? null;
  return {
    id: row.id,
    address: { line: row.address_line, postalCode: row.postal_code, city: row.city },
    characteristics: {
      type: oneOf(PROPERTY_TYPES, row.type),
      surfaceM2: row.surface_m2 === null ? null : Number(row.surface_m2),
      carrezM2: row.carrez_m2 === null ? null : Number(row.carrez_m2),
      rooms: row.rooms,
      bedrooms: row.bedrooms,
      floor: row.floor,
      floorsTotal: row.floors_total,
      buildYear: row.build_year,
      isNewBuild: row.is_new_build,
      dpe: oneOf(DPE_CLASSES, row.dpe_class),
      ges: oneOf(DPE_CLASSES, row.ges_class),
      heating: oneOf(HEATING_OPTIONS, row.heating),
      orientation: oneOf(ORIENTATION_OPTIONS, row.orientation),
      coproDispute: row.coownership_dispute,
      features: PROPERTY_FEATURES.filter((feature) => row[FEATURE_COLUMNS[feature]] === true),
      chargesYearlyEuros:
        row.charges_monthly_cents === null ? null : chargesYearlyEuros(row.charges_monthly_cents),
      propertyTaxYearlyEuros: euros(row.property_tax_yearly_cents),
      coproLots: row.copro_lots,
      coOwnership: row.is_coownership,
      dpeExempt: row.dpe_exempt,
      dpeExemptionReason: row.dpe_exemption_reason,
      dpeDate: row.dpe_date,
      energyCostMinEuros: euros(row.energy_cost_min_cents),
      energyCostMaxEuros: euros(row.energy_cost_max_cents),
      energyPriceYear: row.energy_price_year,
      dpeNumber: row.dpe_number,
      dpeKind: row.dpe_kind === "tertiaire" ? "tertiaire" : "logement",
      energyKwhM2Year: row.energy_kwh_m2_year,
      gesKgM2Year: row.ges_kg_m2_year,
      occupancy: oneOf(OCCUPANCY_OPTIONS, row.occupancy),
      residenceUse: oneOf(RESIDENCE_USES, row.residence_use),
      leaseKind: oneOf(LEASE_KINDS, lease?.lease_kind ?? null),
      leaseStart: lease?.start_date ?? null,
      leaseEnd: lease?.end_date ?? null,
      rentMonthlyEuros: euros(lease?.rent_monthly_cents ?? null),
      leaseChargesMonthlyEuros: euros(lease?.charges_monthly_cents ?? null),
      depositEuros: euros(lease?.deposit_cents ?? null),
      rentPayments: oneOf(RENT_PAYMENTS, lease?.payments ?? null),
    },
    chargesMonthlyCents: row.charges_monthly_cents,
    orientation: row.orientation,
    listingStatus: listing?.status ?? null,
    listing: listing
      ? {
          id: listing.id,
          reference: listing.reference,
          title: listing.title,
          description: listing.description,
          slug: listing.slug,
          priceCents: Number(listing.price_cents),
          status: listing.status,
          rejectionReason: listing.rejection_reason,
          suspensionReason: listing.suspension_reason,
          publishedAt: listing.published_at,
          soldAt: listing.sold_at,
          soldPriceCents:
            listing.sold_price_cents === null ? null : Number(listing.sold_price_cents),
        }
      : null,
    // An analysis at 0 € (Q29, the château of the V1) gives no value to recall.
    estimation:
      row.estimation_value_cents === null || Number(row.estimation_value_cents) <= 0
        ? null
        : {
            valueCents: Number(row.estimation_value_cents),
            lowCents: row.estimation_low_cents === null ? null : Number(row.estimation_low_cents),
            highCents:
              row.estimation_high_cents === null ? null : Number(row.estimation_high_cents),
            madeAt: estimation?.created_at ?? null,
          },
    fromEstimation: estimation?.created_at ?? null,
    coverPath: row.photos.find((photo) => photo.is_cover)?.storage_path ?? null,
    createdAt: row.created_at,
  };
}

/** A property of the seller; null when unknown, deleted or someone else's. */
export const sellerProperty = cache(async function sellerProperty(
  id: string,
): Promise<QueryResult<SellerProperty | null>> {
  const profile = await requireProfile();
  try {
    const { data, error } = await readOne(id, profile.id);
    if (error) throw new Error(`properties: ${error.code} ${error.message}`);
    return { ok: true, data: data ? toSellerProperty(data) : null };
  } catch (error) {
    console.error("[properties] read failed", {
      user_id: profile.id,
      entity_id: id,
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, error: "unavailable" };
  }
});

/** The properties of the seller, the most recent first (the seller home). */
export async function sellerProperties(profileId: string): Promise<QueryResult<SellerProperty[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("properties")
      .select(COLUMNS)
      .eq("owner_id", profileId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(`properties: ${error.code} ${error.message}`);
    return { ok: true, data: data.map(toSellerProperty) };
  } catch (error) {
    console.error("[properties] list failed", {
      user_id: profileId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, error: "unavailable" };
  }
}

/** The photos of a property of the seller (step 2), in their order. */
export async function sellerPhotos(propertyId: string): Promise<QueryResult<SellerPhoto[]>> {
  await requireProfile();
  return readPhotos(await createClient(), propertyId);
}

/** What the page of a property says about deleting its listing (DECISIONS.md 2026-11-22). */
export type ListingDeletionFacts = {
  /** A paid plan in force on the property: deleting does not refund it. */
  paidPlan: boolean;
  /**
   * A paid plan still inside its withdrawal period, not renounced (L1-40):
   * the deletion waits (DECISIONS.md 2026-11-22); its last day.
   */
  withdrawalUntil: Date | null;
  /**
   * The request of the team to bring the listing into line, while it stands
   * and the listing has not changed since (then the team reads it again).
   */
  compliance: { reason: string; dueAt: string } | null;
};

/**
 * The request to bring the listing into line and the paid plan of a property
 * of the seller; null when they could not be read (the page then says
 * nothing of them).
 */
export async function listingDeletionFacts(
  propertyId: string,
  listingId: string,
): Promise<ListingDeletionFacts | null> {
  const profile = await requireProfile();
  try {
    const supabase = await createClient();
    const [listing, changed, subscription, withdrawal] = await Promise.all([
      supabase
        .from("listings")
        .select("compliance_reason, compliance_due_at")
        .eq("id", listingId)
        .maybeSingle(),
      supabase.rpc("listing_compliance_changed", { p_listing_id: listingId }),
      supabase
        .from("subscriptions")
        .select("id")
        .eq("property_id", propertyId)
        .is("refunded_at", null)
        // A plan renounced is no longer in force (DECISIONS.md 2026-11-26).
        .is("withdrawal_requested_at", null)
        .gt("amount_paid_cents", 0)
        .gt("ends_at", new Date().toISOString())
        .limit(1),
      openWithdrawal(supabase, propertyId),
    ]);
    if (listing.error) throw new Error(`listings: ${listing.error.code}`);
    if (changed.error) throw new Error(`listing_compliance_changed: ${changed.error.code}`);
    if (subscription.error) throw new Error(`subscriptions: ${subscription.error.code}`);
    const reason = listing.data?.compliance_reason ?? null;
    const dueAt = listing.data?.compliance_due_at ?? null;
    return {
      paidPlan: subscription.data.length > 0,
      withdrawalUntil: withdrawal?.lastDay ?? null,
      compliance: reason && dueAt && changed.data !== true ? { reason, dueAt } : null,
    };
  } catch (error) {
    console.error("[properties] deletion facts read failed", {
      user_id: profile.id,
      entity_id: propertyId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}
