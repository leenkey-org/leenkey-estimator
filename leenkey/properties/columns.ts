import { chargesMonthlyCents } from "./charges";
import { leaseState, type Characteristics, type PropertyFeature } from "@/lib/validations/property";

// The columns of properties that hold the characteristics of step 2, written
// by step 2 itself and by a creation from an analysis of value (L1-13b).

const FEATURE_COLUMNS = {
  balcony: "has_balcony",
  terrace: "has_terrace",
  garden: "has_garden",
  parking: "has_parking",
  cellar: "has_cellar",
  elevator: "has_elevator",
} as const satisfies Record<PropertyFeature, string>;

const cents = (euros: number | null) => (euros === null ? null : Math.round(euros * 100));

export function characteristicsColumns(value: Omit<Characteristics, "propertyId">) {
  const has = (feature: PropertyFeature) => value.features.includes(feature);
  return {
    type: value.type,
    surface_m2: value.surfaceM2,
    carrez_m2: value.carrezM2,
    rooms: value.rooms,
    bedrooms: value.bedrooms,
    floor: value.floor,
    floors_total: value.floorsTotal,
    build_year: value.buildYear,
    is_new_build: value.isNewBuild,
    dpe_class: value.dpe,
    ges_class: value.ges,
    heating: value.heating,
    orientation: value.orientation,
    coownership_dispute: value.coproDispute,
    // Entered per year, stored per month (DECISIONS.md 2026-12-20).
    charges_monthly_cents:
      value.chargesYearlyEuros === null ? null : chargesMonthlyCents(value.chargesYearlyEuros),
    property_tax_yearly_cents: cents(value.propertyTaxYearlyEuros),
    copro_lots: value.coproLots,
    is_coownership: value.coOwnership,
    dpe_exempt: value.dpeExempt,
    dpe_exemption_reason: value.dpeExemptionReason,
    dpe_date: value.dpeDate,
    energy_cost_min_cents: cents(value.energyCostMinEuros),
    energy_cost_max_cents: cents(value.energyCostMaxEuros),
    energy_price_year: value.energyPriceYear,
    dpe_number: value.dpeNumber,
    dpe_kind: value.dpeKind,
    energy_kwh_m2_year: value.energyKwhM2Year,
    ges_kg_m2_year: value.gesKgM2Year,
    occupancy: value.occupancy,
    residence_use: value.residenceUse,
    [FEATURE_COLUMNS.balcony]: has("balcony"),
    [FEATURE_COLUMNS.terrace]: has("terrace"),
    [FEATURE_COLUMNS.garden]: has("garden"),
    [FEATURE_COLUMNS.parking]: has("parking"),
    [FEATURE_COLUMNS.cellar]: has("cellar"),
    [FEATURE_COLUMNS.elevator]: has("elevator"),
  };
}

/**
 * The row of property_leases of a property sold rented (DECISIONS.md
 * 2026-12-05), written by step 2 after the property; null when there is
 * none to keep (not « Loué », or nothing typed): the lease is then removed.
 */
export function leaseColumns(value: Omit<Characteristics, "propertyId">) {
  if (leaseState(value) !== "complete") return null;
  const { leaseKind, leaseStart, rentMonthlyEuros, rentPayments } = value;
  if (
    leaseKind === null ||
    leaseStart === null ||
    rentMonthlyEuros === null ||
    rentPayments === null
  )
    return null;
  return {
    lease_kind: leaseKind,
    start_date: leaseStart,
    end_date: value.leaseEnd,
    rent_monthly_cents: Math.round(rentMonthlyEuros * 100),
    charges_monthly_cents: cents(value.leaseChargesMonthlyEuros),
    deposit_cents: cents(value.depositEuros),
    payments: rentPayments,
  };
}
