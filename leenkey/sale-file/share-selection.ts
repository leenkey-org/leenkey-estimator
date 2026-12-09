// The selective sharing of the documents of a sale (Cédric, DECISIONS.md
// 2026-12-09; contract: « Partage sélectif aux acquéreurs qualifiés »): what
// is shared with a buyer, the list a seller ticks before sharing or before
// granting an access request, grouped by category, and its quick choices
// (« Tout le dossier », « Les diagnostics »). Plain functions, for the dialog
// and for the page; the database checks the rest (document_share).

import {
  DDT_TYPE,
  DIAGNOSTIC_TYPES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY,
  type DocumentCategory,
  type DocumentType,
} from "@/lib/config/documents";

/** A document of the file as the share dialog needs it. */
export type ShareableDocument = { id: string; type: DocumentType; title: string };

/** The quick choices of the dialog. */
export type SharePreset = "all" | "diagnostics";

/** The order of the types in the checklist, the DDT among the diagnostics. */
const TYPE_ORDER = Object.keys(DOCUMENT_CATEGORY) as DocumentType[];

/** The DDT holds diagnostics: it is shared with them. */
const isDiagnostic = (type: DocumentType) => DIAGNOSTIC_TYPES.includes(type) || type === DDT_TYPE;

/** The ids of the documents of the file shared with a buyer, from `sharedWith` of each. */
export function sharedIdsFor(
  documents: readonly { id: string; sharedWith: readonly string[] }[],
  buyerId: string,
): string[] {
  return documents.filter((document) => document.sharedWith.includes(buyerId)).map(({ id }) => id);
}

/**
 * The documents by category, in the order of the checklist (« Documents du
 * bien », « de copropriété », « Location », « pour le notaire »), each in the
 * order of its type then of its title; a category without a document is left
 * out. `shared`: already shared with the buyer (« Déjà partagé »).
 */
export function shareGroups(
  documents: readonly ShareableDocument[],
  sharedIds: readonly string[],
): {
  category: DocumentCategory;
  documents: (ShareableDocument & { shared: boolean })[];
}[] {
  const sorted = [...documents].sort(
    (a, b) =>
      TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
      a.title.localeCompare(b.title, "fr"),
  );
  return DOCUMENT_CATEGORIES.map((category) => ({
    category,
    documents: sorted
      .filter((document) => DOCUMENT_CATEGORY[document.type] === category)
      .map((document) => ({ ...document, shared: sharedIds.includes(document.id) })),
  })).filter((group) => group.documents.length > 0);
}

/** The ids a quick choice ticks: every document, or the diagnostics and the DDT. */
export function presetIds(documents: readonly ShareableDocument[], preset: SharePreset): string[] {
  return documents
    .filter((document) => preset === "all" || isDiagnostic(document.type))
    .map(({ id }) => id);
}

/**
 * The selection after a quick choice: what is already shared stays ticked
 * (it is unshared from the list of the buyer, « Retirer le partage »), and
 * the documents of the choice are ticked.
 */
export function applyPreset(
  documents: readonly ShareableDocument[],
  sharedIds: readonly string[],
  preset: SharePreset,
): string[] {
  return [...new Set([...sharedIds, ...presetIds(documents, preset)])];
}

/**
 * What the seller confirms: the documents ticked that are not shared yet,
 * in the order of the file. Never a document outside it.
 */
export function newlyShared(
  documents: readonly ShareableDocument[],
  sharedIds: readonly string[],
  selected: readonly string[],
): string[] {
  return documents
    .filter((document) => selected.includes(document.id) && !sharedIds.includes(document.id))
    .map(({ id }) => id);
}

/** The documents shared with a buyer, in the order of the file: their list on the page. */
export function sharedDocuments<T extends ShareableDocument>(
  documents: readonly T[],
  sharedIds: readonly string[],
): T[] {
  return shareGroups(documents, sharedIds).flatMap((group) =>
    group.documents
      .filter((document) => document.shared)
      .flatMap((document) => documents.filter((item) => item.id === document.id)),
  );
}
