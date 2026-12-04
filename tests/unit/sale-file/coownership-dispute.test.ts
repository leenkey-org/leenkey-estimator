import { describe, expect, it } from "vitest";
import { coownershipDisputeCheck } from "@/leenkey/sale-file/coownership-dispute";
import { readPublicFacts } from "@/lib/validations/document-analysis";

// DECISIONS.md 2026-12-04: the dispute said by the seller against the
// minutes of the general meetings read by the assistant.

const withDispute = { id: "a", title: "PV AG 2025", facts: { procedure_en_cours: "oui" as const } };
const without = { id: "b", title: "PV AG 2024", facts: { procedure_en_cours: "non" as const } };
const silent = { id: "c", title: "PV AG 2023", facts: { travaux_votes: "oui" as const } };
const pending = { id: "d", title: "PV AG 2022", facts: null };

describe("dispute in the co-ownership", () => {
  it("says nothing outside a co-ownership", () => {
    expect(coownershipDisputeCheck(false, false, [withDispute])).toBeNull();
  });

  it("says nothing before minutes are read, nor when they agree", () => {
    expect(coownershipDisputeCheck(true, false, [])).toBeNull();
    expect(coownershipDisputeCheck(true, false, [pending])).toBeNull();
    expect(coownershipDisputeCheck(true, false, [without, silent])).toBeNull();
    expect(coownershipDisputeCheck(true, true, [withDispute, without])).toBeNull();
    expect(coownershipDisputeCheck(true, null, [without])).toBeNull();
  });

  it("points to the minutes that mention a procedure when the seller said « Non » or nothing", () => {
    expect(coownershipDisputeCheck(true, false, [withDispute, without])).toEqual({
      kind: "mentioned",
      declared: false,
      documents: [{ id: "a", title: "PV AG 2025" }],
    });
    expect(coownershipDisputeCheck(true, null, [withDispute])).toMatchObject({
      kind: "mentioned",
      declared: null,
    });
  });

  it("says when the seller said « Oui » and no minutes read mention one", () => {
    expect(coownershipDisputeCheck(true, true, [without, silent, pending])).toEqual({
      kind: "not_found",
      documents: [
        { id: "b", title: "PV AG 2024" },
        { id: "c", title: "PV AG 2023" },
      ],
    });
  });

  it("is a public fact of the minutes only, oui or non", () => {
    expect(readPublicFacts("pv_ag", { procedure_en_cours: "oui" })).toEqual({
      procedure_en_cours: "oui",
    });
    expect(readPublicFacts("pv_ag", { procedure_en_cours: "peut-être" })).toEqual({});
    expect(readPublicFacts("reglement_copro", { procedure_en_cours: "oui" })).toEqual({});
  });
});
