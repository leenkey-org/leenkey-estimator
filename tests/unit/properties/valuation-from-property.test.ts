import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeEstimation } from "@/leenkey/estimator/estimation";
import {
  constructionPeriod,
  estimatorAnswersFromProperty,
  type PropertyForValuation,
} from "@/leenkey/estimator/from-property";
import { initialForm } from "@/leenkey/estimator/types";
import { answersFromEstimation } from "@/leenkey/properties/from-estimation";
import { canValue, valuationBackHref, valuationHref } from "@/leenkey/properties/valuation";
import { frProperties } from "@/lib/i18n/sections/properties";
import type { Characteristics } from "@/lib/validations/property";

// « Valoriser ce bien » (DECISIONS.md 2026-12-02, avenant n° 2): the wizard
// of the estimator starts from what the seller entered for the property, its
// analysis is attached to the property. The engine is not touched: only its
// answers come from the property (tests/unit/estimator keeps its figures).

const empty: Omit<Characteristics, "propertyId"> = {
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

const address = { line: "12 rue des Lilas", postalCode: "91600", city: "Savigny-sur-Orge" };

const flat: PropertyForValuation = {
  address,
  characteristics: {
    ...empty,
    type: "appartement",
    surfaceM2: 68,
    carrezM2: 66.4,
    rooms: 3,
    bedrooms: 2,
    floor: 2,
    floorsTotal: 4,
    buildYear: 1998,
    dpe: "D",
    ges: "C",
    heating: "Collectif gaz",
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
    features: ["balcony", "cellar", "elevator"],
    coOwnership: true,
    chargesYearlyEuros: 2160,
  },
  // As stored: the month the estimator reads (DECISIONS.md 2026-12-20).
  chargesMonthlyCents: 18_000,
};

const contact = {
  firstName: "Alice",
  lastName: "Martin",
  email: "alice@example.test",
  phone: null,
};

describe("the answers of the estimator from the property", () => {
  it("an apartment: address, surfaces, rooms, floor, outside, energy, charges, contact", () => {
    const answers = estimatorAnswersFromProperty(flat, contact);
    expect(answers).toMatchObject({
      type: "appartement",
      adresse: "12 rue des Lilas 91600 Savigny-sur-Orge",
      code_postal: "91600",
      ville: "Savigny-sur-Orge",
      departement: "91",
      surface_habitable: 68,
      surface_carrez: 66.4,
      pieces: 3,
      chambres: 2,
      etage: 2,
      nb_etages_batiment: 4,
      dpe: "D",
      ges: "C",
      chauffage: "Gaz naturel",
      chauffage_mode: "Collectif",
      annee_construction: "1991–2000",
      charges_copro: 180,
      prenom: "Alice",
      nom: "Martin",
      email: "alice@example.test",
      telephone: "",
    });
    expect(answers.exterieur).toEqual(["balcon", "cave", "ascenseur"]);
  });

  it("a house: its levels, never an elevator; land: its surface only", () => {
    const house = estimatorAnswersFromProperty(
      {
        address,
        chargesMonthlyCents: null,
        characteristics: {
          ...empty,
          type: "maison",
          surfaceM2: 120,
          rooms: 5,
          floorsTotal: 2,
          features: ["garden", "parking", "elevator"],
          heating: "Pompe à chaleur",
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
        },
      },
      contact,
    );
    expect(house).toMatchObject({ type: "maison", surface_habitable: 120, niveaux: 2 });
    expect(house.etage).toBeUndefined();
    expect(house.exterieur).toEqual(["jardin", "parking"]);
    expect(house.chauffage).toBe("Pompe à chaleur");
    const land = estimatorAnswersFromProperty(
      {
        address,
        chargesMonthlyCents: null,
        characteristics: { ...empty, type: "terrain", surfaceM2: 800, dpe: "B" },
      },
      contact,
    );
    expect(land).toMatchObject({ type: "terrain", surface_terrain: 800, dpe: null });
    expect(land.surface_habitable).toBeUndefined();
    expect(land.exterieur).toEqual([]);
  });

  it("what the property does not say stays for the seller to answer", () => {
    const other = estimatorAnswersFromProperty(
      {
        address,
        chargesMonthlyCents: null,
        characteristics: { ...empty, type: "autre", dpeExempt: true, dpe: "C" },
      },
      { firstName: null, lastName: null, email: null, phone: null },
    );
    // « Autre » is a local, a building or an atypical property in the wizard: asked.
    expect(other.type).toBeNull();
    expect(other.dpe).toBeNull();
    expect(other.chauffage).toBeNull();
    expect(other.prenom).toBe("");
  });

  it("a year of construction in the periods of the wizard", () => {
    expect(constructionPeriod(null)).toBeNull();
    expect(constructionPeriod(1930)).toBe("Avant 1950");
    expect(constructionPeriod(1970)).toBe("1950–1970");
    expect(constructionPeriod(2010)).toBe("2001–2010");
    expect(constructionPeriod(2024)).toBe("Après 2020");
  });

  it("taken back by the creation from an analysis, the property says the same", () => {
    // The reverse way (L1-13b): the answers as /api/estimate keeps them.
    const a = estimatorAnswersFromProperty(flat, contact);
    const back = answersFromEstimation({
      bien: {
        type: a.type,
        adresse: a.adresse,
        surface_habitable: a.surface_habitable,
        surface_carrez: a.surface_carrez,
        pieces: a.pieces,
        chambres: a.chambres,
        etage: a.etage,
        nb_etages_batiment: a.nb_etages_batiment,
      },
      exterieur: a.exterieur,
      energie: { dpe: a.dpe, ges: a.ges, chauffage: a.chauffage, chauffage_mode: a.chauffage_mode },
      situation: { charges_copro_mensuelles: a.charges_copro },
    });
    expect(back.address).toBe("12 rue des Lilas 91600 Savigny-sur-Orge");
    expect(back.characteristics).toMatchObject({
      type: "appartement",
      surfaceM2: 68,
      carrezM2: 66.4,
      rooms: 3,
      bedrooms: 2,
      floor: 2,
      floorsTotal: 4,
      dpe: "D",
      ges: "C",
      heating: "Collectif gaz",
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
      chargesYearlyEuros: 2160,
    });
    expect([...back.characteristics.features].sort()).toEqual(["balcony", "cellar", "elevator"]);
  });

  it("the engine values the answers as it values the same answers typed", () => {
    const answers = estimatorAnswersFromProperty(flat, contact);
    const prefilled = computeEstimation({ ...initialForm, ...answers }, null);
    const typed = computeEstimation(
      {
        ...initialForm,
        type: "appartement",
        adresse: "12 rue des Lilas 91600 Savigny-sur-Orge",
        code_postal: "91600",
        ville: "Savigny-sur-Orge",
        departement: "91",
        surface_habitable: 68,
        surface_carrez: 66.4,
        pieces: 3,
        chambres: 2,
        etage: 2,
        nb_etages_batiment: 4,
        exterieur: ["balcon", "cave", "ascenseur"],
        dpe: "D",
        ges: "C",
        chauffage: "Gaz naturel",
        chauffage_mode: "Collectif",
        annee_construction: "1991–2000",
        charges_copro: 180,
        prenom: "Alice",
        nom: "Martin",
        email: "alice@example.test",
      },
      null,
    );
    expect(prefilled.prixEstime).toBeGreaterThan(0);
    expect(prefilled).toEqual(typed);
  });
});

describe("« Mon avis de valeur » on the page of the property", () => {
  const id = "623efc8b-97d4-4902-ac43-406417498893";

  it("its wizard and the way back", () => {
    expect(valuationHref(id)).toBe(`/vendeur/biens/${id}/valorisation`);
    expect(valuationBackHref(id)).toBe(`/vendeur/biens/${id}/infos#valorisation`);
  });

  it("for every property but a suspended or sold one", () => {
    for (const status of [null, "draft", "pending", "published", "paused", "rejected"] as const) {
      expect(canValue(status), String(status)).toBe(true);
    }
    expect(canValue("suspended")).toBe(false);
    expect(canValue("sold")).toBe(false);
  });

  it("its texts follow the editorial rules", () => {
    const texts = JSON.stringify([
      frProperties.sheet.valuation.title,
      frProperties.sheet.valuation.none,
      frProperties.sheet.valuation.again,
      frProperties.sheet.valuation.action,
      frProperties.sheet.valuation.result,
      frProperties.unusedEstimation.text("1 décembre", "12 rue des Lilas"),
      frProperties.unusedEstimation.action,
    ]);
    expect(texts).not.toMatch(/\bon\b|estimation|Prix ferme|ouvrées/i);
    expect(frProperties.sheet.valuation.action).toBe("Valoriser ce bien");
    expect(frProperties.sheet.valuation.title).toBe("Mon avis de valeur");
  });
});

// linkEstimationToProperty, with a script of answers for the Supabase client:
// the RLS and properties_before_write are tested in supabase/tests.
type Answer = { data: unknown; error: { code: string } | null };
type Call = { table: string; op: string; values?: unknown; filters: [string, unknown][] };

const mocks = vi.hoisted(() => ({
  profile: { id: "a11ce000-0000-4000-8000-000000000001", roles: ["seller"] } as {
    id: string;
    roles: string[];
  } | null,
  answers: [] as Answer[],
  calls: [] as Call[],
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/core/auth/session", () => ({ getProfile: async () => mocks.profile }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: string) {
      const call: Call = { table, op: "select", filters: [] };
      mocks.calls.push(call);
      const chain = {
        select: () => chain,
        update(values: unknown) {
          Object.assign(call, { op: "update", values });
          return chain;
        },
        eq(column: string, value: unknown) {
          call.filters.push([column, value]);
          return chain;
        },
        is(column: string, value: unknown) {
          call.filters.push([column, value]);
          return chain;
        },
        maybeSingle: async () => mocks.answers.shift() ?? { data: null, error: null },
      };
      return chain;
    },
  }),
}));

describe("the analysis attached to the property", () => {
  const propertyId = "623efc8b-97d4-4902-ac43-406417498893";
  const estimationId = "7b4f307e-6bb3-4ae0-9e30-8119bb7c51bd";

  beforeEach(() => {
    mocks.profile = { id: "a11ce000-0000-4000-8000-000000000001", roles: ["seller"] };
    mocks.answers = [];
    mocks.calls = [];
    mocks.revalidatePath.mockReset();
  });

  it("its value and range, read from the analysis (never from the browser), on the seller's own property", async () => {
    const { linkEstimationToProperty } = await import("@/leenkey/properties/estimation-actions");
    mocks.answers.push(
      {
        data: {
          id: estimationId,
          value_cents: 28_500_000,
          low_cents: 27_000_000,
          high_cents: 30_000_000,
        },
        error: null,
      },
      { data: { id: propertyId }, error: null },
    );
    const result = await linkEstimationToProperty({
      propertyId,
      estimationId,
      valueCents: 1,
    });
    expect(result).toEqual({ ok: true, data: { valueCents: 28_500_000 } });
    const update = mocks.calls[1];
    expect(update).toMatchObject({
      table: "properties",
      op: "update",
      values: {
        estimation_id: estimationId,
        estimation_value_cents: 28_500_000,
        estimation_low_cents: 27_000_000,
        estimation_high_cents: 30_000_000,
      },
    });
    expect(update?.filters).toEqual([
      ["id", propertyId],
      ["owner_id", "a11ce000-0000-4000-8000-000000000001"],
      ["deleted_at", null],
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/vendeur/biens/${propertyId}/infos`);
  });

  it("refuses: signed out, invalid, an analysis they cannot read, a property not theirs or suspended", async () => {
    const { linkEstimationToProperty } = await import("@/leenkey/properties/estimation-actions");
    mocks.profile = null;
    expect(await linkEstimationToProperty({ propertyId, estimationId })).toEqual({
      ok: false,
      error: "auth",
    });
    mocks.profile = { id: "a11ce000-0000-4000-8000-000000000001", roles: ["seller"] };
    expect(await linkEstimationToProperty({ propertyId: "x", estimationId })).toEqual({
      ok: false,
      error: "invalid",
    });
    mocks.answers.push({ data: null, error: null });
    expect(await linkEstimationToProperty({ propertyId, estimationId })).toEqual({
      ok: false,
      error: "not_found",
    });
    mocks.answers.push(
      {
        data: { id: estimationId, value_cents: 1, low_cents: null, high_cents: null },
        error: null,
      },
      { data: null, error: null },
    );
    expect(await linkEstimationToProperty({ propertyId, estimationId })).toEqual({
      ok: false,
      error: "not_found",
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.answers.push(
      {
        data: { id: estimationId, value_cents: 1, low_cents: null, high_cents: null },
        error: null,
      },
      { data: null, error: { code: "42501" } },
    );
    expect(await linkEstimationToProperty({ propertyId, estimationId })).toEqual({
      ok: false,
      error: "unavailable",
    });
    log.mockRestore();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
