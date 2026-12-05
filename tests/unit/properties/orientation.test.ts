import { describe, expect, it } from "vitest";
import { characteristicsColumns } from "@/leenkey/properties/columns";
import { characteristicsSchema, forType, ORIENTATION_OPTIONS } from "@/lib/validations/property";

// « Exposition » (correction of 2026-12-02): shown on the listing, now asked
// in step 2 and saved in properties.orientation; land has none.

const base = {
  propertyId: "00000000-0000-4000-8000-000000000001",
  type: "appartement",
  surfaceM2: 68,
  carrezM2: 66,
  rooms: 3,
  bedrooms: 2,
  floor: 2,
  floorsTotal: 4,
  buildYear: 1972,
  isNewBuild: false,
  dpe: "D",
  ges: "D",
  heating: "Collectif gaz",
  orientation: "Sud-ouest",
  features: [],
  coOwnership: true,
  chargesMonthlyEuros: 210,
  propertyTaxYearlyEuros: 1150,
  coproLots: 48,
  coproDispute: null,
  occupancy: null,
  residenceUse: null,
  leaseKind: null,
  leaseStart: null,
  leaseEnd: null,
  rentMonthlyEuros: null,
  leaseChargesMonthlyEuros: null,
  depositEuros: null,
  rentPayments: null,
  dpeExempt: false,
  dpeExemptionReason: null,
  dpeDate: null,
  energyCostMinEuros: null,
  energyCostMaxEuros: null,
  energyPriceYear: null,
  dpeNumber: null,
  dpeKind: "logement",
  energyKwhM2Year: null,
  gesKgM2Year: null,
};

describe("exposition of a property", () => {
  it("offers the values the seed and the listing use", () => {
    expect(ORIENTATION_OPTIONS).toContain("Sud");
    expect(ORIENTATION_OPTIONS).toContain("Sud-ouest");
    expect(ORIENTATION_OPTIONS).toContain("Est-ouest");
  });

  it("is saved in properties.orientation", () => {
    const parsed = characteristicsSchema.parse(base);
    expect(characteristicsColumns(parsed).orientation).toBe("Sud-ouest");
  });

  it("refuses a value outside the list", () => {
    expect(characteristicsSchema.safeParse({ ...base, orientation: "Plein sud" }).success).toBe(
      false,
    );
  });

  it("is dropped for land", () => {
    const parsed = characteristicsSchema.parse(base);
    expect(forType({ ...parsed, type: "terrain" }).orientation).toBeNull();
  });
});
