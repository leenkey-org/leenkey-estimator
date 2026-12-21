import { describe, expect, it } from "vitest";
import {
  chargesAmounts,
  chargesMonthlyCents,
  chargesValue,
  chargesYearlyEuros,
} from "@/leenkey/properties/charges";
import { characteristicsColumns } from "@/leenkey/properties/columns";
import { estimatorAnswersFromProperty } from "@/leenkey/estimator/from-property";
import { CHARGES_YEARLY_MAX_EUROS, type Characteristics } from "@/lib/validations/property";

// DECISIONS.md 2026-12-20: the charges of a co-ownership are entered and
// shown per year, stored per month (properties.charges_monthly_cents).

const filled: Omit<Characteristics, "propertyId"> = {
  type: "appartement",
  surfaceM2: 68,
  carrezM2: 66.4,
  rooms: 3,
  bedrooms: 2,
  floor: 2,
  floorsTotal: 4,
  buildYear: 1995,
  isNewBuild: false,
  dpe: "D",
  ges: "C",
  heating: "Collectif gaz",
  orientation: null,
  features: [],
  coOwnership: true,
  chargesYearlyEuros: null,
  propertyTaxYearlyEuros: null,
  coproLots: null,
  coproDispute: null,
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
  occupancy: null,
  residenceUse: null,
  leaseKind: null,
  leaseStart: null,
  leaseEnd: null,
  rentMonthlyEuros: null,
  leaseChargesMonthlyEuros: null,
  depositEuros: null,
  rentPayments: null,
};

describe("charges of a co-ownership: the year entered, the month stored", () => {
  it("stores the twelfth of the year, to the nearest cent", () => {
    expect(chargesMonthlyCents(1_800)).toBe(15_000);
    expect(chargesMonthlyCents(1_000)).toBe(8_333);
    expect(chargesMonthlyCents(2_000)).toBe(16_667);
    expect(chargesMonthlyCents(0)).toBe(0);
  });

  it("reads the year back from the month, in whole euros", () => {
    expect(chargesYearlyEuros(15_000)).toBe(1_800);
    expect(chargesYearlyEuros(8_333)).toBe(1_000);
    expect(chargesYearlyEuros(16_667)).toBe(2_000);
    // A month entered before the change, with cents.
    expect(chargesYearlyEuros(18_050)).toBe(2_166);
  });

  it("gives back every whole-euro yearly amount, from 0 to 200 000 €", () => {
    for (let yearly = 0; yearly <= 200_000; yearly += 1) {
      const stored = chargesMonthlyCents(yearly);
      if (!Number.isInteger(stored) || chargesYearlyEuros(stored) !== yearly) {
        throw new Error(`${yearly} € a year is stored as ${stored} cents a month`);
      }
    }
  });

  it("gives back the largest amounts too, up to the maximum of the field", () => {
    for (
      let yearly = CHARGES_YEARLY_MAX_EUROS - 5_000;
      yearly <= CHARGES_YEARLY_MAX_EUROS;
      yearly += 1
    ) {
      expect(chargesYearlyEuros(chargesMonthlyCents(yearly))).toBe(yearly);
    }
    expect(chargesMonthlyCents(CHARGES_YEARLY_MAX_EUROS)).toBe(10_000_000);
  });

  it("stores the same month again when a year read back is saved unchanged", () => {
    // A seller who opens the form and saves it changes nothing, whatever was stored by a yearly amount.
    for (let yearly = 0; yearly <= 50_000; yearly += 7) {
      const stored = chargesMonthlyCents(yearly);
      expect(chargesMonthlyCents(chargesYearlyEuros(stored))).toBe(stored);
    }
  });

  it("words them as a listing does: the year, then the monthly equivalent", () => {
    const plain = (value: string) => value.replace(/[\u00A0\u202F]/g, " ");
    expect(plain(chargesValue(15_000))).toBe("1 800 € / an (soit 150 € / mois)");
    // A year that is not twelve whole months: the month to the nearest euro.
    expect(plain(chargesValue(8_333))).toBe("1 000 € / an (soit 83 € / mois)");
    // Charges entered per month before the change keep their month.
    expect(plain(chargesValue(21_000))).toBe("2 520 € / an (soit 210 € / mois)");
  });

  it("the form stores the month of the year typed, and the estimator reads the month stored", () => {
    expect(characteristicsColumns({ ...filled, chargesYearlyEuros: 1_800 })).toMatchObject({
      charges_monthly_cents: 15_000,
    });
    expect(characteristicsColumns({ ...filled, chargesYearlyEuros: 1_000 })).toMatchObject({
      charges_monthly_cents: 8_333,
    });
    expect(characteristicsColumns({ ...filled, chargesYearlyEuros: null })).toMatchObject({
      charges_monthly_cents: null,
    });
    // A month entered before the change (100,37 €) reaches the estimator unchanged.
    const answers = estimatorAnswersFromProperty(
      {
        address: { line: "12 rue des Lilas", postalCode: "91600", city: "Savigny-sur-Orge" },
        characteristics: { ...filled, chargesYearlyEuros: chargesYearlyEuros(10_037) },
        chargesMonthlyCents: 10_037,
      },
      { firstName: null, lastName: null, email: null, phone: null },
    );
    expect(answers.charges_copro).toBe(100.37);
  });

  it("gives both amounts of a listing, the year first", () => {
    expect(chargesAmounts(15_000)).toEqual({ yearlyCents: 180_000, monthlyCents: 15_000 });
    expect(chargesAmounts(8_333)).toEqual({ yearlyCents: 100_000, monthlyCents: 8_333 });
  });
});
