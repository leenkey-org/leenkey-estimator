import {
  DDT_TYPE,
  DIAGNOSTIC_TYPES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY,
  DOCUMENT_ORDER,
  DOCUMENT_STAGE,
  DOCUMENT_STAGES,
  EXEMPTIBLE_DOCUMENTS,
  NOTARY_FILE_STAGES,
  RENTAL_DOCUMENTS,
  type DiagnosticRequirement,
  type DocumentCategory,
  type DocumentStage,
  type DocumentType,
  type PropertyType,
} from "@/lib/config/documents";
import { lineFreshness, parisDay, type LineFreshness } from "./freshness";

// The checklist of the sale file (L3-04, SPEC-V2 15), pure and unit-tested:
// from what the rules ask of the property (diagnostic_requirements: required,
// optional or not applicable, and the validity of each type; DECISIONS.md
// 2026-11-27, the rules are data changed in /admin/diagnostics), its
// documents and its « Non concerné », the lines by category (« Documents du
// bien », « Documents de copropriété », « Documents pour le notaire »), each
// with the stage it is needed for, the progress of each category and of each
// stage (« 3 sur 5 »), the stage to work on now, the count « Dossier
// notaire : 12 / 18 pièces » and whether the notary file is complete
// (DECISIONS.md 2026-11-23). A document « Non concerné » counts as present.
// A line whose most recent dated document is older than the validity of its
// type reads « À actualiser » (L3-05), « À actualiser bientôt » within 30
// days of its end, and the minutes of the general meetings « incomplet »
// (avenant n° 2, DECISIONS.md 2026-12-08, leenkey/sale-file/freshness.ts):
// it still counts as present, and nothing is said of its legal validity.
//
// The DDT (DECISIONS.md 2026-11-23, level A): the one file of the
// diagnostician is never a line. Each diagnostic line it covers
// (`covers`, said by its seller) counts as filed, in every count; removed,
// its lines go back to what they were. « À actualiser » is read from the
// documents of the line itself, never from a DDT: its date is the one of a
// whole file, not of each diagnostic.

export type FiledDocument = {
  id: string;
  type: DocumentType;
  title: string;
  createdAt: string;
  /** The date the analysis read in the document (YYYY-MM-DD), when it read one. */
  documentDate?: string | null;
  /** A DDT: the diagnostics its seller says it holds. */
  covers?: readonly DocumentType[];
};
export type Exemption = { type: DocumentType; reason: string };

/** What the rules in force ask of a property for one type (diagnostic_requirements). */
export type RequirementLine = {
  type: DocumentType;
  requirement: DiagnosticRequirement;
  /** « À actualiser » after so many months; null: the type does not age. */
  validityMonths: number | null;
};

/**
 * The property of a checklist: its type, whether it is sold rented (its
 * rental documents are asked, DECISIONS.md 2026-12-05), and what the rules
 * ask of it.
 */
export type ChecklistProperty = {
  type: PropertyType | null;
  rented: boolean;
  requirements: readonly RequirementLine[];
};

/** The types of a requirement, in the order of the checklist. */
const typesOf = (property: ChecklistProperty, requirement: DiagnosticRequirement) => {
  const asked = new Set(
    property.requirements
      .filter((line) => line.requirement === requirement)
      .map((line) => line.type),
  );
  return DOCUMENT_ORDER.filter((type) => asked.has(type));
};

/**
 * The documents asked of the property (required), in the order of the
 * checklist: what the rules ask, and the rental documents of a property sold
 * rented (never a rule: they hold no transition back).
 */
export const requiredTypes = (property: ChecklistProperty) => {
  const asked = typesOf(property, "required");
  return property.rented
    ? DOCUMENT_ORDER.filter((type) => asked.includes(type) || RENTAL_DOCUMENTS.includes(type))
    : asked;
};

/**
 * The diagnostics a DDT may cover on a property: its required diagnostic
 * lines, in the order of the checklist.
 */
export const ddtDiagnostics = (property: ChecklistProperty) =>
  requiredTypes(property).filter((type) => DIAGNOSTIC_TYPES.includes(type));

export type ChecklistLine = {
  type: DocumentType;
  /** Asked for this property: counted in its category and its stage. */
  required: boolean;
  exemptible: boolean;
  /** When it is needed. */
  stage: DocumentStage;
  /** `missing` on a line that is not required: offered, not asked for. */
  state: "filed" | "exempt" | "missing";
  documents: FiledDocument[];
  /** The DDT of the property that cover this line (« Fourni dans votre DDT »). */
  coveredBy: FiledDocument[];
  reason: string | null;
  /**
   * « À actualiser », « À actualiser bientôt » or « incomplet », with the
   * date read, the end computed once (« valable jusqu'au … ») and why; null
   * otherwise (no date read, a type that does not age, a recent document).
   */
  freshness: LineFreshness | null;
};

/** Of the documents asked for: how many are filed or « Non concerné ». */
export type Progress = { done: number; total: number };

export type ChecklistGroup = Progress & { category: DocumentCategory; lines: ChecklistLine[] };

export type ChecklistStage = Progress & {
  stage: DocumentStage;
  /** The documents asked for at this stage, neither filed nor « Non concerné ». */
  missing: DocumentType[];
};

export type Checklist = {
  groups: ChecklistGroup[];
  /** The DDT of the property, the oldest first: one file for several diagnostic lines. */
  ddt: FiledDocument[];
  /** The three stages, in their order; `total` is 0 when nothing is asked for at one. */
  stages: ChecklistStage[];
  /** The first stage with a document to file; null once nothing is missing. */
  currentStage: DocumentStage | null;
  /** The notary file: the documents of its stages (NOTARY_FILE_STAGES) filed or « Non concerné ». */
  done: number;
  total: number;
  complete: boolean;
};

/** The progress of some lines: of those asked for, how many are filed or « Non concerné ». */
export function checklistProgress(lines: readonly ChecklistLine[]): Progress {
  const asked = lines.filter((line) => line.required);
  return { done: asked.filter((line) => line.state !== "missing").length, total: asked.length };
}

export function buildChecklist(
  property: ChecklistProperty,
  documents: readonly FiledDocument[],
  exemptions: readonly Exemption[],
  /** The property is not subject to the DPE (L1-65): its reason; the DPE counts as « Non concerné ». */
  dpeExemption: string | null = null,
  now: Date = new Date(),
): Checklist {
  const required = requiredTypes(property);
  const monthsOf = new Map(property.requirements.map((line) => [line.type, line.validityMonths]));
  const reasonOf = new Map(exemptions.map((exemption) => [exemption.type, exemption.reason]));
  const today = parisDay(now);
  // What is asked for, then what is offered (« Facultatif »), then what the
  // seller filed besides, each in the order of the checklist.
  const offered = typesOf(property, "optional");
  const ddt = documents.filter((document) => document.type === DDT_TYPE);
  const filedTypes = new Set(documents.map((document) => document.type));
  const extra = DOCUMENT_ORDER.filter(
    (type) => filedTypes.has(type) && !required.includes(type) && !offered.includes(type),
  );
  const lines: ChecklistLine[] = [...required, ...offered, ...extra].map((type) => {
    const filed = documents.filter((document) => document.type === type);
    // Only a diagnostic is covered, whatever a row says.
    const coveredBy = DIAGNOSTIC_TYPES.includes(type)
      ? ddt.filter((document) => document.covers?.includes(type))
      : [];
    const exemptible = EXEMPTIBLE_DOCUMENTS.includes(type) && required.includes(type);
    const reason =
      type === "dpe" && required.includes(type)
        ? dpeExemption
        : exemptible
          ? (reasonOf.get(type) ?? null)
          : null;
    return {
      type,
      required: required.includes(type),
      exemptible,
      stage: DOCUMENT_STAGE[type],
      // A file, its own or the DDT, wins over « Non concerné ».
      state:
        filed.length > 0 || coveredBy.length > 0 ? "filed" : reason !== null ? "exempt" : "missing",
      documents: filed,
      coveredBy,
      reason,
      // The most recent document of the line: one recent document is enough.
      freshness: lineFreshness(
        {
          type,
          documents: filed,
          validityMonths: monthsOf.get(type) ?? null,
          required: required.includes(type),
        },
        today,
      ),
    };
  });
  const stages: ChecklistStage[] = DOCUMENT_STAGES.map((stage) => {
    const ofStage = lines.filter((line) => line.stage === stage);
    return {
      stage,
      ...checklistProgress(ofStage),
      missing: ofStage
        .filter((line) => line.required && line.state === "missing")
        .map((line) => line.type),
    };
  });
  const notary = checklistProgress(lines.filter((line) => NOTARY_FILE_STAGES.includes(line.stage)));
  return {
    groups: DOCUMENT_CATEGORIES.map((category) => {
      const ofCategory = lines.filter((line) => DOCUMENT_CATEGORY[line.type] === category);
      return { category, lines: ofCategory, ...checklistProgress(ofCategory) };
    }).filter((group) => group.lines.length > 0),
    ddt,
    stages,
    currentStage: stages.find((stage) => stage.missing.length > 0)?.stage ?? null,
    ...notary,
    complete: notary.total > 0 && notary.done === notary.total,
  };
}

/**
 * The diagnostics ticked at first in « Déposer mon DDT »: the diagnostic
 * lines of the property, without those « Non concerné » (the reason of the
 * seller, or a property not subject to the DPE): a DDT does not hold what
 * does not apply. The seller can still tick them.
 */
export function ddtInitialCoverage(
  checklist: Checklist,
  diagnostics: readonly DocumentType[],
): DocumentType[] {
  const exempt = new Set(
    checklist.groups
      .flatMap((group) => group.lines)
      .filter((line) => line.state === "exempt")
      .map((line) => line.type),
  );
  return diagnostics.filter((type) => !exempt.has(type));
}

/** The first bytes of a file say what it is, whatever its name: null when it is none of the three. */
export function sniffSaleFile(
  head: Uint8Array,
): "application/pdf" | "image/jpeg" | "image/png" | null {
  // The images first, by their signature: a picture may hold « %PDF- » in its first bytes.
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
    return "image/png";
  }
  const text = new TextDecoder("latin1").decode(head.subarray(0, 1024));
  return text.includes("%PDF-") ? "application/pdf" : null;
}
