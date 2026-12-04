import type { PublicFacts } from "@/lib/validations/document-analysis";

// The dispute in the co-ownership (Cédric, 2026-12-03; DECISIONS.md
// 2026-12-04): what the seller says at step 2 (« Un litige est-il en cours
// dans la copropriété ? ») against what the analysis of the minutes of the
// general meetings reads (public fact procedure_en_cours). The assistant
// reads, it does not judge: a difference is a point to check, never a fault.

type AnalysedDocument = {
  id: string;
  title: string;
  /** The public facts of its analysis, when it is done and readable. */
  facts: PublicFacts | null;
};

export type DisputeCheck =
  /** Said « Non » or not said, and minutes read mention a procedure. */
  | { kind: "mentioned"; declared: false | null; documents: { id: string; title: string }[] }
  /** Said « Oui », and no minutes read mention one. */
  | { kind: "not_found"; documents: { id: string; title: string }[] }
  | null;

/**
 * What to say to the seller: nothing outside a co-ownership, nothing before
 * minutes are analysed, nothing when the two agree.
 */
export function coownershipDisputeCheck(
  inCoOwnership: boolean,
  declared: boolean | null,
  minutes: readonly AnalysedDocument[],
): DisputeCheck {
  if (!inCoOwnership) return null;
  const read = minutes.filter((document) => document.facts !== null);
  const mentioning = read.filter((document) => document.facts?.procedure_en_cours === "oui");
  const pick = (documents: readonly AnalysedDocument[]) =>
    documents.map(({ id, title }) => ({ id, title }));
  if (mentioning.length > 0 && declared !== true) {
    return { kind: "mentioned", declared, documents: pick(mentioning) };
  }
  if (declared === true && read.length > 0 && mentioning.length === 0) {
    return { kind: "not_found", documents: pick(read) };
  }
  return null;
}
