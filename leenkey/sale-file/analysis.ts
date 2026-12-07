import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTACHMENT_LIMITS,
  attachmentRequest,
  attachmentTooHeavy,
  encodeAttachment,
  extractedTextRequest,
  generateFromAttachment,
  pdfPageCount,
  type AttachmentGeneration,
  type AttachmentMediaType,
} from "@/core/ai/attachment";
import { createModelMessage, describeError, isAiConfigured, isAiMock } from "@/core/ai/client";
import { toStoredBlocks } from "@/core/ai/conversation";
import type { TextCall } from "@/core/ai/generate";
import { answerRow } from "@/core/ai/log";
import { ATTACHMENT_SETTINGS, MODELS } from "@/core/ai/models";
import { promptFile } from "@/core/ai/prompts";
import { pdfTextByPage, visibleLength } from "@/core/documents/pdf-text";
import { asData } from "@/leenkey/ai/suggestions";
import type { DocumentType } from "@/lib/config/documents";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { parseDocumentAnalysis, type DocumentAnalysis } from "@/lib/validations/document-analysis";
import { SALE_FILE_PATH } from "@/lib/validations/sale-file";
import type { Database } from "@/types/database";
import { mockDocumentAnalysis } from "./analysis-mock";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

// The analysis of the documents of a sale file by the assistant (L3-05,
// SPEC-V2 15): a reading aid for the seller and for the buyers a document is
// shared with. A document filed waits in the queue of the database; the
// scheduled task claims it here (two runs never read the same one), reads its
// file in the private bucket and gives it to the model as it is (a PDF or an
// image, read natively), then records the analysis, or why there is none. A
// PDF longer than we send as a file goes as its text, read on our side, page
// by page, when it has one (TEXT_MODE, DECISIONS.md 2026-12-07); a long scan
// stays « too_long ». With the service role: never the seller,
// who could otherwise type an « analysis » that buyers read.
//
// One run takes three documents at most, read together, one call of
// MODELS.smart each, within the minute of its route. A document whose call
// gave nothing usable keeps its claim: it is taken again by a later run (10
// minutes), never by this one. When the model cannot be asked at all (its
// key, its quota, its service), the documents are given back with their
// attempt: nothing was read. Each call is logged with its tokens under the
// kind 'document_analysis', in the name of the owner of the property; it
// counts for no quota of the assistant (the queue has its own limits).
//
// Only the sale file is read (public.documents, files under
// {property}/sale/): never a financing document, never an identity document.

/** The service client of the scheduled task (given by its route, never imported here). */
type Admin = SupabaseClient<Database>;
type Claimed = Database["public"]["Functions"]["document_analysis_claim"]["Returns"][number];

const BUCKET = "documents";
/** Documents of one run, read together: each one is a file of up to 20 MB held in memory. */
export const ANALYSIS_BATCH = 3;
/**
 * Every call of a run ends within this long, its retries included (a quota,
 * the service busy): the route has a minute, the claim and the files come
 * first, the records after.
 */
const RUN_DEADLINE_MS = 48_000;

/** Why a document has no analysis (documents.analysis_error). */
export type AnalysisFailure =
  | "unavailable"
  | "invalid"
  | "refused"
  | "unreadable"
  | "too_long"
  | "too_heavy";

/** The prompt of each type of document (core/ai/prompts/document-analysis/). */
const PROMPTS: Partial<Record<DocumentType, string>> = {
  dpe: "dpe",
  amiante: "diagnostic",
  plomb: "diagnostic",
  termites: "diagnostic",
  electricite: "diagnostic",
  gaz: "diagnostic",
  assainissement: "diagnostic",
  erp: "erp",
  carrez: "carrez",
  pv_ag: "pv_ag",
  reglement_copro: "reglement_copropriete",
  appel_charges: "appel_charges",
  taxe_fonciere: "taxe_fonciere",
  titre_propriete: "titre_propriete",
  // DECISIONS.md 2026-11-27 (asked by Cédric: the assistant knows the property).
  audit_energetique: "audit_energetique",
  facture_travaux: "facture_travaux",
  // A property sold rented (DECISIONS.md 2026-12-05); the receipts and the
  // inventory of fixtures read with generic.md.
  bail: "bail",
};

/** The file of the rules of a type of document; `generic` for a type without its own. */
export function analysisPromptName(type: DocumentType): string {
  return PROMPTS[type] ?? "generic";
}

/** The rules of an analysis: those of every document, then those of its type. */
export function analysisSystemPrompt(type: DocumentType): string {
  return [
    promptFile("document-analysis/_common"),
    promptFile(`document-analysis/${analysisPromptName(type)}`),
  ].join("\n\n");
}

const number = (value: number) => new Intl.NumberFormat("fr-FR").format(value);

/**
 * What goes with the file: the type and the title its seller gave, as data;
 * for a Carrez measurement, the surface declared on the listing (SPEC 15: a
 * gap of more than 5 % is pointed out). Never an address, never a name.
 */
export function analysisPrompt(document: {
  type: DocumentType;
  title: string;
  // Generated types declare the columns of a function result as never null.
  surface_m2: number | null;
  carrez_m2: number | null;
}): string {
  const lines = [
    `Type annoncé par le vendeur : ${fr.saleFile.types[document.type]} (${document.type})`,
    `<titre>${asData(document.title, 120)}</titre>`,
  ];
  if (document.type === "carrez") {
    const declared = document.carrez_m2 ?? document.surface_m2;
    if (declared !== null) {
      lines.push(`Surface déclarée dans l'annonce : ${number(Number(declared))} m²`);
    }
  }
  lines.push("Analyse le document joint et rends uniquement l'objet JSON demandé.");
  return lines.join("\n");
}

/**
 * A PDF too long to be sent as a file (more than ATTACHMENT_LIMITS.pdfPages
 * pages, or a context the API says it does not fit) goes as its text, read
 * on our side page by page (core/documents/pdf-text.ts, DECISIONS.md
 * 2026-12-07): a DDT is often 100 to 250 pages.
 *
 * - Usable text: a page « has text » from `minPageChars` non-blank
 *   characters (a scanned page gives none, or a few of a stamp); the text is
 *   usable when at least `minPageShare` of the pages read have text. A scan
 *   fails « too_long », with why.
 * - `maxChars`: what is sent at most, page markers included, about 170 000
 *   tokens of French with its figures (about 0.70 $ of input at the price of
 *   MODELS.smart), far within its context of 1 M tokens, with room for the
 *   rules and the 16 000 tokens of the answer. A 250-page DDT of about
 *   2 000 characters a page fits; beyond, the text stops at a page and the
 *   model is told so.
 * - `timeoutMs`: the reading of the file, within the deadline of the run.
 */
export const TEXT_MODE = {
  minPageChars: 200,
  minPageShare: 0.5,
  maxChars: 500_000,
  timeoutMs: 15_000,
} as const;

/** The text read is worth sending: enough of its pages have text (not a scan). */
export function usableText(pages: readonly string[]): boolean {
  if (pages.length === 0) return false;
  const withText = pages.filter((page) => visibleLength(page) >= TEXT_MODE.minPageChars).length;
  return withText / pages.length >= TEXT_MODE.minPageShare;
}

/** « --- page 12 --- » before each page. */
const pageMarker = (number: number) => `--- page ${number} ---`;

/**
 * The text given to the model: each page after its marker, within
 * TEXT_MODE.maxChars; cut at a page, with a marker that says which are left out.
 */
export function documentText(
  pages: readonly string[],
  totalPages: number,
): { text: string; lastPage: number; truncated: boolean } {
  const parts: string[] = [];
  let length = 0;
  let lastPage = 0;
  // Room kept for the closing marker.
  const room = TEXT_MODE.maxChars - 200;
  for (const [index, page] of pages.entries()) {
    const part = `${pageMarker(index + 1)}\n${page === "" ? "[page sans texte lisible : image, plan ou page numérisée]" : page}\n`;
    if (length + part.length > room) {
      // A first page longer than all the room: its beginning, rather than nothing.
      if (index === 0) {
        parts.push(part.slice(0, room));
        lastPage = 1;
      }
      break;
    }
    parts.push(part);
    length += part.length;
    lastPage = index + 1;
  }
  const truncated = lastPage < totalPages;
  if (truncated) {
    parts.push(`--- texte tronqué : pages ${lastPage + 1} à ${totalPages} non transmises ---`);
  }
  return { text: parts.join("\n"), lastPage, truncated };
}

/** Said to the model with the text: how it is given, where it stops. */
export function textModeNote(lastPage: number, totalPages: number, truncated: boolean): string {
  const lines = [
    "Le document est donné sous forme de texte extrait, page par page (« --- page N --- ») : des tableaux peuvent y être désordonnés, les images et les plans y manquent.",
  ];
  if (truncated) {
    lines.push(
      `Le texte s'arrête à la page ${lastPage} sur ${totalPages} (limite de longueur) : analyse ce qui est donné, sans rien supposer des pages absentes.`,
    );
  }
  return lines.join("\n");
}

/** Said to the model when its first answer was not the JSON asked for. */
const AGAIN =
  "Ta réponse précédente n'était pas l'objet JSON demandé. Rends uniquement cet objet JSON, complet, sans texte avant ni après.";

export type AnalysisRun = {
  /** Analyses recorded. */
  analysed: number;
  /** Documents closed without an analysis (a file that cannot be read, a second answer not usable). */
  failed: number;
  /** Documents left for a later run (no answer, a first answer not usable). */
  left: number;
  /** Documents given back untouched: the model could not be asked (key, quota, service). */
  released: number;
  skipped?: "not_configured";
};

export type AnalysisOptions = {
  /** The model (the scripted one of the tests). */
  call?: TextCall;
};

type Outcome =
  | { kind: "analysed"; analysis: DocumentAnalysis }
  /** `final`: not sent again by itself. */
  | { kind: "failed"; error: AnalysisFailure; final: boolean }
  | { kind: "released" };

/** Analyses the documents that wait, the new ones first: one batch, each claimed before it is read. */
export async function analyzeDocuments(
  admin: Admin,
  options: AnalysisOptions = {},
): Promise<AnalysisRun> {
  const run: AnalysisRun = { analysed: 0, failed: 0, left: 0, released: 0 };
  if (!options.call && !isAiConfigured()) return { ...run, skipped: "not_configured" };

  const claim = await admin.rpc("document_analysis_claim", { p_limit: ANALYSIS_BATCH });
  if (claim.error) throw new Error(`document_analysis_claim: ${claim.error.code}`);
  if (claim.data.length === 0) return run;

  const signal = AbortSignal.timeout(RUN_DEADLINE_MS);
  const outcomes = await Promise.all(
    claim.data.map(async (document) => ({
      document,
      // A document that throws does not take the others of its run with it:
      // it keeps its claim, a later run takes it again.
      outcome: await analyzeOne(admin, document, options.call, signal).catch((error: unknown) => {
        console.error("[sale-file] analysis failed", {
          entity_id: document.document_id,
          error: describeError(error),
        });
        return null;
      }),
    })),
  );
  for (const { document, outcome } of outcomes) {
    if (outcome === null || !(await close(admin, document.document_id, outcome))) run.left += 1;
    else if (outcome.kind === "analysed") run.analysed += 1;
    else if (outcome.kind === "released") run.released += 1;
    else if (outcome.final) run.failed += 1;
    else run.left += 1;
  }
  return run;
}

/** Records what came of a document; false when the record failed. */
async function close(admin: Admin, documentId: string, outcome: Outcome): Promise<boolean> {
  const { error } =
    outcome.kind === "analysed"
      ? await admin.rpc("document_analysis_record", {
          p_document: documentId,
          p_analysis: outcome.analysis,
        })
      : outcome.kind === "released"
        ? await admin.rpc("document_analysis_release", { p_document: documentId })
        : await admin.rpc("document_analysis_fail", {
            p_document: documentId,
            p_error: outcome.error,
            p_final: outcome.final,
          });
  if (error) {
    console.error("[sale-file] analysis not recorded", { entity_id: documentId, code: error.code });
    return false;
  }
  return true;
}

const MEDIA_TYPES: readonly AttachmentMediaType[] = ["application/pdf", "image/jpeg", "image/png"];
const failed = (error: AnalysisFailure, final: boolean): Outcome => ({
  kind: "failed",
  error,
  final,
});

async function analyzeOne(
  admin: Admin,
  document: Claimed,
  scripted: TextCall | undefined,
  signal: AbortSignal,
): Promise<Outcome> {
  const mediaType = MEDIA_TYPES.find((candidate) => candidate === document.mime_type);
  // A file of the sale file of this property, and nothing else, whatever the row says.
  if (
    !mediaType ||
    !SALE_FILE_PATH.test(document.storage_path) ||
    !document.storage_path.startsWith(`${document.property_id}/sale/`)
  ) {
    return failed("unreadable", true);
  }
  if (attachmentTooHeavy(mediaType, document.size_bytes)) return failed("too_heavy", true);

  const file = await admin.storage.from(BUCKET).download(document.storage_path);
  if (file.error || !file.data) {
    console.error("[sale-file] document not read for its analysis", {
      entity_id: document.document_id,
      error: file.error?.name,
    });
    return failed("unavailable", false);
  }
  const data = new Uint8Array(await file.data.arrayBuffer());
  if (data.byteLength === 0) return failed("unreadable", true);
  if (attachmentTooHeavy(mediaType, data.byteLength)) return failed("too_heavy", true);
  let pages: number | null = null;
  if (mediaType === "application/pdf") {
    // Our own limit, checked before anything is sent, when the pages can be counted.
    pages = pdfPageCount(data);
    if (pages !== null) {
      const { error } = await admin
        .from("documents")
        .update({ page_count: pages })
        .eq("id", document.document_id);
      if (error) {
        console.error("[sale-file] page count not kept", {
          entity_id: document.document_id,
          code: error.code,
        });
      }
    }
  }

  const call: TextCall =
    scripted ??
    (isAiMock()
      ? mockDocumentAnalysis(document)
      : (request) =>
          createModelMessage(request, {
            timeout: ATTACHMENT_SETTINGS.timeoutMs,
            maxRetries: ATTACHMENT_SETTINGS.maxRetries,
            signal,
          }));
  const context = { admin, document, call, signal, pages };
  // Longer than we send as a file: its text instead (DECISIONS.md 2026-12-07).
  if (pages !== null && pages > ATTACHMENT_LIMITS.pdfPages) return analyzeText(context, data);

  logMode(document, "file", pages, null);
  const prompt = analysisPrompt(document);
  const generation = await generateFromAttachment(
    call,
    attachmentRequest(
      MODELS.smart,
      analysisSystemPrompt(document.type),
      encodeAttachment(mediaType, data),
      withAgain(document, prompt),
    ),
    { userId: document.owner_id, entityId: document.document_id, kind: "document_analysis" },
  );
  // Its tokens are billed whatever came of it: logged, in the name of the owner.
  if (generation.message) await logAnalysis(admin, document, prompt, generation.message);
  // A PDF whose pages could not be counted, too long for the model: its text instead.
  if (!generation.ok && generation.error === "too_long" && mediaType === "application/pdf") {
    return analyzeText(context, data);
  }
  return outcomeOf(document, generation);
}

type TextContext = {
  admin: Admin;
  document: Claimed;
  call: TextCall;
  signal: AbortSignal;
  /** Counted in the file, when they could be. */
  pages: number | null;
};

/** A PDF too long to be sent as a file: its text, read on our side, when it has one. */
async function analyzeText(context: TextContext, data: Uint8Array): Promise<Outcome> {
  const { admin, document, call, signal } = context;
  const extracted = await pdfTextByPage(data, {
    maxBytes: ATTACHMENT_LIMITS.pdfBytes,
    timeoutMs: TEXT_MODE.timeoutMs,
    // Read no further than what can be sent.
    maxChars: TEXT_MODE.maxChars,
    signal,
  });
  const totalPages = extracted?.totalPages ?? context.pages;
  if (!extracted || !usableText(extracted.pages)) {
    // A scan, or a file we cannot open: still too long, and now we know why.
    logMode(document, "text_unusable", totalPages, extracted ? extractedChars(extracted.pages) : 0);
    return failed("too_long", true);
  }
  const { text, lastPage, truncated } = documentText(extracted.pages, extracted.totalPages);
  logMode(document, truncated ? "text_truncated" : "text", extracted.totalPages, text.length);
  const prompt = `${textModeNote(lastPage, extracted.totalPages, truncated)}\n${analysisPrompt(document)}`;
  const generation = await generateFromAttachment(
    call,
    extractedTextRequest(
      MODELS.smart,
      analysisSystemPrompt(document.type),
      text,
      withAgain(document, prompt),
    ),
    { userId: document.owner_id, entityId: document.document_id, kind: "document_analysis" },
  );
  if (generation.message) {
    await logAnalysis(admin, document, prompt, generation.message, text.length);
  }
  return outcomeOf(document, generation);
}

const extractedChars = (pages: readonly string[]) =>
  pages.reduce((sum, page) => sum + page.length, 0);

/** How a document was given to the model: ids and sizes only, never its content. */
function logMode(
  document: Claimed,
  mode: "file" | "text" | "text_truncated" | "text_unusable",
  pages: number | null,
  chars: number | null,
): void {
  console.info("[sale-file] analysis mode", {
    entity_id: document.document_id,
    mode,
    pages,
    chars,
  });
}

/** The last answer was not the JSON asked for: said to the model this time. */
function withAgain(document: Claimed, prompt: string): string {
  return document.last_error === "invalid" ? `${prompt}\n\n${AGAIN}` : prompt;
}

/** What an answer of the model, or its absence, means for the document. */
function outcomeOf(document: Claimed, generation: AttachmentGeneration): Outcome {
  const again = document.last_error === "invalid";
  if (generation.ok) {
    const analysis = parseDocumentAnalysis(generation.text, document.type);
    if (analysis) return { kind: "analysed", analysis };
    console.error("[sale-file] analysis not usable", { entity_id: document.document_id });
    // Asked once more by a later run, then closed.
    return failed("invalid", again);
  }
  switch (generation.error) {
    // Nothing was read, and nothing will be for now: the attempt is given back.
    case "blocked":
      return { kind: "released" };
    case "empty":
      return failed("invalid", again);
    // No answer in time: a later run, three attempts in all.
    case "unavailable":
      return failed("unavailable", false);
    // Refused as written: the file, most likely (damaged, protected by a
    // password), but a setting of ours would look the same: not final, so
    // that a mistake of ours does not close every document at once.
    case "rejected":
      return failed("unreadable", false);
    // What the API says of the file itself, or a refusal of the model: sending it again changes nothing.
    case "too_long":
    case "too_heavy":
    case "refused":
      return failed(generation.error, true);
  }
}

/** The call in the log of the assistant: what went with the file, what was written, its tokens. */
async function logAnalysis(
  admin: Admin,
  document: Claimed,
  prompt: string,
  message: Anthropic.Message,
  /** Characters of the text sent in place of the file (never the text itself). */
  textChars?: number,
): Promise<void> {
  const sent = textChars === undefined ? "" : `, texte extrait de ${textChars} caractères`;
  const conversation = await admin
    .from("ai_conversations")
    .insert({
      profile_id: document.owner_id,
      context: "seller",
      kind: "document_analysis",
      property_id: document.property_id,
    })
    .select("id")
    .single();
  if (conversation.error) {
    console.error("[sale-file] analysis not logged", {
      entity_id: document.document_id,
      code: conversation.error.code,
    });
    return;
  }
  // One after the other: the log is read in the order of its dates. The file
  // itself is not kept in the log, only what it is.
  const rows: Database["public"]["Tables"]["ai_messages"]["Insert"][] = [
    {
      conversation_id: conversation.data.id,
      role: "user",
      content: {
        type: "request",
        text: `document ${document.document_id} (${document.mime_type}, ${document.size_bytes} octets${sent})\n\n${prompt}`,
      },
    },
    {
      conversation_id: conversation.data.id,
      role: "assistant",
      ...answerRow({
        blocks: toStoredBlocks(message.content),
        stopReason: message.stop_reason,
        model: message.model,
        usage: message.usage,
      }),
    },
  ];
  for (const row of rows) {
    const { error } = await admin.from("ai_messages").insert(row);
    if (error) {
      console.error("[sale-file] analysis not logged", {
        entity_id: document.document_id,
        code: error.code,
      });
      return;
    }
  }
}
