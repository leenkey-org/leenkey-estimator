import { DOCUMENT_ORDER, SALE_FILE_EXTENSIONS, type DocumentType } from "@/lib/config/documents";

// The pieces of a sale file sent to the notary (DECISIONS.md 2026-12-13),
// pure: their order (the order of the checklist, which the database keeps in
// notary_transmissions.document_ids) and the name each one is downloaded
// under, the same on the page of the notary, in the ZIP and in the emails:
// its number, the label of its type, its date when the analysis read one
// (« 05-DPE-2025-03-14.pdf »); never the name of the file in storage nor the
// title typed by the seller. The accepted offer is the piece 1.

/** The DDT goes with the diagnostics: right before the first of them. */
const rank = (type: DocumentType): number =>
  type === "ddt" ? DOCUMENT_ORDER.indexOf("dpe") - 0.5 : DOCUMENT_ORDER.indexOf(type);

/** Documents in the order of the file: by type (checklist), then title, then id. */
export function orderForNotary<T extends { id: string; type: DocumentType; title: string }>(
  documents: readonly T[],
): T[] {
  return [...documents].sort(
    (a, b) =>
      rank(a.type) - rank(b.type) ||
      a.title.localeCompare(b.title, "fr") ||
      a.id.localeCompare(b.id),
  );
}

/** « Titre de propriété » → « Titre-de-propriete »: ASCII letters and digits, case kept. */
export function asciiWords(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const extensionOf = (mime: string): string =>
  (SALE_FILE_EXTENSIONS as Record<string, string>)[mime] ?? "pdf";

/**
 * The name of a piece: « 01-Titre-de-propriete.pdf », « 05-DPE-2025-03-14.pdf »:
 * its number on two digits, its label, its date (YYYY-MM-DD) when known, its
 * extension from its type of file.
 */
export function notaryPieceName(piece: {
  number: number;
  label: string;
  date?: string | null;
  mimeType: string;
}): string {
  const number = String(Math.max(1, Math.trunc(piece.number))).padStart(2, "0");
  const words = asciiWords(piece.label) || "Piece";
  const date = piece.date && DAY.test(piece.date) ? `-${piece.date}` : "";
  return `${number}-${words}${date}.${extensionOf(piece.mimeType)}`;
}

/** The day of a moment in Paris, YYYY-MM-DD (the date of acceptance of an offer). */
export function parisDay(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
