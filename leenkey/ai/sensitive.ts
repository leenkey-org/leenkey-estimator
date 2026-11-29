// What a text given to the model, or written by it, must not carry, checked
// in code (CLAUDE.md sections 2 and 16): a way to reach someone outside the
// messaging, a reference that gives the address of a property or names a
// person (the number of a DPE, a land registry reference, a tax number), the
// name of a person. Pure; used by suggestions.ts (what the model wrote) and
// property-knowledge.ts (what it is given of the documents of a sale).

export const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
export const PHONE = /(?:\+33\s*|\b0)[1-9](?:[\s.-]*\d{2}){4}\b/;

/** The number of a DPE in the register of ADEME (« 2591E0000000A »). */
export const DPE_NUMBER = /\b\d{4}[A-Z]\d{7}[A-Z]?\b/i;

/** A land registry reference: « section AB », « parcelle 123 », « section AB n° 45 ». */
export const CADASTRAL =
  /\b[Ss]ections?\s+(?:n°\s*)?[A-Z]{1,2}\b|\b[Pp]arcelles?\s+(?:n°\s*)?[A-Z]{0,2}\s*\d+/;

/** A French tax number (13 digits) or its name. */
export const TAX_NUMBER = /\b\d{13}\b|num[ée]ro\s+fiscal|identifiant\s+fiscal/i;

/** A person named with their title: « M. Dupont », « Mme Martin ». */
export const PERSON =
  /\b(?:M\.|MM\.|Mme|Mmes|Mlle|Monsieur|Madame|Mademoiselle|Ma[îi]tre|Me)\s+[A-ZÀ-Ý]/;

/** A date written in a text: « 14/03/2025 », « 2025-03-14 », « 14 mars 2025 », « mars 2025 ». */
export const DATE =
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+\d{4}\b/i;

/** What no text given to the model about a document may carry, whatever its type. */
export function carriesReference(text: string): boolean {
  return [EMAIL, PHONE, DPE_NUMBER, CADASTRAL, TAX_NUMBER, PERSON].some((pattern) =>
    pattern.test(text),
  );
}
