import { DIAGNOSTIC_TYPES, DOCUMENT_ORDER, type DocumentType } from "@/lib/config/documents";
import { frReplySources } from "@/lib/i18n/sections/replySources";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import type { DocumentAnalysis } from "@/lib/validations/document-analysis";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { replySources: frReplySources, saleFile: frSaleFile } as const;

const t = fr.replySources;

// What the assistant knows of a property when it suggests a reply to a buyer
// (asked by Cédric on 2026-11-26, DECISIONS.md 2026-11-27): what its seller
// declared (the sheet of the property and its listing), and the documents of
// its sale file, each with the reading aid the assistant already wrote of it
// (L3-05: summary, facts, points), never the file itself. Read with the
// session of the seller, for the seller (property-knowledge-data.ts); pure
// and unit-tested here.
//
// Each source has a reference (A for the declarations, D1, D2… for the
// documents) and a label the model reuses (« DPE déposé le 12/11/2026 »):
// the model says which references it used, and the line « Sources » the
// seller reads is written from the labels kept here, never from words of the
// model.
//
// Bounded: so many characters per document, so many for all the documents,
// in a fixed order (the diagnostics first, then the order of the checklist,
// the most recent first within a type). A document that does not fit is
// still named, without its content: the model may say the seller has it,
// never what it says. A fact is kept whole or left out: half a figure would
// be a false one.
//
// Only the sale file (public.documents): the financing documents and the
// identity documents live in other tables this module never reads.

export const KNOWLEDGE_LIMITS = {
  /** Characters of the content of one document (summary, facts, points). */
  document: 1_400,
  /** Characters of the content of all the documents together. */
  documents: 12_000,
  /** Documents named at most (25 analysed at most per property, ANALYSED_DOCUMENTS_MAX). */
  listed: 30,
  /** The title its seller gave to a document. */
  title: 80,
} as const;

/** The reference of what the seller declared. */
export const DECLARED_REF = "A";

/** A document of the sale file, as its seller reads it. */
export type KnowledgeDocument = {
  id: string;
  propertyId: string;
  type: DocumentType;
  title: string;
  /** When it was filed. */
  createdAt: string;
  /** A DDT: the diagnostics its seller says it holds. */
  covers: readonly DocumentType[];
  /** The buyers it is shared with. */
  sharedWith: readonly string[];
  /** Its analysis when it has one that can be shown; null: pending, failed, not readable. */
  analysis: DocumentAnalysis | null;
};

export type KnowledgeState =
  /** Its analysis is given to the model. */
  | "analysed"
  /** It has an analysis, left out: the budget is spent. */
  | "left_out"
  /** Filed, without a usable analysis (pending, failed, a document to check). */
  | "unread";

export type KnowledgeSource = {
  ref: string;
  kind: "declared" | "document";
  /** What the model calls it (« DPE déposé le 12/11/2026 »). */
  label: string;
  /** What the seller reads in the line « Sources ». */
  shown: string;
  state: KnowledgeState | null;
  /** A document: shared with the buyer of the conversation; null for the declarations. */
  shared: boolean | null;
};

export type PropertyKnowledge = {
  /** The section given to the model, in its own tag. */
  block: string;
  sources: KnowledgeSource[];
  /** Characters of the content of the documents (within KNOWLEDGE_LIMITS.documents). */
  documentChars: number;
};

/** The diagnostics first (a DDT, each diagnostic, the energy audit), then the checklist. */
const TYPE_ORDER: readonly DocumentType[] = [
  "ddt",
  ...DIAGNOSTIC_TYPES,
  "audit_energetique",
  ...DOCUMENT_ORDER.filter(
    (type) => !DIAGNOSTIC_TYPES.includes(type) && type !== "audit_energetique",
  ),
];

/** No tag, no quote, one line: a value of an attribute or a line of the block. */
function line(value: string, max: number): string {
  return Array.from(value.replace(/[<>"]/g, "").replace(/\s+/g, " ").trim()).slice(0, max).join("");
}

const day = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** « DPE déposé le 12/11/2026 »: the type of a document and the day it was filed, in Paris. */
export function sourceLabel(type: DocumentType, createdAt: string): string {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime())
    ? t.filedUndated[type]
    : `${t.filed[type]} ${day.format(date)}`;
}

/**
 * A reference the reply must not carry: the number of a DPE gives the
 * address (CLAUDE.md section 2), a land registry or tax reference names a
 * person. Such a fact of an analysis is not given to the model.
 */
const REFERENCE = /num[ée]ro|n°|r[ée]f[ée]rence|cadastr|identifiant|ademe/i;

/**
 * The content of an analysis as lines, most useful first (the summary, the
 * facts, the points), within `max` characters: a line is kept whole or not
 * at all.
 */
export function analysisLines(analysis: DocumentAnalysis, max: number): string[] {
  const candidates = [
    `Résumé : ${line(analysis.summary_seller, 900)}`,
    ...analysis.key_facts
      .filter((fact) => !REFERENCE.test(fact.label))
      .map((fact) => `Fait relevé : ${line(fact.label, 80)} : ${line(fact.value, 300)}`),
    ...analysis.points_of_attention.map(
      (point) =>
        `Point signalé par le document${point.level === "attention" ? " (attention)" : ""} : ${line(point.text, 400)}`,
    ),
  ];
  const kept: string[] = [];
  let used = 0;
  for (const candidate of candidates) {
    if (used + candidate.length > max) break;
    kept.push(candidate);
    used += candidate.length;
  }
  return kept;
}

/**
 * The documents of one property in the order they are given: the diagnostics
 * first, then the order of the checklist; the most recent first within a
 * type. Never a document of another property, whatever was read.
 */
export function orderedDocuments(
  propertyId: string,
  documents: readonly KnowledgeDocument[],
): KnowledgeDocument[] {
  const rank = (type: DocumentType) => {
    const index = TYPE_ORDER.indexOf(type);
    return index === -1 ? TYPE_ORDER.length : index;
  };
  return documents
    .filter((document) => document.propertyId === propertyId)
    .sort(
      (a, b) =>
        rank(a.type) - rank(b.type) ||
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, KNOWLEDGE_LIMITS.listed);
}

const STATE_WORDS: Record<KnowledgeState, string> = {
  analysed: "analysé",
  left_out: "déposé, analyse non reprise ici",
  unread: "déposé, non analysé",
};

/**
 * What the assistant knows of a property for a reply to one buyer: the block
 * the model reads and its sources. `facts`: what the seller declared
 * (propertyFacts), already data. `buyerId`: the buyer of the conversation,
 * to say which documents are shared with them.
 */
export function buildPropertyKnowledge({
  propertyId,
  facts,
  documents,
  buyerId,
}: {
  propertyId: string;
  facts: string;
  documents: readonly KnowledgeDocument[];
  buyerId: string | null;
}): PropertyKnowledge {
  const sources: KnowledgeSource[] = [
    {
      ref: DECLARED_REF,
      kind: "declared",
      label: t.declared,
      shown: t.declaredShown,
      state: null,
      shared: null,
    },
  ];
  const parts = [
    "<connaissance_du_bien>",
    `<declarations ref="${DECLARED_REF}" source="${t.declared}">`,
    facts,
    "</declarations>",
  ];
  let documentChars = 0;
  orderedDocuments(propertyId, documents).forEach((document, index) => {
    const ref = `D${index + 1}`;
    const label = sourceLabel(document.type, document.createdAt);
    const analysis = document.analysis?.quality === "ok" ? document.analysis : null;
    const lines = analysis
      ? analysisLines(
          analysis,
          Math.min(KNOWLEDGE_LIMITS.document, KNOWLEDGE_LIMITS.documents - documentChars),
        )
      : [];
    const state: KnowledgeState = !analysis
      ? "unread"
      : lines.length === 0
        ? "left_out"
        : "analysed";
    sources.push({
      ref,
      kind: "document",
      label,
      shown: label,
      state,
      // Unknown buyer (the conversation could not be read): no warning either way.
      shared: buyerId === null ? null : document.sharedWith.includes(buyerId),
    });
    const attributes = [
      `ref="${ref}"`,
      `source="${label}"`,
      `type="${line(fr.saleFile.types[document.type], 80)}"`,
      `titre="${line(document.title, KNOWLEDGE_LIMITS.title)}"`,
      `etat="${STATE_WORDS[state]}"`,
    ];
    if (document.covers.length > 0) {
      const covered = document.covers.map((type) => fr.saleFile.types[type]).join(", ");
      attributes.push(`contient_selon_le_vendeur="${line(covered, 400)}"`);
    }
    if (state !== "analysed" || !analysis) {
      parts.push(`<document ${attributes.join(" ")} />`);
      return;
    }
    if (analysis.date) attributes.push(`date_du_document="${analysis.date}"`);
    documentChars += lines.reduce((total, kept) => total + kept.length, 0);
    parts.push(`<document ${attributes.join(" ")}>`, ...lines, "</document>");
  });
  parts.push("</connaissance_du_bien>");
  return { block: parts.join("\n"), sources, documentChars };
}

/** What the seller reads under a suggested reply. */
export type SuggestionSources = {
  /** The sources the reply takes a fact from, as labels of ours. */
  labels: string[];
  /** Those of them that are documents not shared with the buyer. */
  notShared: string[];
};

/**
 * The sources of a reply from the references the model gave: only references
 * of this knowledge, each once, in the order of the knowledge. A document
 * named without its content (not analysed) counts: the reply may say the
 * seller has it.
 */
export function citedSources(
  sources: readonly KnowledgeSource[],
  refs: readonly string[],
): SuggestionSources {
  const cited = sources.filter((source) => refs.includes(source.ref));
  return {
    labels: cited.map((source) => source.shown),
    notShared: cited.filter((source) => source.shared === false).map((source) => source.shown),
  };
}

/** A rough count of the tokens of a French text (about 3.5 characters each), for the reports. */
export function estimatedTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}
