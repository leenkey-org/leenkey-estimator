// Compares the full analysis of documents by another model with the one
// stored in STAGING (written by MODELS.smart, Claude Opus 5.5), field by
// field, and prints what it cost (DECISIONS.md 2026-12-10: Cédric agreed to
// about 2 $ for it). Run by Younes, never by the CI, never against
// production:
//
//   STAGING_SUPABASE_URL=https://<staging ref>.supabase.co \
//   STAGING_SUPABASE_SERVICE_ROLE_KEY=<service key of STAGING> \
//   ANTHROPIC_API_KEY=<key> \
//   npm run ai:compare-docs
//
// The service key of staging is read from its own variable, by this tool
// only, never by the application (whose service client stays in
// lib/supabase/admin.ts, CLAUDE.md 14); refused when NEXT_PUBLIC_ENV is
// « production » or when the URL is the one of the project of production.
//
// Optional: COMPARE_MODEL (default claude-sonnet-5-5), COMPARE_COUNT (10, at
// most 20). It reads 10 documents of staging already analysed (quality « ok »,
// a full analysis, a PDF of 100 pages at most or an image), sends each file
// with the same rules and the same request as the scheduled task, and reads
// nothing back into the base: it writes nothing anywhere. The Batch API
// would halve the price of such a run; the total says what it would be.
//
// It runs in vitest (tests/eval/document-models.eval.test.ts), as the other
// evaluations against the real model: the aliases of the code and the
// modules of the server resolve as in the application.

import { createClient } from "@supabase/supabase-js";
import {
  ATTACHMENT_LIMITS,
  attachmentRequest,
  encodeAttachment,
  pdfPageCount,
  type AttachmentMediaType,
} from "@/core/ai/attachment";
import { knownModelPrice, tokensCostUsd } from "@/core/ai/budget";
import { apiKey, createModelMessage, describeError } from "@/core/ai/client";
import { textOf } from "@/core/ai/generate";
import { MODELS } from "@/core/ai/models";
import { analysisPrompt, analysisSystemPrompt } from "@/leenkey/sale-file/analysis";
import {
  parseDocumentAnalysis,
  storedDocumentAnalysis,
  type DocumentAnalysis,
} from "@/lib/validations/document-analysis";
import type { Database } from "@/types/database";

/** The project of production: never read by this script. */
export const PRODUCTION_REF = "odhndbulkmizpmtocjsk";

/** Why the script refuses to run with these settings; null when it may. */
export function refusal(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.NEXT_PUBLIC_ENV === "production")
    return "NEXT_PUBLIC_ENV=production : jamais en production.";
  const url = env.STAGING_SUPABASE_URL ?? "";
  if (!url) return "STAGING_SUPABASE_URL (projet de STAGING) est requis.";
  if (url.includes(PRODUCTION_REF)) return "Cette URL est celle du projet de production : refusé.";
  if (!env.STAGING_SUPABASE_SERVICE_ROLE_KEY) {
    return "STAGING_SUPABASE_SERVICE_ROLE_KEY (de STAGING) est requise.";
  }
  if (!apiKey(env.ANTHROPIC_API_KEY)) return "ANTHROPIC_API_KEY est requise.";
  return null;
}

export type FieldComparison = {
  type: boolean;
  date: boolean;
  quality: boolean;
  publicFacts: boolean;
  checkedFacts: boolean;
  keyFacts: [number, number];
  points: [number, number];
};

const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item,
  );

/** The stored analysis (the reference) against the new one, field by field. */
export function compareAnalyses(
  reference: DocumentAnalysis,
  candidate: DocumentAnalysis,
): FieldComparison {
  return {
    type: reference.type_detected === candidate.type_detected,
    date: reference.date === candidate.date,
    quality: reference.quality === candidate.quality,
    publicFacts: stable(reference.public_facts) === stable(candidate.public_facts),
    checkedFacts: stable(reference.checked_facts ?? {}) === stable(candidate.checked_facts ?? {}),
    keyFacts: [reference.key_facts.length, candidate.key_facts.length],
    points: [reference.points_of_attention.length, candidate.points_of_attention.length],
  };
}

const MEDIA_TYPES: readonly AttachmentMediaType[] = ["application/pdf", "image/jpeg", "image/png"];

export type CompareRow = {
  title: string;
  type: string;
  comparison: FieldComparison | null;
  /** Why there is no comparison (the file, the call, the answer). */
  error: string | null;
  costUsd: number;
  /** The same tokens at the price of the model of reference (Opus), for comparison. */
  referenceCostUsd: number;
};

const yes = (value: boolean) => (value ? "=" : "≠");

/** The table printed at the end. */
export function report(rows: readonly CompareRow[], model: string): string {
  const lines = [
    `Modèle comparé : ${model} ; référence : analyse enregistrée (${MODELS.smart}).`,
    "Document | Type | Date | Qualité | Faits publics | Faits de contrôle | Points clés (réf./nouv.) | Points d'attention (réf./nouv.) | Coût",
  ];
  for (const row of rows) {
    const c = row.comparison;
    lines.push(
      c
        ? [
            `${row.title} (${row.type})`,
            yes(c.type),
            yes(c.date),
            yes(c.quality),
            yes(c.publicFacts),
            yes(c.checkedFacts),
            `${c.keyFacts[0]}/${c.keyFacts[1]}`,
            `${c.points[0]}/${c.points[1]}`,
            `${row.costUsd.toFixed(3)} $`,
          ].join(" | ")
        : `${row.title} (${row.type}) | ${row.error ?? "?"} | ${row.costUsd.toFixed(3)} $`,
    );
  }
  const compared = rows.flatMap((row) => (row.comparison ? [row.comparison] : []));
  const share = (pick: (c: FieldComparison) => boolean) =>
    `${compared.filter(pick).length}/${compared.length}`;
  const total = rows.reduce((sum, row) => sum + row.costUsd, 0);
  const reference = rows.reduce((sum, row) => sum + row.referenceCostUsd, 0);
  lines.push(
    "",
    `Identiques : type ${share((c) => c.type)}, date ${share((c) => c.date)}, qualité ${share((c) => c.quality)}, faits publics ${share((c) => c.publicFacts)}, faits de contrôle ${share((c) => c.checkedFacts)}.`,
    `Coût de ce passage : ${total.toFixed(2)} $ (${(total / 2).toFixed(2)} $ avec l'API Batch) ; les mêmes tokens au prix de ${MODELS.smart} : ${reference.toFixed(2)} $.`,
  );
  return lines.join("\n");
}

export async function compareDocumentModels(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const refused = refusal(env);
  if (refused) throw new Error(refused);
  const model = env.COMPARE_MODEL || "claude-sonnet-5-5";
  const count = Math.min(Math.max(Number(env.COMPARE_COUNT) || 10, 1), 20);
  const price = knownModelPrice(model);
  const referencePrice = knownModelPrice(MODELS.smart);
  if (!price || !referencePrice) throw new Error(`Prix inconnu pour ${model} : core/ai/models.ts.`);

  const admin = createClient<Database>(
    env.STAGING_SUPABASE_URL ?? "",
    env.STAGING_SUPABASE_SERVICE_ROLE_KEY ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await admin
    .from("documents")
    .select(
      "id, type, title, storage_path, mime_type, size_bytes, analysis, analysis_level, properties(surface_m2, carrez_m2)",
    )
    .not("analyzed_at", "is", null)
    .is("deleted_at", null)
    .in("mime_type", [...MEDIA_TYPES])
    .order("analyzed_at", { ascending: false })
    .limit(count * 3);
  if (error) throw new Error(`documents: ${error.code}`);

  const rows: CompareRow[] = [];
  for (const document of data) {
    if (rows.length >= count) break;
    if (document.analysis_level === "quick") continue;
    const reference = storedDocumentAnalysis(document.analysis, document.type);
    if (!reference || reference.quality !== "ok") continue;
    const mediaType = MEDIA_TYPES.find((candidate) => candidate === document.mime_type);
    if (!mediaType) continue;
    const file = await admin.storage.from("documents").download(document.storage_path);
    if (file.error || !file.data) continue;
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    const pages = mediaType === "application/pdf" ? pdfPageCount(bytes) : null;
    // A long PDF is read from its text by the task: left out of this comparison.
    if (pages !== null && pages > ATTACHMENT_LIMITS.pdfPages) continue;

    const property = Array.isArray(document.properties)
      ? document.properties[0]
      : document.properties;
    const request = attachmentRequest(
      model,
      analysisSystemPrompt(document.type),
      encodeAttachment(mediaType, bytes),
      analysisPrompt({
        type: document.type,
        title: document.title,
        surface_m2: property?.surface_m2 ?? null,
        carrez_m2: property?.carrez_m2 ?? null,
      }),
    );
    const row: CompareRow = {
      title: document.title.slice(0, 40),
      type: document.type,
      comparison: null,
      error: null,
      costUsd: 0,
      referenceCostUsd: 0,
    };
    try {
      const message = await createModelMessage(request, { timeout: 120_000, maxRetries: 2 });
      const usage = {
        model,
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
      };
      row.costUsd = tokensCostUsd(usage, price);
      row.referenceCostUsd = tokensCostUsd(usage, referencePrice);
      const candidate = parseDocumentAnalysis(textOf(message), document.type);
      if (candidate) row.comparison = compareAnalyses(reference, candidate);
      else row.error = "réponse illisible";
    } catch (failure) {
      row.error = describeError(failure);
    }
    rows.push(row);
  }
  return report(rows, model);
}
