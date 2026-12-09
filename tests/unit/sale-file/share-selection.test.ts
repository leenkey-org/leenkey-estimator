import { describe, expect, it } from "vitest";
import {
  applyPreset,
  newlyShared,
  presetIds,
  sharedDocuments,
  sharedIdsFor,
  shareGroups,
  type ShareableDocument,
} from "@/leenkey/sale-file/share-selection";
import { answerRequestSchema, shareSchema } from "@/lib/validations/sale-file";

// The selective sharing of the documents of a sale (Cédric, DECISIONS.md
// 2026-12-09; contract: « Partage sélectif aux acquéreurs qualifiés »).

const id = (n: number) => `5eed7000-0000-4000-8000-00000000000${n}`;
const CHLOE = "5eed0000-0000-4000-8000-00000000000c";
const DAVID = "5eed0000-0000-4000-8000-00000000000d";

const FILE: (ShareableDocument & { sharedWith: string[] })[] = [
  { id: id(1), type: "pv_ag", title: "PV d'AG 2025", sharedWith: [] },
  { id: id(2), type: "dpe", title: "DPE", sharedWith: [CHLOE] },
  { id: id(3), type: "titre_propriete", title: "Titre de propriété", sharedWith: [] },
  { id: id(4), type: "ddt", title: "Dossier de diagnostics", sharedWith: [CHLOE, DAVID] },
  { id: id(5), type: "autre", title: "Plan", sharedWith: [] },
  { id: id(6), type: "amiante", title: "Amiante", sharedWith: [] },
];
const documents: ShareableDocument[] = FILE.map(({ id, type, title }) => ({ id, type, title }));

describe("what is shared with a buyer", () => {
  it("reads the buyers of each document", () => {
    expect(sharedIdsFor(FILE, CHLOE)).toEqual([id(2), id(4)]);
    expect(sharedIdsFor(FILE, DAVID)).toEqual([id(4)]);
    expect(sharedIdsFor(FILE, "5eed0000-0000-4000-8000-0000000000ff")).toEqual([]);
  });

  it("lists them in the order of the file: the title deed, the DDT, the diagnostics", () => {
    expect(sharedDocuments(documents, [id(2), id(4)]).map((document) => document.title)).toEqual([
      "Dossier de diagnostics",
      "DPE",
    ]);
    expect(sharedDocuments(documents, [])).toEqual([]);
  });
});

describe("the documents by category, as the checklist", () => {
  it("the categories of the file only, each in the order of its types", () => {
    const groups = shareGroups(documents, [id(2)]);
    expect(groups.map((group) => group.category)).toEqual(["property", "coownership", "notary"]);
    expect(groups[0]?.documents.map((document) => document.title)).toEqual([
      "Titre de propriété",
      "Dossier de diagnostics",
      "DPE",
      "Amiante",
    ]);
    expect(groups[1]?.documents.map((document) => document.title)).toEqual(["PV d'AG 2025"]);
    expect(groups[2]?.documents.map((document) => document.title)).toEqual(["Plan"]);
  });

  it("marks what is already shared (« Déjà partagé »)", () => {
    const shared = shareGroups(documents, [id(2)])
      .flatMap((group) => group.documents)
      .filter((document) => document.shared)
      .map((document) => document.id);
    expect(shared).toEqual([id(2)]);
  });

  it("two documents of one type by their title", () => {
    const two: ShareableDocument[] = [
      { id: id(1), type: "pv_ag", title: "PV d'AG 2025" },
      { id: id(2), type: "pv_ag", title: "PV d'AG 2024" },
    ];
    expect(shareGroups(two, [])[0]?.documents.map((document) => document.title)).toEqual([
      "PV d'AG 2024",
      "PV d'AG 2025",
    ]);
  });

  it("nothing for an empty file", () => {
    expect(shareGroups([], [])).toEqual([]);
  });
});

describe("quick choices", () => {
  it("« Tout le dossier »: every document; « Les diagnostics »: the diagnostics and the DDT", () => {
    expect(presetIds(documents, "all")).toEqual(documents.map((document) => document.id));
    expect(presetIds(documents, "diagnostics")).toEqual([id(2), id(4), id(6)]);
    expect(presetIds(documents.slice(0, 1), "diagnostics")).toEqual([]);
  });

  it("tick their documents, what is shared stays ticked", () => {
    expect(applyPreset(documents, [id(1)], "diagnostics").sort()).toEqual(
      [id(1), id(2), id(4), id(6)].sort(),
    );
    expect(applyPreset(documents, [], "all").sort()).toEqual(
      documents.map((document) => document.id).sort(),
    );
  });
});

describe("what the seller confirms", () => {
  it("the documents ticked that are not shared yet, in the order of the file", () => {
    expect(newlyShared(documents, [id(2)], [id(5), id(2), id(1)])).toEqual([id(1), id(5)]);
  });

  it("nothing new when only shared documents are ticked", () => {
    expect(newlyShared(documents, [id(2), id(4)], [id(2), id(4)])).toEqual([]);
  });

  it("never a document outside the file", () => {
    expect(newlyShared(documents, [], ["5eed7000-0000-4000-8000-0000000000ff", id(3)])).toEqual([
      id(3),
    ]);
  });

  it("two chosen documents, then exactly those two", () => {
    const chosen = newlyShared(documents, [], [id(3), id(1)]);
    expect(chosen).toEqual([id(1), id(3)]);
    expect(
      shareSchema.safeParse({ propertyId: id(9), documentIds: chosen, buyerId: CHLOE }).success,
    ).toBe(true);
  });
});

describe("validation of an access request answered", () => {
  const base = { propertyId: id(9), requestId: id(8) };

  it("granted with the documents ticked, or with none (empty file, all shared already)", () => {
    expect(
      answerRequestSchema.safeParse({ ...base, grant: true, documentIds: [id(1), id(3)] }).success,
    ).toBe(true);
    expect(answerRequestSchema.safeParse({ ...base, grant: true, documentIds: [] }).success).toBe(
      true,
    );
    // Without a list: every document of the file, as before (document_access_answer).
    expect(answerRequestSchema.safeParse({ ...base, grant: true }).success).toBe(true);
    expect(answerRequestSchema.safeParse({ ...base, grant: false }).success).toBe(true);
  });

  it("refuses an id that is not one, and more than 200 documents", () => {
    expect(
      answerRequestSchema.safeParse({ ...base, grant: true, documentIds: ["x"] }).success,
    ).toBe(false);
    expect(
      answerRequestSchema.safeParse({
        ...base,
        grant: true,
        documentIds: Array.from({ length: 201 }, () => id(1)),
      }).success,
    ).toBe(false);
  });
});
