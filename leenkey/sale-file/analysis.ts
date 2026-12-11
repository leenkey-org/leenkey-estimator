import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTACHMENT_LIMITS,
  attachmentRequest,
  type AttachmentRequestSettings,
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
import { ATTACHMENT_SETTINGS, MODELS, QUICK_READ_SETTINGS } from "@/core/ai/models";
import { promptFile } from "@/core/ai/prompts";
import { pdfTextByPage, visibleLength } from "@/core/documents/pdf-text";
import { asData } from "@/leenkey/ai/suggestions";
import type { DocumentType } from "@/lib/config/documents";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { parseDocumentAnalysis, type DocumentAnalysis } from "@/lib/validations/document-analysis";
import { parseQuickRead, type QuickRead } from "@/lib/validations/document-quick-read";
import { SALE_FILE_PATH } from "@/lib/validations/sale-file";
import type { Database } from "@/types/database";
import { mockDocumentAnalysis, mockDocumentQuickRead } from "./analysis-mock";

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
//
// Two levels (DECISIONS.md 2026-12-10), decided by the queue when it claims
// a document (document_analysis_claim, `level`): the full analysis above
// for a property whose plan has `ai_extended` (or a document that already
// had one), a quick read otherwise (Autonomie): its type, its date, its
// validity and its quality, read by MODELS.quick in the beginning of the
// document only (QUICK_READ_SETTINGS), what the checklist, the freshness and
// the DDT need and nothing else. A quick read of a property that gains
// `ai_extended` is claimed again for its full analysis.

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

/** What a claimed document is to get: a quick read, or the full analysis. */
export type AnalysisLevel = "quick" | "full";

/**
 * The level of a document claimed: the queue decided it from the right
 * `ai_extended` of the plan in force of its property (plan_entitlements,
 * never the name of a plan). Anything but « quick » is a full analysis, as
 * before the rule.
 */
export function analysisLevelOf(document: { level?: string | null }): AnalysisLevel {
  return document.level === "quick" ? "quick" : "full";
}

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

/** The rules of a quick read: one file, whatever the type. */
export function quickReadSystemPrompt(): string {
  return promptFile("document-analysis/quick");
}

/** What goes with the file of a quick read: the type and the title its seller gave, as data. */
export function quickReadPrompt(document: { type: DocumentType; title: string }): string {
  return [
    `Type annoncé par le vendeur : ${fr.saleFile.types[document.type]} (${document.type})`,
    `<titre>${asData(document.title, 120)}</titre>`,
    "Fais la lecture rapide du document joint et rends uniquement l'objet JSON demandé.",
  ].join("\n");
}

/**
 * The beginning of the text of a PDF for its quick read: its first pages
 * read (QUICK_READ_SETTINGS.maxPages), each after its marker, within
 * QUICK_READ_SETTINGS.maxChars, and what the model is told of it.
 */
export function quickReadText(
  pages: readonly string[],
  totalPages: number,
): { text: string; note: string } {
  const text = pages
    .map((page, index) => `${pageMarker(index + 1)}\n${page}`)
    .join("\n")
    .slice(0, QUICK_READ_SETTINGS.maxChars);
  const note =
    pages.length < totalPages
      ? `Seul le début du document est donné, sous forme de texte extrait (pages 1 à ${pages.length} sur ${totalPages}) : il suffit à sa lecture rapide.`
      : "Le document est donné sous forme de texte extrait, page par page.";
  return { text, note };
}

/** How a quick read asks the model: a short answer, no thinking. */
const QUICK_REQUEST: AttachmentRequestSettings = {
  maxTokens: QUICK_READ_SETTINGS.maxTokens,
  effort: null,
};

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
  | { kind: "analysed"; analysis: DocumentAnalysis | QuickRead; level: AnalysisLevel }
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
          p_level: outcome.level,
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

  const level = analysisLevelOf(document);
  const settings = level === "quick" ? QUICK_READ_SETTINGS : ATTACHMENT_SETTINGS;
  const call: TextCall =
    scripted ??
    (isAiMock()
      ? level === "quick"
        ? mockDocumentQuickRead(document)
        : mockDocumentAnalysis(document)
      : (request) =>
          createModelMessage(request, {
            timeout: settings.timeoutMs,
            maxRetries: settings.maxRetries,
            signal,
          }));
  const context = { admin, document, call, signal, pages };
  if (level === "quick") return quickReadOne(context, mediaType, data);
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
  return outcomeOf(document, generation, fullParser(document));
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
  return outcomeOf(document, generation, fullParser(document));
}

/**
 * The quick read of a document (DECISIONS.md 2026-12-10), with MODELS.quick,
 * on its beginning only: an image, or a PDF of a few pages, as a file; a
 * longer PDF as the text of its first pages, when it has one; a scan as a
 * file within our limit of pages (its images are cheap for this model),
 * « too_long » beyond.
 */
async function quickReadOne(
  context: TextContext,
  mediaType: AttachmentMediaType,
  data: Uint8Array,
): Promise<Outcome> {
  const { admin, document, call, signal, pages } = context;
  const system = quickReadSystemPrompt();
  const prompt = withAgain(document, quickReadPrompt(document));
  const log = {
    userId: document.owner_id,
    entityId: document.document_id,
    kind: "document_quick_read",
  };
  const asFile = async (pageCount: number | null) => {
    logMode(document, "quick_file", pageCount, null);
    const generation = await generateFromAttachment(
      call,
      attachmentRequest(
        MODELS.quick,
        system,
        encodeAttachment(mediaType, data),
        prompt,
        QUICK_REQUEST,
      ),
      log,
    );
    if (generation.message) await logAnalysis(admin, document, prompt, generation.message);
    return outcomeOf(document, generation, quickParser);
  };

  if (
    mediaType !== "application/pdf" ||
    (pages !== null && pages <= QUICK_READ_SETTINGS.maxPages)
  ) {
    return asFile(pages);
  }
  const extracted = await pdfTextByPage(data, {
    maxBytes: ATTACHMENT_LIMITS.pdfBytes,
    timeoutMs: TEXT_MODE.timeoutMs,
    maxPages: QUICK_READ_SETTINGS.maxPages,
    maxChars: QUICK_READ_SETTINGS.maxChars,
    signal,
  });
  if (extracted && usableText(extracted.pages)) {
    const { text, note } = quickReadText(extracted.pages, extracted.totalPages);
    logMode(document, "quick_text", extracted.totalPages, text.length);
    const withNote = `${note}\n${prompt}`;
    const generation = await generateFromAttachment(
      call,
      extractedTextRequest(MODELS.quick, system, text, withNote, QUICK_REQUEST),
      log,
    );
    if (generation.message) {
      await logAnalysis(admin, document, withNote, generation.message, text.length);
    }
    return outcomeOf(document, generation, quickParser);
  }
  // A scan: the file itself, within our limit of pages.
  const totalPages = extracted?.totalPages ?? pages;
  if (totalPages !== null && totalPages > ATTACHMENT_LIMITS.pdfPages) {
    logMode(document, "text_unusable", totalPages, 0);
    return failed("too_long", true);
  }
  return asFile(totalPages);
}

const extractedChars = (pages: readonly string[]) =>
  pages.reduce((sum, page) => sum + page.length, 0);

/** How a document was given to the model: ids and sizes only, never its content. */
function logMode(
  document: Claimed,
  mode: "file" | "text" | "text_truncated" | "text_unusable" | "quick_file" | "quick_text",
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

type Analysed = Extract<Outcome, { kind: "analysed" }>;
type Parser = (text: string) => Analysed | null;

/** A full analysis, for the type the seller declared. */
const fullParser =
  (document: Claimed): Parser =>
  (text) => {
    const analysis = parseDocumentAnalysis(text, document.type);
    return analysis ? { kind: "analysed", analysis, level: "full" } : null;
  };

/** A quick read: its type, its date, its validity, its quality, nothing else. */
const quickParser: Parser = (text) => {
  const analysis = parseQuickRead(text);
  return analysis ? { kind: "analysed", analysis, level: "quick" } : null;
};

/** What an answer of the model, or its absence, means for the document. */
function outcomeOf(document: Claimed, generation: AttachmentGeneration, parse: Parser): Outcome {
  const again = document.last_error === "invalid";
  if (generation.ok) {
    const analysed = parse(generation.text);
    if (analysed) return analysed;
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
