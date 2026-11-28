import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { diagnosticsRefusal, DIAGNOSTIC_ERROR_CODES } =
  await import("@/leenkey/sale-file/diagnostic-refusal");
const { blockingAt, saleFileGates, checklistPropertyOf } =
  await import("@/leenkey/sale-file/requirements");
const { ruleSummary, splitVersions } = await import("@/leenkey/admin/diagnostics/rules");
const { diagnosticRuleSchema } = await import("@/lib/validations/admin-diagnostics");
const { buildChecklist } = await import("@/leenkey/sale-file/checklist");

type Row = Parameters<typeof blockingAt>[0][number];
type Rule = Parameters<typeof ruleSummary>[0];

// The rules of the diagnostics as data (DECISIONS.md 2026-11-27): what the
// application reads of diagnostic_requirements, the refusals of the
// transitions, the versions shown in the back office, the form checked.

const row = (over: Partial<Row>): Row => ({
  type: "dpe",
  requirement: "required",
  blockingStage: "none",
  validityMonths: null,
  partOfDdt: true,
  filed: false,
  exempt: false,
  expired: false,
  satisfied: false,
  ...over,
});

describe("refusals of the transitions", () => {
  it("one SQLSTATE per stage, the diagnostics in DETAIL, in their order", () => {
    expect(DIAGNOSTIC_ERROR_CODES).toEqual({
      publication: "LKD01",
      first_visit: "LKD02",
      offer: "LKD03",
      agreement: "LKD04",
    });
    expect(diagnosticsRefusal({ code: "LKD01", details: "dpe" }, "publication")).toEqual(["dpe"]);
    expect(
      diagnosticsRefusal({ code: "LKD02", details: "amiante,erp, carrez" }, "first_visit"),
    ).toEqual(["amiante", "erp", "carrez"]);
    // Another stage, another code, nothing: not this refusal.
    expect(diagnosticsRefusal({ code: "LKD02", details: "dpe" }, "publication")).toBeNull();
    expect(diagnosticsRefusal({ code: "22023", details: null }, "first_visit")).toBeNull();
    expect(diagnosticsRefusal(null, "first_visit")).toBeNull();
    // An unknown value is left out.
    expect(diagnosticsRefusal({ code: "LKD01", details: "dpe,nope" }, "publication")).toEqual([
      "dpe",
    ]);
  });
});

describe("what holds a stage back", () => {
  const rows: Row[] = [
    row({ type: "dpe", blockingStage: "publication" }),
    row({ type: "amiante", blockingStage: "first_visit" }),
    row({ type: "gaz", blockingStage: "first_visit", exempt: true, satisfied: true }),
    row({ type: "erp", blockingStage: "first_visit", filed: true, satisfied: true }),
    row({ type: "titre_propriete", partOfDdt: false }),
    row({ type: "audit_energetique", requirement: "optional", satisfied: true, partOfDdt: false }),
    row({ type: "carrez", requirement: "not_applicable", satisfied: true }),
  ];
  it("a stage, and the earlier ones", () => {
    expect(blockingAt(rows, "publication")).toEqual(["dpe"]);
    expect(blockingAt(rows, "first_visit")).toEqual(["dpe", "amiante"]);
    expect(blockingAt(rows, "agreement")).toEqual(["dpe", "amiante"]);
  });
  it("the gates of the seller: the two stages, what a DDT may cover", () => {
    expect(saleFileGates(rows, false)).toEqual({
      publication: ["dpe"],
      firstVisit: ["dpe", "amiante"],
      coverable: ["dpe", "amiante", "gaz", "erp"],
      hasDdt: false,
    });
  });
  it("the checklist reads the requirements and the validity of the rules", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const property = checklistPropertyOf("maison", [
      row({ type: "dpe", validityMonths: 120 }),
      row({ type: "audit_energetique", requirement: "optional" }),
      row({ type: "carrez", requirement: "not_applicable" }),
    ]);
    const checklist = buildChecklist(
      property,
      [
        {
          id: "d1",
          type: "dpe",
          title: "DPE",
          createdAt: now.toISOString(),
          documentDate: "2015-01-01",
        },
      ],
      [],
      null,
      now,
    );
    const lines = checklist.groups.flatMap((group) => group.lines);
    expect(lines.map((line) => [line.type, line.required])).toEqual([
      ["dpe", true],
      ["audit_energetique", false],
    ]);
    expect(lines[0]?.toRefresh).toEqual({ date: "2015-01-01", months: 120 });
    expect(checklist.total).toBe(1);
  });
});

const rule = (over: Partial<Rule>): Rule => ({
  id: "r1",
  diagnostic: "audit_energetique",
  propertyTypes: ["appartement", "maison", "autre"],
  coownership: false,
  dpeClasses: ["E", "F", "G"],
  dpeKinds: ["logement"],
  dpeExempt: false,
  builtBefore: null,
  builtFrom: null,
  requirement: "required",
  otherwise: "optional",
  blockingStage: "none",
  validityMonths: null,
  effectiveFrom: null,
  effectiveTo: null,
  authorName: null,
  authorId: null,
  note: null,
  ...over,
});

describe("the versions in the back office", () => {
  it("a version in words", () => {
    expect(ruleSummary(rule({}))).toEqual([
      "Obligatoire · Pour : Appartement, Maison, Autre bien · hors copropriété · soumis au DPE · DPE classé E, F, G · DPE logement",
      "Sinon : facultatif",
      "Autres types de biens : non applicable",
    ]);
    expect(
      ruleSummary(
        rule({
          propertyTypes: ["appartement", "maison", "terrain", "autre"],
          coownership: null,
          dpeClasses: null,
          dpeKinds: null,
          dpeExempt: null,
          otherwise: "not_applicable",
        }),
      ),
    ).toEqual(["Obligatoire"]);
  });
  it("in force, programmée, past", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const origin = rule({ id: "a", effectiveTo: "2026-11-27T10:00:00Z" });
    const current = rule({
      id: "b",
      effectiveFrom: "2026-11-27T10:00:00Z",
      effectiveTo: "2026-12-01T00:00:00Z",
    });
    const next = rule({ id: "c", effectiveFrom: "2026-12-01T00:00:00Z" });
    expect(splitVersions([next, origin, current], now)).toEqual({
      current,
      next,
      past: [origin],
    });
  });
});

describe("the form of a version", () => {
  const valid = {
    diagnostic: "dpe",
    from: "2026-12-01",
    propertyTypes: ["maison"],
    coownership: null,
    dpeExempt: null,
    dpeClasses: [],
    dpeKinds: [],
    builtBefore: null,
    builtFrom: null,
    requirement: "required",
    otherwise: "not_applicable",
    blockingStage: "publication",
    validityMonths: 120,
    note: "",
  };
  it("fixed fields, never free JSON", () => {
    expect(diagnosticRuleSchema.safeParse(valid).success).toBe(true);
    expect(diagnosticRuleSchema.safeParse({ ...valid, diagnostic: "ddt" }).success).toBe(false);
    expect(diagnosticRuleSchema.safeParse({ ...valid, propertyTypes: [] }).success).toBe(false);
    expect(diagnosticRuleSchema.safeParse({ ...valid, dpeClasses: ["H"] }).success).toBe(false);
    expect(
      diagnosticRuleSchema.safeParse({ ...valid, builtBefore: 1949, builtFrom: 1997 }).success,
    ).toBe(false);
    expect(diagnosticRuleSchema.safeParse({ ...valid, conditions: "{}" }).success).toBe(true);
  });
  it("only a required diagnostic blocks", () => {
    const parsed = diagnosticRuleSchema.safeParse({
      ...valid,
      requirement: "optional",
      blockingStage: "first_visit",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("blocking");
  });
});
