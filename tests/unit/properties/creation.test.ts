import { describe, expect, it } from "vitest";
import {
  addressSearchUrl,
  readAddresses,
  sameAddressLabel,
  searchFixtures,
} from "@/core/geo/address-search";
import {
  addressLabel,
  creationStep,
  inCreation,
  suggestedTitle,
} from "@/leenkey/properties/creation";
import {
  addressChoiceSchema,
  addressQuerySchema,
  asksCoOwnership,
  CO_OWNERSHIP_FIELDS,
  characteristicsIntentSchema,
  characteristicsSchema,
  dpeIssue,
  dpeOutdated,
  forType,
  missingCharacteristics,
  parisToday,
  parseFrenchNumber,
  storableAddress,
  type Characteristics,
  type DpeRules,
} from "@/lib/validations/property";

// L1-11: creation of a property, steps 1 (address) and 2 (characteristics).

const propertyId = "623efc8b-97d4-4902-ac43-406417498893";

const empty: Characteristics = {
  propertyId,
  type: null,
  surfaceM2: null,
  carrezM2: null,
  rooms: null,
  bedrooms: null,
  floor: null,
  floorsTotal: null,
  buildYear: null,
  isNewBuild: false,
  dpe: null,
  ges: null,
  heating: null,
  orientation: null,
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
  features: [],
  coOwnership: false,
  chargesYearlyEuros: null,
  propertyTaxYearlyEuros: null,
  coproLots: null,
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

describe("parseFrenchNumber", () => {
  it("reads the numbers as they are typed in French", () => {
    expect(parseFrenchNumber("68")).toBe(68);
    expect(parseFrenchNumber("68,5")).toBe(68.5);
    expect(parseFrenchNumber(" 1 250 ")).toBe(1250);
    expect(parseFrenchNumber("1\u202F250")).toBe(1250);
    expect(parseFrenchNumber("1\u00A0250")).toBe(1250);
    expect(parseFrenchNumber("-1")).toBe(-1);
  });

  it("gives null for an empty field and NaN for anything else", () => {
    expect(parseFrenchNumber("")).toBeNull();
    expect(parseFrenchNumber("  ")).toBeNull();
    for (const text of ["abc", "68 m²", "1,2,3", "6e2"]) {
      expect(parseFrenchNumber(text), text).toBeNaN();
    }
  });
});

describe("characteristicsSchema", () => {
  it("saves a draft with nothing filled in, then a complete property", () => {
    expect(characteristicsSchema.parse(empty)).toEqual(empty);
    const complete = {
      ...empty,
      type: "appartement" as const,
      surfaceM2: 68.5,
      carrezM2: 66,
      rooms: 3,
      bedrooms: 2,
      floor: 3,
      floorsTotal: 5,
      dpe: "C" as const,
      heating: "Individuel gaz" as const,
      orientation: null,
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
      features: ["balcony" as const, "elevator" as const],
      coOwnership: true,
      chargesYearlyEuros: 2160,
    };
    expect(characteristicsSchema.parse(complete)).toEqual(complete);
    expect(missingCharacteristics(complete)).toEqual([]);
  });

  it("names what a listing still needs", () => {
    expect(missingCharacteristics(empty)).toEqual(["type", "surfaceM2", "rooms"]);
    expect(missingCharacteristics({ type: "terrain", surfaceM2: 500, rooms: 0 })).toEqual([]);
  });

  it("refuses impossible values, with the field", () => {
    const cases: [Partial<Characteristics>, string, string][] = [
      [{ surfaceM2: 0 }, "surfaceM2", "too_small"],
      [{ rooms: 2.5 }, "rooms", "invalid_type"],
      [{ floor: -6 }, "floor", "too_small"],
      [{ buildYear: 3000 }, "buildYear", "too_big"],
      [{ surfaceM2: 50, carrezM2: 60 }, "carrezM2", "custom"],
      [{ rooms: 2, bedrooms: 3 }, "bedrooms", "custom"],
      [{ floor: 6, floorsTotal: 5 }, "floor", "custom"],
    ];
    for (const [values, field, code] of cases) {
      const result = characteristicsSchema.safeParse({ ...empty, ...values });
      expect(result.success, JSON.stringify(values)).toBe(false);
      const issue = result.error?.issues.find((candidate) => candidate.path[0] === field);
      expect(issue?.code, JSON.stringify(values)).toBe(code);
    }
  });

  it("asks a home for one room at least, not land nor another property", () => {
    const rooms = (type: Characteristics["type"], value: number) =>
      characteristicsSchema.safeParse({ ...empty, type, rooms: value });
    for (const type of ["appartement", "maison"] as const) {
      const result = rooms(type, 0);
      expect(result.success, type).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({
        path: ["rooms"],
        message: "roomsAtLeastOne",
      });
      expect(rooms(type, 1).success, type).toBe(true);
    }
    expect(rooms("autre", 0).success).toBe(true);
    expect(rooms("terrain", 0).success).toBe(true);
  });

  it("takes amounts in euros with cents at most", () => {
    const amount = (propertyTaxYearlyEuros: number) =>
      characteristicsSchema.safeParse({ ...empty, propertyTaxYearlyEuros });
    expect(amount(120.5).success).toBe(true);
    expect(amount(0.07).success).toBe(true);
    expect(amount(1234.56).success).toBe(true);
    const result = amount(120.505);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["propertyTaxYearlyEuros"],
      message: "cents",
    });
    expect(amount(-1).success).toBe(false);
  });

  // DECISIONS.md 2026-12-20: the charges of a co-ownership, per year.
  it("takes the yearly charges of a co-ownership in whole euros only", () => {
    const charges = (chargesYearlyEuros: number) =>
      characteristicsSchema.safeParse({ ...empty, chargesYearlyEuros });
    expect(charges(1800).success).toBe(true);
    expect(charges(0).success).toBe(true);
    expect(charges(1_200_000).success).toBe(true);
    const cents = charges(1800.5);
    expect(cents.success).toBe(false);
    expect(cents.error?.issues[0]).toMatchObject({
      path: ["chargesYearlyEuros"],
      message: "wholeEuros",
    });
    expect(charges(-1).success).toBe(false);
    expect(charges(1_200_001).success).toBe(false);
  });

  it("knows the intents of a save of the step", () => {
    expect(characteristicsIntentSchema.safeParse("save").success).toBe(true);
    expect(characteristicsIntentSchema.safeParse("next").success).toBe(true);
    expect(characteristicsIntentSchema.safeParse("publish").success).toBe(false);
  });

  it("only knows the values of the lists", () => {
    for (const values of [
      { type: "chateau" },
      { dpe: "H" },
      { heating: "Charbon" },
      { features: ["piscine"] },
      { propertyId: "LK-0001" },
    ]) {
      expect(characteristicsSchema.safeParse({ ...empty, ...values }).success).toBe(false);
    }
  });
});

describe("fields of a type", () => {
  const filled: Characteristics = {
    ...empty,
    surfaceM2: 120,
    carrezM2: 110,
    rooms: 5,
    bedrooms: 3,
    floor: 2,
    floorsTotal: 2,
    buildYear: 1975,
    dpe: "D",
    ges: "E",
    heating: "Individuel gaz",
    orientation: null,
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
    features: ["garden", "elevator", "parking"],
    chargesYearlyEuros: 480,
    propertyTaxYearlyEuros: 1500,
    coproLots: 12,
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

  it("keeps the levels, lots, charges and Carrez surface of a house in a co-ownership, not its floor nor lift", () => {
    for (const type of ["maison", "autre"] as const) {
      expect(forType({ ...filled, type, coOwnership: true }), type).toEqual({
        ...filled,
        type,
        coOwnership: true,
        floor: null,
        features: ["garden", "parking"],
      });
    }
  });

  // DECISIONS.md 2026-11-26: « Ce bien est-il en copropriété ? », « Non ».
  it("keeps neither charges, nor lots, nor Carrez surface outside a co-ownership; the tax stays", () => {
    for (const type of ["maison", "autre"] as const) {
      expect(forType({ ...filled, type, coOwnership: false }), type).toEqual({
        ...filled,
        type,
        coOwnership: false,
        floor: null,
        features: ["garden", "parking"],
        carrezM2: null,
        chargesYearlyEuros: null,
        coproLots: null,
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
        propertyTaxYearlyEuros: 1500,
      });
    }
    expect(CO_OWNERSHIP_FIELDS).toEqual([
      "carrezM2",
      "chargesYearlyEuros",
      "coproLots",
      "coproDispute",
    ]);
  });

  it("a flat is always in a co-ownership, land never, whatever is sent", () => {
    expect(forType({ ...filled, type: "appartement", coOwnership: false })).toMatchObject({
      coOwnership: true,
      carrezM2: 110,
      chargesYearlyEuros: 480,
      coproLots: 12,
    });
    expect(forType({ ...filled, type: "terrain", coOwnership: true }).coOwnership).toBe(false);
    expect(
      [null, "appartement", "maison", "terrain", "autre"].map((type) =>
        asksCoOwnership(type as Characteristics["type"]),
      ),
    ).toEqual([false, false, true, false, true]);
  });

  it("the schema asks for the answer, and a Carrez surface above the living one never stops a house outside a co-ownership", () => {
    const { coOwnership: _answer, ...without } = { ...empty, type: "maison" as const };
    expect(characteristicsSchema.safeParse(without).success).toBe(false);
    const house = { ...empty, type: "maison" as const, surfaceM2: 90, carrezM2: 120, rooms: 4 };
    expect(characteristicsSchema.parse(house)).toEqual({ ...house, carrezM2: null });
    expect(characteristicsSchema.safeParse({ ...house, coOwnership: true }).success).toBe(false);
  });

  it("keeps the surface and the tax of land, with 0 rooms", () => {
    expect(forType({ ...filled, type: "terrain" })).toEqual({
      ...empty,
      type: "terrain",
      surfaceM2: 120,
      rooms: 0,
      propertyTaxYearlyEuros: 1500,
    });
  });

  it("changes nothing for a flat or an unknown type", () => {
    expect(forType({ ...filled, type: "appartement" })).toEqual({
      ...filled,
      type: "appartement",
      coOwnership: true,
    });
    // Before a type is chosen, nothing typed is dropped.
    expect(forType(filled)).toEqual(filled);
  });

  it("is applied by the schema before its checks: a hidden field never stops the form", () => {
    const house = { ...empty, type: "maison" as const, rooms: 4, floor: 6, floorsTotal: 2 };
    expect(characteristicsSchema.parse(house)).toEqual({ ...house, floor: null });
    expect(
      characteristicsSchema.parse({ ...empty, type: "terrain", surfaceM2: 800, bedrooms: 3 }),
    ).toEqual({ ...empty, type: "terrain", surfaceM2: 800, rooms: 0 });
  });
});

describe("DPE (L1-65, L1-66)", () => {
  const today = "2026-11-09";
  // As dpe_rules holds them on 2026-11-10 (answers of Cédric to Q77).
  const rules: DpeRules = {
    logement: {
      validFrom: "2021-07-01",
      validityYears: 10,
      costsRequired: true,
      figuresRequired: true,
      excessiveClasses: ["F", "G"],
      figuresPublic: false,
    },
    tertiaire: {
      validFrom: null,
      validityYears: 10,
      costsRequired: false,
      figuresRequired: false,
      excessiveClasses: [],
      figuresPublic: false,
    },
  };
  const home = rules.logement!;
  const dpe: Characteristics = {
    ...empty,
    type: "appartement",
    coOwnership: true,
    surfaceM2: 68,
    rooms: 3,
    dpe: "D",
    ges: "C",
    dpeDate: "2024-03-12",
    energyCostMinEuros: 980,
    energyCostMaxEuros: 1330,
    energyPriceYear: 2023,
    dpeNumber: "2491E0000001A",
    energyKwhM2Year: 215,
    gesKgM2Year: 40,
  };

  it("asks a home for its number, classes, date, figures, cost range and year of the prices", () => {
    expect(dpeIssue(dpe, rules, today)).toBeNull();
    for (const field of [
      "dpe",
      "ges",
      "dpeDate",
      "dpeNumber",
      "energyKwhM2Year",
      "gesKgM2Year",
      "energyCostMinEuros",
      "energyCostMaxEuros",
      "energyPriceYear",
    ] as const) {
      expect(dpeIssue({ ...dpe, [field]: null }, rules, today), field).toBe("dpe_missing");
    }
  });

  it("refuses a DPE made before 1 July 2021, 10 years ago or more, or after today", () => {
    expect(dpeIssue({ ...dpe, dpeDate: "2021-06-30" }, rules, today)).toBe("dpe_outdated");
    expect(dpeIssue({ ...dpe, dpeDate: "2021-07-01" }, rules, today)).toBeNull();
    expect(dpeIssue({ ...dpe, dpeDate: "2026-11-10" }, rules, today)).toBe("dpe_outdated");
    expect(dpeOutdated("2026-11-09", home, today)).toBe(false);
    // From 2031, 10 years: as today - interval '10 years' in SQL.
    expect(dpeOutdated("2021-11-09", home, "2031-11-09")).toBe(true);
    expect(dpeOutdated("2021-11-10", home, "2031-11-09")).toBe(false);
  });

  it("asks business premises for less: no cost range, the figures recommended, no day of 2021", () => {
    const premises: Characteristics = {
      ...empty,
      type: "autre",
      surfaceM2: 120,
      rooms: 0,
      dpeKind: "tertiaire",
      dpe: "F",
      ges: "E",
      dpeDate: "2020-03-02",
      dpeNumber: "2091T0000003C",
    };
    expect(dpeIssue(premises, rules, today)).toBeNull();
    expect(dpeIssue({ ...premises, dpeNumber: null }, rules, today)).toBe("dpe_missing");
    expect(dpeIssue({ ...premises, dpeDate: "2016-11-09" }, rules, today)).toBe("dpe_outdated");
    // Only another property may be business premises; their DPE has no cost range.
    expect(forType({ ...dpe, dpeKind: "tertiaire" }).dpeKind).toBe("logement");
    expect(
      forType({
        ...premises,
        energyCostMinEuros: 900,
        energyCostMaxEuros: 1200,
        energyPriceYear: 2023,
      }),
    ).toEqual(premises);
  });

  it("follows the rules of the base: what they change applies without the code", () => {
    const later: DpeRules = { ...rules, logement: { ...home, validFrom: "2027-01-01" } };
    expect(dpeIssue(dpe, later, today)).toBe("dpe_outdated");
    const lighter: DpeRules = { ...rules, logement: { ...home, figuresRequired: false } };
    expect(dpeIssue({ ...dpe, energyKwhM2Year: null }, lighter, today)).toBeNull();
    // A kind without a rule is never sent.
    expect(dpeIssue(dpe, { tertiaire: rules.tertiaire }, today)).toBe("dpe_missing");
  });

  it("asks for nothing on land, a motive for an exemption", () => {
    expect(dpeIssue({ ...empty, type: "terrain" }, rules, today)).toBeNull();
    expect(dpeIssue({ ...empty, type: null }, rules, today)).toBeNull();
    expect(dpeIssue({ ...empty, type: "maison", dpeExempt: true }, rules, today)).toBe(
      "exemption_reason",
    );
    expect(
      dpeIssue(
        { ...empty, type: "maison", dpeExempt: true, dpeExemptionReason: "Lieu de culte" },
        rules,
        today,
      ),
    ).toBeNull();
  });

  it("keeps no DPE for an exempt property, no motive for one with a DPE, none for land", () => {
    expect(forType({ ...dpe, dpeExempt: true, dpeExemptionReason: "Lieu de culte" })).toEqual({
      ...dpe,
      dpe: null,
      ges: null,
      dpeDate: null,
      energyCostMinEuros: null,
      energyCostMaxEuros: null,
      energyPriceYear: null,
      dpeNumber: null,
      dpeKind: "logement",
      energyKwhM2Year: null,
      gesKgM2Year: null,
      dpeExempt: true,
      dpeExemptionReason: "Lieu de culte",
    });
    expect(forType({ ...dpe, dpeExemptionReason: "Lieu de culte" })).toEqual(dpe);
    expect(
      forType({ ...dpe, type: "terrain", dpeExempt: true, dpeExemptionReason: "x" }),
    ).toMatchObject({
      dpeExempt: false,
      dpeExemptionReason: null,
      dpe: null,
      dpeDate: null,
    });
  });

  it("checks the range, a date of the calendar, never in the future, a motive of 3 characters", () => {
    expect(characteristicsSchema.safeParse(dpe).success).toBe(true);
    const issues = (values: Partial<Characteristics>) =>
      characteristicsSchema
        .safeParse({ ...dpe, ...values })
        .error?.issues.map((issue) => [issue.path[0], issue.message]);
    expect(issues({ energyCostMinEuros: 1500 })).toEqual([["energyCostMaxEuros", "costRange"]]);
    expect(issues({ dpeDate: "2999-01-01" })).toEqual([["dpeDate", "dateFuture"]]);
    expect(issues({ dpeDate: "2024-02-30" })).toEqual([["dpeDate", "date"]]);
    expect(issues({ dpeExempt: true, dpeExemptionReason: " x " })).toEqual([
      ["dpeExemptionReason", "reasonLength"],
    ]);
    expect(issues({ energyCostMinEuros: 980.5 })).toEqual([["energyCostMinEuros", "wholeEuros"]]);
    // Its fifth character says its kind: T, business premises.
    expect(issues({ dpeNumber: "2091T0000003C" })).toEqual([["dpeNumber", "dpeNumberPremises"]]);
    expect(
      characteristicsSchema
        .safeParse({ ...dpe, type: "autre", rooms: 0, dpeKind: "tertiaire" })
        .error?.issues.map((issue) => [issue.path[0], issue.message]),
    ).toEqual([["dpeNumber", "dpeNumberHome"]]);
    // The number of ADEME: 13 characters, read whatever its case.
    expect(issues({ dpeNumber: "2491E12345" })).toEqual([["dpeNumber", "dpeNumber"]]);
    expect(characteristicsSchema.parse({ ...dpe, dpeNumber: " 2491e0000001a " }).dpeNumber).toBe(
      "2491E0000001A",
    );
    expect(issues({ energyPriceYear: 2014 })?.[0]?.[0]).toBe("energyPriceYear");
  });

  it("dates today in Paris", () => {
    expect(parisToday(new Date("2026-11-09T23:30:00Z"))).toBe("2026-11-10");
    expect(parisToday(new Date("2026-11-09T12:00:00Z"))).toBe("2026-11-09");
  });
});

describe("steps of the creation", () => {
  it("changes a property until its listing is sent, and again once rejected", () => {
    expect(inCreation(null)).toBe(true);
    expect(inCreation("draft")).toBe(true);
    expect(inCreation("rejected")).toBe(true);
    for (const status of ["pending", "published", "paused", "suspended", "sold"] as const) {
      expect(inCreation(status), status).toBe(false);
    }
  });

  it("resumes a draft at the step after the last one filled", () => {
    expect(creationStep(empty)).toBe("caracteristiques");
    expect(creationStep({ type: "appartement", surfaceM2: 48, rooms: null })).toBe(
      "caracteristiques",
    );
    expect(creationStep({ type: "appartement", surfaceM2: 48, rooms: 2 })).toBe("prix");
    expect(creationStep({ type: "terrain", surfaceM2: 800, rooms: 0 })).toBe("prix");
    // Step 3 saved with its price: the preview once the description is written.
    const flat = { type: "appartement", surfaceM2: 48, rooms: 2 } as const;
    expect(creationStep(flat, { description: "  " })).toBe("prix");
    expect(creationStep(flat, { description: "Lumineux." })).toBe("apercu");
    expect(creationStep({ ...flat, rooms: null }, { description: "Lumineux." })).toBe(
      "caracteristiques",
    );
  });

  it("proposes a title from the type, the rooms, the surface and the town", () => {
    expect(
      suggestedTitle({ type: "appartement", rooms: 3, surfaceM2: 68 }, "Savigny-sur-Orge"),
    ).toBe("Appartement 3 pièces 68 m² · Savigny-sur-Orge");
    expect(suggestedTitle({ type: "maison", rooms: 1, surfaceM2: 32.5 }, "Grigny")).toBe(
      "Maison 1 pièce 32,5 m² · Grigny",
    );
    // Plain spaces, a thousands separator too: the back office searches the title as typed.
    expect(suggestedTitle({ type: "terrain", rooms: 0, surfaceM2: 1250 }, "Morangis")).toBe(
      "Terrain 1 250 m² · Morangis",
    );
    expect(suggestedTitle({ type: "autre", rooms: 2, surfaceM2: 90 }, "Juvisy-sur-Orge")).toBe(
      "Bien 90 m² · Juvisy-sur-Orge",
    );
    expect(suggestedTitle({ type: null, rooms: null, surfaceM2: null }, "Grigny")).toBe(
      "Bien · Grigny",
    );
    expect([
      ...suggestedTitle({ type: "maison", rooms: 4, surfaceM2: 90 }, "x".repeat(200)),
    ]).toHaveLength(120);
  });

  it("writes the address as the national base labels it", () => {
    expect(
      addressLabel({ line: "12 Rue de la Gare", postalCode: "91360", city: "Épinay-sur-Orge" }),
    ).toBe("12 Rue de la Gare 91360 Épinay-sur-Orge");
  });
});

describe("address of step 1", () => {
  it("asks for 3 characters to search, a label to choose", () => {
    expect(addressQuerySchema.safeParse("12").success).toBe(false);
    expect(addressQuerySchema.parse("  12 rue  ")).toBe("12 rue");
    // The national base refuses a query that starts with a sign.
    expect(addressQuerySchema.parse(", 12 rue")).toBe("12 rue");
    expect(addressQuerySchema.parse("« Épinay")).toBe("Épinay");
    expect(addressQuerySchema.safeParse(",,,ab").success).toBe(false);
    expect(
      addressChoiceSchema.safeParse({ label: "12 Rue de la Gare 91360 Épinay-sur-Orge" }).success,
    ).toBe(true);
    expect(addressChoiceSchema.safeParse({ label: "x", propertyId }).success).toBe(false);
    expect(
      addressChoiceSchema.safeParse({ label: "12 Rue de la Gare", propertyId: "1" }).success,
    ).toBe(false);
  });
});

describe("national address base", () => {
  it("asks for addresses near the launch zone", () => {
    const url = addressSearchUrl("https://data.geopf.fr/geocodage/search", {
      text: "12 rue de la gare",
      near: { lat: 48.6736, lng: 2.3256 },
      limit: 5,
    });
    expect(url.origin + url.pathname).toBe("https://data.geopf.fr/geocodage/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "12 rue de la gare",
      index: "address",
      limit: "5",
      lat: "48.6736",
      lon: "2.3256",
    });
  });

  it("reads its answer: point, line, postal code, town; a town alone is left out", () => {
    const answer = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [2.3249, 48.6741] },
          properties: {
            label: "12 Rue de la Gare 91360 Épinay-sur-Orge",
            score: 0.97,
            housenumber: "12",
            name: "12 Rue de la Gare",
            postcode: "91360",
            citycode: "91216",
            city: "Épinay-sur-Orge",
            type: "housenumber",
          },
        },
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [2.33, 48.67] },
          properties: {
            label: "Épinay-sur-Orge",
            name: "Épinay-sur-Orge",
            postcode: "91360",
            city: "Épinay-sur-Orge",
            type: "municipality",
          },
        },
        { type: "Feature", geometry: null, properties: { label: "Sans point" } },
      ],
    };
    expect(readAddresses(answer)).toEqual([
      {
        line: "12 Rue de la Gare",
        postalCode: "91360",
        city: "Épinay-sur-Orge",
        label: "12 Rue de la Gare 91360 Épinay-sur-Orge",
        lat: 48.6741,
        lng: 2.3249,
      },
    ]);
    expect(() => readAddresses({ error: "bad request" })).toThrow();
  });

  it("keeps the addresses that a property can hold", () => {
    const address = {
      label: "12 Rue de la Gare 91360 Épinay-sur-Orge",
      line: "12 Rue de la Gare",
      city: "Épinay-sur-Orge",
    };
    expect(storableAddress(address)).toBe(true);
    // The table asks for 3 characters of street at least, 100 of town at most.
    expect(storableAddress({ ...address, line: "B" })).toBe(false);
    expect(storableAddress({ ...address, city: "x".repeat(101) })).toBe(false);
    expect(storableAddress({ ...address, label: "x".repeat(201) })).toBe(false);
  });

  it("compares the labels whatever the case and the spaces", () => {
    expect(
      sameAddressLabel(
        "12 Rue de la Gare 91360 Épinay-sur-Orge",
        " 12 rue de la gare  91360 ÉPINAY-SUR-ORGE ",
      ),
    ).toBe(true);
    expect(
      sameAddressLabel(
        "12 Rue de la Gare 91360 Épinay-sur-Orge",
        "4 Rue de la Gare 91360 Épinay-sur-Orge",
      ),
    ).toBe(false);
  });

  it("finds the fixtures whatever the accents and the case", () => {
    expect(searchFixtures("12 rue de la gare epinay", 5).map((address) => address.label)).toEqual([
      "12 Rue de la Gare 91360 Épinay-sur-Orge",
    ]);
    expect(searchFixtures("gare", 1)).toHaveLength(1);
    expect(searchFixtures("rue inconnue", 5)).toEqual([]);
  });
});
