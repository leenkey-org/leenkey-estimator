import { DIAGNOSTIC_TYPES, DOCUMENT_ORDER, type DocumentType } from "@/lib/config/documents";
import { frReplySources } from "@/lib/i18n/sections/replySources";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import type { DocumentAnalysis } from "@/lib/validations/document-analysis";
import { DATE, carriesReference } from "./sensitive";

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
// Bounded: so many characters per document and for all the documents, its
// tag counted (type, title, the diagnostics of a DDT, dates), in a fixed
// order (the diagnostics first, then the order of the checklist, the most
// recent first within a type). A document whose content does not fit is
// still named, without it: the model may say the seller has it, never what
// it says; beyond the total, the documents left are counted in one line. A
// fact is kept whole or left out: half a figure would be a false one.
//
// What is given of an analysis is the summary written for a buyer, its facts
// and its points, less what must never reach a buyer through a reply
// (CLAUDE.md section 2): the date and the validity of a DPE (they give its
// address; a DDT holds one), the number of a DPE, a land registry
// reference, a tax number, an email, a phone number, a person named. Of a
// title deed, only that the seller has it (price paid, names, notary).
//
// Only the sale file (public.documents): the financing documents and the
// identity documents live in other tables this module never reads.

export const KNOWLEDGE_LIMITS = {
  /** Characters of one document, its tag counted. */
  document: 1_400,
  /** Characters of all the documents together, their tags counted. */
  documents: 12_000,
  /** Documents named at most (25 analysed at most per property, ANALYSED_DOCUMENTS_MAX). */
  listed: 30,
  /** The title its seller gave to a document. */
  title: 80,
  /** The diagnostics a DDT says it holds, named at most. */
  covers: 12,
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
  /** It has an analysis, left out: the budget is spent, or its type is never given (a title deed). */
  | "left_out"
  /** Filed, without a usable analysis (pending, failed, a document to check). */
  | "unread";

export type KnowledgeSource = {
  ref: string;
  kind: "declared" | "document";
  /** What the model calls it (« Diagnostic électricité déposé le 12/11/2026 »). */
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
  /** Characters of the documents, their tags counted (within KNOWLEDGE_LIMITS.documents). */
  documentChars: number;
  /** Documents beyond the total, counted in one line. */
  notListed: number;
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

/** A DPE, or a DDT that holds one: its date never reaches the model. */
const DATED_DPE: readonly DocumentType[] = ["dpe", "ddt"];

/** Of these, only that the seller has them: never their content. */
const NAMED_ONLY: readonly DocumentType[] = ["titre_propriete"];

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

/**
 * « Diagnostic électricité déposé le 12/11/2026 »: the type of a document and
 * the day it was filed on Leenkey, in Paris. A DPE, or a DDT, without the
 * day: it may be the day the DPE was made, which is never public.
 */
export function sourceLabel(type: DocumentType, createdAt: string): string {
  const date = new Date(createdAt);
  return DATED_DPE.includes(type) || Number.isNaN(date.getTime())
    ? t.filedUndated[type]
    : `${t.filed[type]} ${day.format(date)}`;
}

/**
 * A fact whose label is a reference (the number of a DPE gives the address,
 * CLAUDE.md section 2; a land registry or tax reference names a person) or
 * a person (a name, an owner, a notary, an address).
 */
const REFERENCE_LABEL =
  /num[ée]ro|n°|r[ée]f[ée]rence|cadastr|identifiant|ademe|\bnoms?\b|propri[ée]taire|redevable|titulaire|notaire|acqu[ée]reur|vendeur|client|signataire|adresse|naissance/i;

/** Of a DPE or a DDT: a fact about its date or its validity. */
const DPE_DATE_LABEL = /date.*(?:r[ée]alisation|[ée]tablissement|visite)|validit/i;

/** A text about a document that may be given: no reference, and for a DPE or a DDT no date. */
function givable(text: string, type: DocumentType): boolean {
  if (carriesReference(text)) return false;
  return !(DATED_DPE.includes(type) && (DATE.test(text) || /validit|valable/i.test(text)));
}

/** The sentences of a summary that may be given. */
function summaryOf(summary: string, type: DocumentType): string {
  return (
    summary
      // Not after a title (« M. Dupont »): the name stays in its sentence.
      .split(/(?<=(?<!\b(?:M|MM|Me|Mme|Mlle|Dr|St))[.!?])\s+/)
      .filter((sentence) => sentence.trim() !== "" && givable(sentence, type))
      .join(" ")
  );
}

/**
 * The content of an analysis as lines, most useful first (the summary for a
 * buyer, the facts, the points), less what may never be given, within `max`
 * characters (each line and its line break): a line is kept whole or not at
 * all.
 */
export function analysisLines(
  analysis: DocumentAnalysis,
  max: number,
  type: DocumentType,
): string[] {
  if (NAMED_ONLY.includes(type)) return [];
  const summary = line(summaryOf(analysis.summary_buyer ?? "", type), 900);
  const candidates = [
    ...(summary ? [`Résumé : ${summary}`] : []),
    ...analysis.key_facts
      .filter(
        (fact) =>
          !REFERENCE_LABEL.test(fact.label) &&
          !(DATED_DPE.includes(type) && DPE_DATE_LABEL.test(fact.label)) &&
          givable(`${fact.label} ${fact.value}`, type),
      )
      .map((fact) => `Fait relevé : ${line(fact.label, 80)} : ${line(fact.value, 300)}`),
    ...analysis.points_of_attention
      .filter((point) => givable(point.text, type))
      .map(
        (point) =>
          `Point signalé par le document${point.level === "attention" ? " (attention)" : ""} : ${line(point.text, 400)}`,
      ),
  ];
  const kept: string[] = [];
  let used = 0;
  for (const candidate of candidates) {
    if (used + candidate.length + 1 > max) break;
    kept.push(candidate);
    used += candidate.length + 1;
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

/** Characters of lines joined by line breaks, each break counted. */
const sizeOf = (lines: readonly string[]) =>
  lines.reduce((total, row) => total + row.length + 1, 0);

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
  const ordered = orderedDocuments(propertyId, documents);
  // Beyond the documents named at most: counted with those beyond the total.
  let notListed =
    documents.filter((document) => document.propertyId === propertyId).length - ordered.length;
  for (const document of ordered) {
    const left = KNOWLEDGE_LIMITS.documents - documentChars;
    const ref = `D${sources.length}`;
    const label = sourceLabel(document.type, document.createdAt);
    const attributes = [
      `ref="${ref}"`,
      `source="${label}"`,
      `type="${line(fr.saleFile.types[document.type], 80)}"`,
      // A DPE titled with its date (« DPE du 14/03/2025 »): the date is not given.
      `titre="${line(DATED_DPE.includes(document.type) ? document.title.replace(new RegExp(DATE.source, "gi"), "…") : document.title, KNOWLEDGE_LIMITS.title)}"`,
    ];
    if (document.covers.length > 0) {
      const covered = document.covers
        .slice(0, KNOWLEDGE_LIMITS.covers)
        .map((type) => fr.saleFile.types[type])
        .join(", ");
      attributes.push(`contient_selon_le_vendeur="${line(covered, 400)}"`);
    }
    const analysis = document.analysis?.quality === "ok" ? document.analysis : null;
    const named = (state: KnowledgeState) =>
      `<document ${[...attributes, `etat="${STATE_WORDS[state]}"`].join(" ")} />`;
    // With its content: its tags and lines within the budget of a document and what is left.
    let given: string[] | null = null;
    if (analysis && !NAMED_ONLY.includes(document.type)) {
      const dated =
        analysis.date && !DATED_DPE.includes(document.type)
          ? [`date_du_document="${line(analysis.date, 10)}"`]
          : [];
      const open = `<document ${[...attributes, `etat="${STATE_WORDS.analysed}"`, ...dated].join(" ")}>`;
      const close = "</document>";
      const room = Math.min(KNOWLEDGE_LIMITS.document, left) - sizeOf([open, close]);
      const lines = room > 0 ? analysisLines(analysis, room, document.type) : [];
      if (lines.length > 0) given = [open, ...lines, close];
    }
    const state: KnowledgeState = given ? "analysed" : analysis ? "left_out" : "unread";
    const rows = given ?? [named(state)];
    if (sizeOf(rows) > left) {
      notListed += 1;
      continue;
    }
    documentChars += sizeOf(rows);
    parts.push(...rows);
    sources.push({
      ref,
      kind: "document",
      label,
      shown: label,
      state,
      // Unknown buyer (the conversation could not be read): no warning either way.
      shared: buyerId === null ? null : document.sharedWith.includes(buyerId),
    });
  }
  if (notListed > 0) {
    parts.push(`<autres_documents nombre="${notListed}" etat="déposés, non repris ici" />`);
  }
  parts.push("</connaissance_du_bien>");
  return { block: parts.join("\n"), sources, documentChars, notListed };
}

/** What the seller reads under a suggested reply. */
export type SuggestionSources = {
  /** The sources the reply takes a fact from, as labels of ours. */
  labels: string[];
  /** Those of them that are documents not shared with the buyer. */
  notShared: string[];
  /**
   * The documents whose content was given to the model and that are not
   * shared with this buyer, whatever the reply cites: it may draw on them.
   */
  givenNotShared: string[];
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
    givenNotShared: sources
      .filter((source) => source.state === "analysed" && source.shared === false)
      .map((source) => source.shown),
  };
}
