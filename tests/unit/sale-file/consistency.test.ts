import { describe, expect, it, vi } from "vitest";
import {
  beyond,
  consistencyDocumentOf,
  consistencyPoints,
  consistencySentence,
  monthlyOf,
  type ConsistencyDocument,
  type Declarations,
} from "@/leenkey/sale-file/consistency";
import type { DocumentType } from "@/lib/config/documents";
import {
  CHECKED_FACTS_BY_TYPE,
  documentAnalysisSchema,
  parseDocumentAnalysis,
  readCheckedFacts,
  readPublicFacts,
  storedDocumentAnalysis,
  type CheckedFacts,
  type PublicFacts,
} from "@/lib/validations/document-analysis";
import { Constants } from "@/types/database";

// « Détection des incohérences » (avenant n° 2, DECISIONS.md 2026-12-06):
// the seller's declarations against what the assistant read in their
// documents, the checked facts the analysis gives for it (never public),
// and the values the model of the tests reads.

vi.mock("server-only", () => ({}));
const { mockAnalysis } = await import("@/leenkey/sale-file/analysis-mock");

/** LK-0001 of seller_a, as the seed declares it. */
const LK1: Declarations = {
  surfaceM2: 68,
  carrezM2: null,
  dpe: "D",
  ges: "D",
  energyKwhM2Year: 215,
  gesKgM2Year: 40,
  chargesYearlyEuros: 2520,
  propertyTaxYearlyEuros: 1150,
  coOwnership: true,
  coproDispute: null,
  occupancy: null,
  leaseKind: null,
  leaseStart: null,
  rentMonthlyEuros: null,
  depositEuros: null,
};

let next = 0;
function doc(
  type: DocumentType,
  facts: { checked?: CheckedFacts; public?: PublicFacts } | null,
  options: { title?: string; date?: string | null; filedAt?: string } = {},
): ConsistencyDocument {
  next += 1;
  return {
    id: `d${next}`,
    type,
    title: options.title ?? `${type} ${next}`,
    filedAt: options.filedAt ?? "2026-11-01T10:00:00Z",
    read: facts
      ? {
          date: options.date === undefined ? "2025-03-14" : options.date,
          publicFacts: facts.public ?? {},
          checkedFacts: facts.checked ?? {},
        }
      : null,
  };
}

const kinds = (declarations: Declarations, documents: ConsistencyDocument[]) =>
  consistencyPoints(declarations, documents).map((point) => point.kind);

describe("tolerances and conversions", () => {
  it("beyond: the relative share of the declared value, or the floor if larger", () => {
    expect(beyond(100, 105, { relative: 0.05, absolute: 0 })).toBe(false);
    expect(beyond(100, 105.01, { relative: 0.05, absolute: 0 })).toBe(true);
    expect(beyond(100, 94.99, { relative: 0.05, absolute: 0 })).toBe(true);
    // 5 % of 30 m² is 1,5 m²: the floor of 2 m² applies.
    expect(beyond(30, 32, { relative: 0.05, absolute: 2 })).toBe(false);
    expect(beyond(30, 32.1, { relative: 0.05, absolute: 2 })).toBe(true);
  });

  it("a quarter is three months, a year twelve", () => {
    expect(monthlyOf({ montant: 630, periode: "trimestre" })).toBe(210);
    expect(monthlyOf({ montant: 2520, periode: "an" })).toBe(210);
    expect(monthlyOf({ montant: 210, periode: "mois" })).toBe(210);
  });
});

describe("the DPE (and a DDT that holds one)", () => {
  const agreeing = {
    classe_energie: "D",
    classe_ges: "D",
    conso_kwh_m2: 215,
    emissions_kg_m2: 40,
    surface_m2: 68,
  } as const;

  it("says nothing when the DPE agrees, within 5 %", () => {
    expect(kinds(LK1, [doc("dpe", { checked: agreeing })])).toEqual([]);
    expect(
      kinds(LK1, [
        doc("dpe", {
          checked: { ...agreeing, conso_kwh_m2: 225, emissions_kg_m2: 42, surface_m2: 70 },
        }),
      ]),
    ).toEqual([]);
  });

  it("points to each difference: classes, figures beyond 5 %, surface beyond 5 % and 2 m²", () => {
    const dpe = doc(
      "dpe",
      {
        checked: {
          classe_energie: "E",
          classe_ges: "C",
          conso_kwh_m2: 290,
          emissions_kg_m2: 30,
          surface_m2: 61,
        },
      },
      { title: "DPE 2025" },
    );
    const points = consistencyPoints(LK1, [dpe]);
    expect(points.map((point) => point.kind)).toEqual([
      "dpe_class",
      "ges_class",
      "energy",
      "emissions",
      "surface",
    ]);
    expect(points[0]).toEqual({
      kind: "dpe_class",
      field: "Classe énergie (DPE)",
      declared: "D",
      found: "E",
      documents: [{ id: dpe.id, title: "DPE 2025" }],
      severity: "check",
      note: null,
    });
    expect(points[2]).toMatchObject({ declared: "215 kWh/m²/an", found: "290 kWh/m²/an" });
    expect(points[4]).toMatchObject({ declared: "68 m²", found: "61 m²" });
    expect(consistencySentence(points[0], "seller")).toBe(
      "Vous avez indiqué D\u00A0; le document «\u00A0DPE 2025\u00A0» indique E.",
    );
    expect(consistencySentence(points[0], "team")).toBe(
      "Le vendeur a indiqué D\u00A0; le document «\u00A0DPE 2025\u00A0» indique E.",
    );
  });

  it("reads the DPE of a DDT", () => {
    expect(kinds(LK1, [doc("ddt", { checked: { classe_energie: "F" } })])).toEqual(["dpe_class"]);
  });

  it("the most recent document is the reference, and the one listed", () => {
    const old = doc("dpe", { checked: { classe_energie: "F" } }, { date: "2015-06-01" });
    const recent = doc("dpe", { checked: { classe_energie: "D" } }, { date: "2025-06-01" });
    expect(kinds(LK1, [old, recent])).toEqual([]);
    const newer = doc("ddt", { checked: { classe_energie: "E" } }, { date: "2026-01-10" });
    const points = consistencyPoints(LK1, [old, recent, newer]);
    expect(points).toHaveLength(1);
    expect(points[0].documents).toEqual([{ id: newer.id, title: newer.title }]);
    // Without a date read, the day it was filed.
    const undated = doc(
      "dpe",
      { checked: { classe_energie: "G" } },
      { date: null, filedAt: "2026-12-01T09:00:00Z" },
    );
    expect(consistencyPoints(LK1, [newer, undated])[0].found).toBe("G");
  });

  it("nothing when a side is missing: not declared, not read, not analysed", () => {
    const apart = { checked: { classe_energie: "G", conso_kwh_m2: 500, surface_m2: 20 } } as const;
    expect(
      kinds({ ...LK1, dpe: null, energyKwhM2Year: null, surfaceM2: null }, [doc("dpe", apart)]),
    ).toEqual([]);
    expect(kinds(LK1, [doc("dpe", { checked: {} })])).toEqual([]);
    expect(kinds(LK1, [doc("dpe", null)])).toEqual([]);
    // A checked fact of the DPE given by another type is not read.
    expect(kinds(LK1, [doc("audit_energetique", apart)])).toEqual([]);
  });
});

describe("the Carrez surface, the charges, the property tax", () => {
  it("Carrez: 1 % and at least 0,5 m²", () => {
    const flat = { ...LK1, carrezM2: 66 };
    expect(kinds(flat, [doc("carrez", { public: { surface_carrez: 66.5 } })])).toEqual([]);
    expect(kinds(flat, [doc("carrez", { public: { surface_carrez: 66.7 } })])).toEqual(["carrez"]);
    const big = { ...LK1, carrezM2: 150 };
    expect(kinds(big, [doc("carrez", { public: { surface_carrez: 151.5 } })])).toEqual([]);
    expect(kinds(big, [doc("carrez", { public: { surface_carrez: 151.6 } })])).toEqual(["carrez"]);
    // Declared nothing: nothing to compare (the surface of the listing is not the Carrez one).
    expect(kinds(LK1, [doc("carrez", { public: { surface_carrez: 40 } })])).toEqual([]);
  });

  it("charges: as a month, 15 %", () => {
    const quarter = (montant: number) =>
      doc("appel_charges", { public: { charges: { montant, periode: "trimestre" } } });
    expect(kinds(LK1, [quarter(630)])).toEqual([]);
    expect(kinds(LK1, [quarter(720)])).toEqual([]); // 240 € a month: 14 %
    const points = consistencyPoints(LK1, [quarter(900)]);
    expect(points.map((point) => point.kind)).toEqual(["charges"]);
    expect(points[0]).toMatchObject({
      // Declared per year since DECISIONS.md 2026-12-20, compared as a month.
      declared: "2 520 € par an (soit 210 € par mois)",
      found: "900 € par trimestre, soit 300 € par mois",
    });
    const yearly = doc("appel_charges", { public: { charges: { montant: 3000, periode: "an" } } });
    expect(kinds(LK1, [yearly])).toEqual(["charges"]);
    const monthly = doc("appel_charges", {
      public: { charges: { montant: 230, periode: "mois" } },
    });
    expect(kinds(LK1, [monthly])).toEqual([]);
    expect(kinds({ ...LK1, chargesYearlyEuros: null }, [quarter(900)])).toEqual([]);
  });

  it("property tax: 10 %", () => {
    const tax = (montant: number) =>
      doc("taxe_fonciere", { public: { taxe_fonciere: { montant, annee: 2025 } } });
    expect(kinds(LK1, [tax(1260)])).toEqual([]);
    const points = consistencyPoints(LK1, [tax(1480)]);
    expect(points[0]).toMatchObject({
      kind: "property_tax",
      declared: "1 150 € par an",
      found: "1 480 € pour 2025",
    });
  });
});

describe("the lease", () => {
  const rented: Declarations = {
    ...LK1,
    occupancy: "loue",
    leaseKind: "vide",
    leaseStart: "2024-09-01",
    rentMonthlyEuros: 850,
    depositEuros: 850,
  };
  const lease = (checked: CheckedFacts) => doc("bail", { checked }, { title: "Bail 2024" });

  it("says nothing when the lease agrees (the rent within 2 %)", () => {
    expect(
      kinds(rented, [
        lease({
          nature: "vide",
          loyer_mensuel: 860,
          depot_garantie: 850,
          date_effet: "2024-09-01",
        }),
      ]),
    ).toEqual([]);
  });

  it("points to the nature, the rent, the deposit and the start that differ", () => {
    const points = consistencyPoints(rented, [
      lease({
        nature: "meuble",
        loyer_mensuel: 800,
        depot_garantie: 1600,
        date_effet: "2023-07-01",
      }),
    ]);
    expect(points.map((point) => point.kind)).toEqual([
      "lease_kind",
      "rent",
      "deposit",
      "lease_start",
    ]);
    expect(points[0]).toMatchObject({
      declared: "une location vide",
      found: "une location meublée",
    });
    expect(points[3]).toMatchObject({ declared: "1 septembre 2024", found: "1 juillet 2023" });
  });

  it("a rent apart is a question: maybe revised", () => {
    const [rent] = consistencyPoints(rented, [lease({ loyer_mensuel: 800 })]);
    expect(rent).toMatchObject({ kind: "rent", note: "rent_revision" });
    expect(consistencySentence(rent, "seller")).toBe(
      "Vous avez indiqué 850 € par mois\u00A0; le document «\u00A0Bail 2024\u00A0» indique 800 € par mois. À vérifier (révision du loyer\u00A0?)",
    );
  });

  it("a deposit or a start date: exact", () => {
    expect(kinds(rented, [lease({ depot_garantie: 850.01 })])).toEqual(["deposit"]);
    expect(kinds(rented, [lease({ date_effet: "2024-09-02" })])).toEqual(["lease_start"]);
  });

  it("only for a property said rented, and nothing for a field not declared", () => {
    const apart = { nature: "meuble", loyer_mensuel: 500 } as const;
    expect(kinds({ ...rented, occupancy: null }, [lease(apart)])).toEqual([]);
    expect(kinds({ ...rented, leaseKind: null, rentMonthlyEuros: null }, [lease(apart)])).toEqual(
      [],
    );
  });

  it("said free, and a lease filed (read or not): a point to check", () => {
    const filed = doc("bail", null, { title: "Bail locataire" });
    const points = consistencyPoints({ ...LK1, occupancy: "libre" }, [filed]);
    expect(points.map((point) => point.kind)).toEqual(["occupancy"]);
    expect(consistencySentence(points[0], "seller")).toBe(
      "Vous avez indiqué «\u00A0Libre\u00A0»\u00A0; le document «\u00A0Bail locataire\u00A0» est un bail de location.",
    );
    expect(kinds({ ...LK1, occupancy: null }, [filed])).toEqual([]);
    expect(kinds({ ...LK1, occupancy: "loue" }, [filed])).toEqual([]);
  });
});

// DECISIONS.md 2026-12-04, folded in (2026-12-06): the dispute said by the
// seller against the minutes of the general meetings read by the assistant.
describe("dispute in the co-ownership", () => {
  const minutes = (procedure: "oui" | "non" | null, title: string) =>
    doc("pv_ag", procedure ? { public: { procedure_en_cours: procedure } } : { public: {} }, {
      title,
    });
  const withDispute = minutes("oui", "PV AG 2025");
  const without = minutes("non", "PV AG 2024");
  const silent = doc("pv_ag", { public: { travaux_votes: "oui" } }, { title: "PV AG 2023" });
  const pending = doc("pv_ag", null, { title: "PV AG 2022" });
  const said = (coproDispute: boolean | null, coOwnership = true): Declarations => ({
    ...LK1,
    coOwnership,
    coproDispute,
  });

  it("says nothing outside a co-ownership (but co-ownership documents are a point)", () => {
    expect(kinds(said(false, false), [withDispute])).toEqual(["coownership"]);
  });

  it("says nothing before minutes are read, nor when they agree", () => {
    expect(kinds(said(false), [])).toEqual([]);
    expect(kinds(said(false), [pending])).toEqual([]);
    expect(kinds(said(false), [without, silent])).toEqual([]);
    expect(kinds(said(true), [withDispute, without])).toEqual([]);
    expect(kinds(said(null), [without])).toEqual([]);
  });

  it("points to the minutes that mention a procedure when the seller said « Non » or nothing", () => {
    const [point] = consistencyPoints(said(false), [withDispute, without]);
    expect(point).toMatchObject({
      kind: "dispute_mentioned",
      field: "Litige dans la copropriété",
      declared: "«\u00A0Non\u00A0»",
      documents: [{ id: withDispute.id, title: "PV AG 2025" }],
    });
    expect(consistencySentence(point, "seller")).toBe(
      "Vous avez indiqué «\u00A0Non\u00A0»\u00A0; le document «\u00A0PV AG 2025\u00A0» mentionne une procédure en cours. Vérifiez auprès de votre syndic.",
    );
    const [unsaid] = consistencyPoints(said(null), [withDispute]);
    expect(unsaid).toMatchObject({ kind: "dispute_mentioned", declared: null });
    expect(consistencySentence(unsaid, "seller")).toMatch(/^Vous n'avez pas encore répondu\s; /);
  });

  it("says when the seller said « Oui » and no minutes read mention one", () => {
    const [point] = consistencyPoints(said(true), [without, silent, pending]);
    expect(point).toMatchObject({
      kind: "dispute_not_found",
      declared: "«\u00A0Oui\u00A0»",
      documents: [
        { id: without.id, title: "PV AG 2024" },
        { id: silent.id, title: "PV AG 2023" },
      ],
    });
    expect(consistencySentence(point, "seller")).toContain(
      "aucun procès-verbal d'assemblée générale analysé n'en parle («\u00A0PV AG 2024\u00A0», «\u00A0PV AG 2023\u00A0»)",
    );
    expect(consistencySentence(point, "team")).not.toContain("Ajoutez");
  });

  it("is a public fact of the minutes only, oui or non", () => {
    expect(readPublicFacts("pv_ag", { procedure_en_cours: "oui" })).toEqual({
      procedure_en_cours: "oui",
    });
    expect(readPublicFacts("pv_ag", { procedure_en_cours: "peut-être" })).toEqual({});
    expect(readPublicFacts("reglement_copro", { procedure_en_cours: "oui" })).toEqual({});
  });
});

describe("co-ownership documents for a property said outside one", () => {
  it("each of the three types, read or not", () => {
    const outside = { ...LK1, coOwnership: false };
    for (const type of ["pv_ag", "reglement_copro", "appel_charges"] as const) {
      expect(kinds(outside, [doc(type, null)])).toEqual(["coownership"]);
    }
    expect(kinds(outside, [doc("carnet_entretien", null)])).toEqual([]);
    const [point] = consistencyPoints(outside, [
      doc("pv_ag", null, { title: "PV 2024" }),
      doc("appel_charges", null, { title: "Appel T1" }),
    ]);
    expect(point.documents.map((document) => document.title)).toEqual(["PV 2024", "Appel T1"]);
    expect(consistencySentence(point, "seller")).toBe(
      "Vous avez indiqué «\u00A0Non\u00A0» (pas en copropriété)\u00A0; les documents «\u00A0PV 2024\u00A0», «\u00A0Appel T1\u00A0» sont un document de copropriété.",
    );
  });
});

describe("a document as the engine reads it", () => {
  const analysis = mockAnalysis("dpe", "DPE 2025");
  it("read only when its analysis is done and the document « ok »", () => {
    const base = { id: "x", type: "dpe" as const, title: "DPE", createdAt: "2026-11-01T10:00:00Z" };
    expect(consistencyDocumentOf({ ...base, analysis: { status: "done", analysis } }).read).toEqual(
      {
        date: "2025-03-14",
        publicFacts: {},
        checkedFacts: analysis.checked_facts,
      },
    );
    expect(consistencyDocumentOf({ ...base, analysis: null }).read).toBeNull();
    expect(
      consistencyDocumentOf({ ...base, analysis: { status: "pending", analysis: null } }).read,
    ).toBeNull();
    const illegible = mockAnalysis("dpe", "DPE illisible");
    expect(
      consistencyDocumentOf({ ...base, analysis: { status: "done", analysis: illegible } }).read,
    ).toBeNull();
    // An analysis stored before 2026-12-06: no checked fact, still read.
    const { checked_facts: _dropped, ...older } = analysis;
    expect(
      consistencyDocumentOf({ ...base, analysis: { status: "done", analysis: older } }).read
        ?.checkedFacts,
    ).toEqual({});
  });
});

describe("the checked facts (never public)", () => {
  it("a closed list of keys per type: the DPE, a DDT, the lease", () => {
    expect(CHECKED_FACTS_BY_TYPE.dpe).toEqual([
      "classe_energie",
      "classe_ges",
      "conso_kwh_m2",
      "emissions_kg_m2",
      "surface_m2",
    ]);
    expect(CHECKED_FACTS_BY_TYPE.ddt).toEqual(CHECKED_FACTS_BY_TYPE.dpe);
    expect(CHECKED_FACTS_BY_TYPE.bail).toEqual([
      "nature",
      "loyer_mensuel",
      "depot_garantie",
      "date_effet",
    ]);
    for (const type of Constants.public.Enums.document_type) {
      if (["dpe", "ddt", "bail"].includes(type)) continue;
      expect(readCheckedFacts(type, { classe_energie: "D", nature: "vide" })).toEqual({});
    }
  });

  it("keeps the values of their kind, drops the others", () => {
    expect(
      readCheckedFacts("dpe", {
        classe_energie: "d",
        classe_ges: "D",
        conso_kwh_m2: "215 kWh",
        emissions_kg_m2: 40,
        surface_m2: -3,
        nature: "vide",
      }),
    ).toEqual({ classe_ges: "D", emissions_kg_m2: 40 });
    expect(
      readCheckedFacts("bail", {
        nature: "Location vide",
        loyer_mensuel: 850,
        depot_garantie: 0,
        date_effet: "2024-02-30",
      }),
    ).toEqual({ loyer_mensuel: 850, depot_garantie: 0 });
    expect(readCheckedFacts("bail", { date_effet: "2024-09-01" })).toEqual({
      date_effet: "2024-09-01",
    });
    expect(readCheckedFacts("dpe", "classe D")).toEqual({});
    expect(readCheckedFacts("dpe", null)).toEqual({});
  });

  const answer = (value: Record<string, unknown>) =>
    JSON.stringify({
      type_detected: "dpe",
      date: "2025-03-14",
      key_facts: [{ label: "Classe énergie", value: "D" }],
      points_of_attention: [],
      summary_seller: "Le DPE du logement.",
      summary_buyer: "Le DPE du logement.",
      public_facts: {},
      quality: "ok",
      quality_note: null,
      ...value,
    });

  it("an answer of the model: kept for a document « ok », the key left out when none", () => {
    expect(
      parseDocumentAnalysis(
        answer({ checked_facts: { classe_energie: "D", conso_kwh_m2: "beaucoup" } }),
        "dpe",
      )?.checked_facts,
    ).toEqual({ classe_energie: "D" });
    const none = parseDocumentAnalysis(answer({ checked_facts: { classe_energie: "Z" } }), "dpe");
    expect(none).not.toBeNull();
    expect(none).not.toHaveProperty("checked_facts");
    // A text in place of the object drops the checked facts, never the analysis.
    expect(parseDocumentAnalysis(answer({ checked_facts: "classe D" }), "dpe")).not.toHaveProperty(
      "checked_facts",
    );
    expect(
      parseDocumentAnalysis(
        answer({
          quality: "illegible",
          quality_note: "Flou.",
          checked_facts: { classe_energie: "D" },
        }),
        "dpe",
      ),
    ).not.toHaveProperty("checked_facts");
    // Not a key of the type: left out.
    expect(
      parseDocumentAnalysis(answer({ checked_facts: { classe_energie: "D" } }), "pv_ag"),
    ).not.toHaveProperty("checked_facts");
  });

  it("an analysis read back: checked again; an older one without the key still reads", () => {
    const stored = JSON.parse(answer({ checked_facts: { classe_energie: "D", surface_m2: "68" } }));
    expect(storedDocumentAnalysis(stored, "dpe")?.checked_facts).toEqual({ classe_energie: "D" });
    const older = JSON.parse(answer({}));
    expect(storedDocumentAnalysis(older, "dpe")).toEqual(older);
    expect(documentAnalysisSchema.safeParse(older).success).toBe(true);
  });
});

describe("the model of the tests (AI_MOCK=1)", () => {
  it("reads values that agree with LK-0001: no point", () => {
    const documents = (["dpe", "ddt", "carrez", "appel_charges", "taxe_fonciere"] as const).map(
      (type) =>
        consistencyDocumentOf({
          id: type,
          type,
          title: `${type} test`,
          createdAt: "2026-11-01T10:00:00Z",
          analysis: { status: "done", analysis: mockAnalysis(type, `${type} test`) },
        }),
    );
    expect(consistencyPoints({ ...LK1, carrezM2: 66.5 }, documents)).toEqual([]);
  });

  it("a title with « écart » reads values apart from LK-0001", () => {
    const dpe = mockAnalysis("dpe", "DPE écart test");
    expect(documentAnalysisSchema.safeParse(dpe).success).toBe(true);
    const read = consistencyDocumentOf({
      id: "x",
      type: "dpe",
      title: "DPE écart test",
      createdAt: "2026-11-01T10:00:00Z",
      analysis: { status: "done", analysis: dpe },
    });
    expect(kinds(LK1, [read])).toEqual([
      "dpe_class",
      "ges_class",
      "energy",
      "emissions",
      "surface",
    ]);
    expect(mockAnalysis("dpe", "DPE écart test").public_facts).toEqual({});
    expect(mockAnalysis("carrez", "Carrez ecart").public_facts).toEqual({ surface_carrez: 61.2 });
    expect(mockAnalysis("bail", "Bail 2024").checked_facts).toEqual({
      nature: "vide",
      loyer_mensuel: 850,
      depot_garantie: 850,
      date_effet: "2024-09-01",
    });
    expect(mockAnalysis("pv_ag", "PV").checked_facts).toBeUndefined();
    expect(mockAnalysis("dpe", "DPE illisible").checked_facts).toBeUndefined();
  });
});
