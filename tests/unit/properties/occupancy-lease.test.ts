import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { characteristicsColumns, leaseColumns } = await import("@/leenkey/properties/columns");
const { sellerFacts } = await import("@/leenkey/properties/sheet");
const { listingKeyFacts, factsPreview } = await import("@/leenkey/listings/key-facts");
const { listingOccupancyOf, occupancyValue } = await import("@/leenkey/listings/occupancy");
const { checklistPropertyOf } = await import("@/leenkey/sale-file/requirements");
const { blockingAt } = await import("@/leenkey/sale-file/requirements");
const { buildChecklist, requiredTypes } = await import("@/leenkey/sale-file/checklist");
const { analysisPromptName } = await import("@/leenkey/sale-file/analysis");
const { mockAnalysis } = await import("@/leenkey/sale-file/analysis-mock");
const { guessDocumentType, EXEMPTIBLE_DOCUMENTS, RENTAL_DOCUMENTS, DOCUMENT_CATEGORY } =
  await import("@/lib/config/documents");
const { characteristicsSchema, forType, leaseState } = await import("@/lib/validations/property");
const { readPublicFacts } = await import("@/lib/validations/document-analysis");

type Characteristics = import("@/lib/validations/property").Characteristics;
type Row = Parameters<typeof checklistPropertyOf>[1][number];

// Free or rented, the lease, the residence use (DECISIONS.md 2026-12-05,
// avenant n° 2): asked at step 2 for every type but land, the lease kept
// while « Loué » only, the rental documents asked of a property sold rented,
// never blocking; on the listing « Vendu loué » with the nature, the rent and
// the next term, never the deposit, the payments nor the residence use.

const flat: Characteristics = {
  propertyId: "00000000-0000-4000-8000-000000000001",
  type: "appartement",
  surfaceM2: 32,
  carrezM2: 30,
  rooms: 1,
  bedrooms: 0,
  floor: 3,
  floorsTotal: 5,
  buildYear: 1965,
  isNewBuild: false,
  dpe: "D",
  ges: "D",
  heating: "Collectif gaz",
  orientation: null,
  coproDispute: null,
  occupancy: "loue",
  residenceUse: "locative",
  leaseKind: "meuble",
  leaseStart: "2024-09-01",
  leaseEnd: "2027-08-31",
  rentMonthlyEuros: 780,
  leaseChargesMonthlyEuros: 60.5,
  depositEuros: 1560,
  rentPayments: "a_jour",
  features: [],
  coOwnership: true,
  chargesYearlyEuros: 1080,
  propertyTaxYearlyEuros: 620,
  coproLots: 40,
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

const noLease = {
  leaseKind: null,
  leaseStart: null,
  leaseEnd: null,
  rentMonthlyEuros: null,
  leaseChargesMonthlyEuros: null,
  depositEuros: null,
  rentPayments: null,
} as const;

describe("step 2: free or rented, the residence use, the lease", () => {
  it("a rented flat with its lease is saved as typed", () => {
    expect(characteristicsSchema.parse(flat)).toEqual(flat);
    expect(leaseState(flat)).toBe("complete");
  });

  it("closed lists for the occupancy, the residence use, the lease and the payments", () => {
    for (const values of [
      { occupancy: "occupe" },
      { residenceUse: "vacances" },
      { leaseKind: "saisonnier" },
      { rentPayments: "parfois" },
      { rentMonthlyEuros: -1 },
      { depositEuros: 10.555 },
      { leaseStart: "2024-02-30" },
    ]) {
      expect(
        characteristicsSchema.safeParse({ ...flat, ...values }).success,
        JSON.stringify(values),
      ).toBe(false);
    }
  });

  it("free, or nothing said: no lease is kept, the residence use stays", () => {
    const free = characteristicsSchema.parse({ ...flat, occupancy: "libre" });
    expect(free).toMatchObject({ occupancy: "libre", residenceUse: "locative", ...noLease });
    expect(leaseColumns(free)).toBeNull();
    const unsaid = characteristicsSchema.parse({ ...flat, occupancy: null });
    expect(unsaid).toMatchObject({ occupancy: null, ...noLease });
  });

  it("land: neither occupancy, nor residence use, nor lease", () => {
    const land = forType({ ...flat, type: "terrain" });
    expect(land).toMatchObject({ occupancy: null, residenceUse: null, ...noLease });
  });

  it("every other type is asked", () => {
    for (const type of ["appartement", "maison", "autre"] as const) {
      const value = forType({ ...flat, type, coOwnership: true });
      expect(value.occupancy, type).toBe("loue");
      expect(value.residenceUse, type).toBe("locative");
      expect(value.leaseKind, type).toBe("meuble");
    }
  });

  it("rented without a lease typed: saved, never blocking", () => {
    const parsed = characteristicsSchema.parse({ ...flat, ...noLease });
    expect(parsed.occupancy).toBe("loue");
    expect(leaseState(parsed)).toBe("none");
    expect(leaseColumns(parsed)).toBeNull();
  });

  it("a lease partly typed asks for its nature, its start, its rent and its payments", () => {
    const result = characteristicsSchema.safeParse({ ...flat, ...noLease, depositEuros: 1500 });
    expect(result.success).toBe(false);
    const issues = result.error?.issues.map((issue) => [issue.path[0], issue.message]);
    expect(issues).toEqual([
      ["leaseKind", "required"],
      ["leaseStart", "required"],
      ["rentMonthlyEuros", "required"],
      ["rentPayments", "required"],
    ]);
    // The next term, the charges and the deposit are optional.
    const minimal = characteristicsSchema.parse({
      ...flat,
      leaseEnd: null,
      leaseChargesMonthlyEuros: null,
      depositEuros: null,
    });
    expect(leaseState(minimal)).toBe("complete");
  });

  it("the next term is never before the start", () => {
    const result = characteristicsSchema.safeParse({ ...flat, leaseEnd: "2024-08-31" });
    expect(result.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ["leaseEnd", "leaseEndBeforeStart"],
    ]);
    expect(characteristicsSchema.safeParse({ ...flat, leaseEnd: "2024-09-01" }).success).toBe(true);
  });

  it("the columns: the occupancy and the residence use on the property, the lease in cents", () => {
    const parsed = characteristicsSchema.parse(flat);
    expect(characteristicsColumns(parsed)).toMatchObject({
      occupancy: "loue",
      residence_use: "locative",
    });
    expect(leaseColumns(parsed)).toEqual({
      lease_kind: "meuble",
      start_date: "2024-09-01",
      end_date: "2027-08-31",
      rent_monthly_cents: 78000,
      charges_monthly_cents: 6050,
      deposit_cents: 156000,
      payments: "a_jour",
    });
  });
});

const row = (over: Partial<Row>): Row => ({
  type: "dpe",
  requirement: "required",
  blockingStage: "publication",
  validityMonths: null,
  partOfDdt: true,
  filed: false,
  exempt: false,
  expired: false,
  satisfied: false,
  ...over,
});

describe("the rental documents of the sale file", () => {
  const rows = [row({ type: "dpe" }), row({ type: "titre_propriete", blockingStage: "none" })];

  it("asked of a property sold rented only, in the category « Location »", () => {
    const rented = checklistPropertyOf({ type: "appartement", occupancy: "loue" }, rows);
    expect(rented.rented).toBe(true);
    expect(requiredTypes(rented)).toEqual([
      "titre_propriete",
      "dpe",
      "bail",
      "quittances_loyer",
      "etat_des_lieux",
    ]);
    for (const occupancy of ["libre", null]) {
      const property = checklistPropertyOf({ type: "appartement", occupancy }, rows);
      expect(requiredTypes(property), String(occupancy)).toEqual(["titre_propriete", "dpe"]);
    }
    // Land is never sold rented, whatever a row says.
    expect(checklistPropertyOf({ type: "terrain", occupancy: "loue" }, rows).rented).toBe(false);
    for (const type of RENTAL_DOCUMENTS) expect(DOCUMENT_CATEGORY[type]).toBe("location");
  });

  it("the lines: the lease from the listing, the receipts and the inventory before the agreement", () => {
    const checklist = buildChecklist(
      checklistPropertyOf({ type: "maison", occupancy: "loue" }, rows),
      [{ id: "b1", type: "bail", title: "Bail", createdAt: "2026-12-01T10:00:00Z" }],
      [],
    );
    const group = checklist.groups.find((item) => item.category === "location");
    expect(group?.lines.map((line) => [line.type, line.stage, line.state])).toEqual([
      ["bail", "listing", "filed"],
      ["quittances_loyer", "agreement", "missing"],
      ["etat_des_lieux", "agreement", "missing"],
    ]);
    expect(group).toMatchObject({ done: 1, total: 3 });
    // Never « Non concerné »: the seller changes their answer at step 2.
    expect(group?.lines.every((line) => !line.exemptible)).toBe(true);
    for (const type of RENTAL_DOCUMENTS) expect(EXEMPTIBLE_DOCUMENTS).not.toContain(type);
  });

  it("a lease filed for a property not rented is a line, not asked for", () => {
    const checklist = buildChecklist(
      checklistPropertyOf({ type: "maison", occupancy: "libre" }, rows),
      [{ id: "b1", type: "bail", title: "Ancien bail", createdAt: "2026-12-01T10:00:00Z" }],
      [],
    );
    const group = checklist.groups.find((item) => item.category === "location");
    expect(group?.lines.map((line) => [line.type, line.required])).toEqual([["bail", false]]);
    expect(group).toMatchObject({ done: 0, total: 0 });
  });

  it("never holds a transition back: the gates read the rules only", () => {
    expect(blockingAt(rows, "agreement")).toEqual(["dpe"]);
  });

  it("a file name suggests its type", () => {
    expect(guessDocumentType("Bail_meublé_2024.pdf")).toBe("bail");
    expect(guessDocumentType("avenant au bail.pdf")).toBe("bail");
    expect(guessDocumentType("contrat de location.pdf")).toBe("bail");
    expect(guessDocumentType("Quittances loyer oct-dec.pdf")).toBe("quittances_loyer");
    expect(guessDocumentType("quittance_charges_novembre.pdf")).toBe("quittances_loyer");
    expect(guessDocumentType("État des lieux d'entrée.pdf")).toBe("etat_des_lieux");
    expect(guessDocumentType("EDL_entree.pdf")).toBe("etat_des_lieux");
    // The others as before.
    expect(guessDocumentType("Etat daté syndic.pdf")).toBe("etat_date");
    expect(guessDocumentType("appel de charges T3.pdf")).toBe("appel_charges");
  });

  it("the assistant reads the lease with its own rules, the others with the generic ones", () => {
    expect(analysisPromptName("bail")).toBe("bail");
    expect(analysisPromptName("quittances_loyer")).toBe("generic");
    expect(analysisPromptName("etat_des_lieux")).toBe("generic");
    // No public fact: nothing of a lease reaches the listing through the analysis.
    for (const type of RENTAL_DOCUMENTS) {
      expect(readPublicFacts(type, { travaux_votes: "oui", charges: 1 })).toEqual({});
      expect(mockAnalysis(type, "Bail 2024").public_facts).toEqual({});
    }
  });
});

describe("what the listing says", () => {
  it("« Vendu loué » with the nature, the rent and the next term", () => {
    const occupancy = listingOccupancyOf({
      occupancy: "loue",
      lease_kind: "meuble",
      rent_monthly_cents: 78000,
      end_date: "2027-08-31",
    });
    expect(occupancy).toEqual({
      status: "loue",
      leaseKind: "meuble",
      rentMonthlyCents: 78000,
      endDate: "2027-08-31",
    });
    expect(occupancy && occupancyValue(occupancy)).toBe(
      "Vendu loué · location meublée · loyer 780 € / mois hors charges · échéance le 31 août 2027",
    );
    const bare = listingOccupancyOf({
      occupancy: "loue",
      lease_kind: null,
      rent_monthly_cents: null,
      end_date: null,
    });
    expect(bare && occupancyValue(bare)).toBe("Vendu loué");
  });

  // Cédric, DECISIONS.md 2026-12-07: only « Vendu loué » on the listing.
  it("free: nothing on the listing, whatever a lease row says; not said: nothing", () => {
    const free = listingOccupancyOf({
      occupancy: "libre",
      lease_kind: "vide",
      rent_monthly_cents: 1,
      end_date: "2030-01-01",
    });
    expect(free).toBeNull();
    expect(
      occupancyValue({ status: "libre", leaseKind: null, rentMonthlyCents: null, endDate: null }),
    ).toBe("Libre à la vente");
    expect(
      listingOccupancyOf({
        occupancy: null,
        lease_kind: null,
        rent_monthly_cents: null,
        end_date: null,
      }),
    ).toBeNull();
    expect(listingOccupancyOf(null)).toBeNull();
  });

  it("a row of the table, early in the preview, only once said", () => {
    const listing = {
      type: "appartement" as const,
      surfaceM2: 32,
      carrezM2: 30,
      rooms: 1,
      bedrooms: 0,
      floor: 3,
      floorsTotal: 5,
      hasElevator: false,
      hasBalcony: false,
      hasTerrace: false,
      hasGarden: false,
      hasParking: false,
      hasCellar: false,
      orientation: null,
      buildYear: 1965,
      isNewBuild: false,
      dpe: "D" as const,
      ges: "D" as const,
      heating: "Collectif gaz",
      chargesMonthlyCents: 9000,
      propertyTaxYearlyCents: 62000,
      coproLots: 40,
    };
    expect(listingKeyFacts(listing).some((fact) => fact.label === "Occupation")).toBe(false);
    const facts = listingKeyFacts({
      ...listing,
      occupancy: { status: "loue", leaseKind: "vide", rentMonthlyCents: 70000, endDate: null },
    });
    const row = facts.find((fact) => fact.label === "Occupation");
    expect(row?.value).toBe("Vendu loué · location vide · loyer 700 € / mois hors charges");
    expect(factsPreview(facts, 6).map((fact) => fact.label)).toContain("Occupation");
    // Never the deposit nor the payments: nothing in the table speaks of them.
    expect(JSON.stringify(facts)).not.toMatch(/garantie|impay|retard|jour/i);
  });

  it("the seller's own page: the same row, then the residence use (never public)", () => {
    const facts = sellerFacts({ characteristics: flat, orientation: null });
    const labels = facts?.map((fact) => [fact.label, fact.value]) ?? [];
    expect(labels).toContainEqual([
      "Occupation",
      "Vendu loué · location meublée · loyer 780 € / mois hors charges · échéance le 31 août 2027",
    ]);
    expect(labels.at(-1)).toEqual(["Pour vous, ce bien est", "Bien locatif"]);
    const unsaid = sellerFacts({
      characteristics: { ...flat, occupancy: null, residenceUse: null, ...noLease },
      orientation: null,
    });
    expect(unsaid?.some((fact) => fact.label === "Occupation")).toBe(false);
    expect(unsaid?.some((fact) => fact.label === "Pour vous, ce bien est")).toBe(false);
  });
});
