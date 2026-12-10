import { z } from "zod";
import { Constants } from "@/types/database";
import {
  ANALYSIS_LIMITS,
  DOCUMENT_QUALITIES,
  isoDate,
  isRecord,
  jsonObject,
  modelText,
} from "./document-analysis";

// The quick read of a document (DECISIONS.md 2026-12-10): what a property
// without `ai_extended` (Autonomie) gets of a document it files instead of
// the full analysis of L3-05. Exactly what the checklist, the freshness of
// the documents and the coverage of a DDT read of an analysis: the type the
// model recognises, the date of the document, the end of its validity when
// it writes one, and what the file is worth (`quality`, with its note).
// Nothing else: no summary, no point, no fact, so nothing for the
// consistency checks nor for the answers to a buyer. The same keys as a
// full analysis, so that what reads a date or a quality reads both; the
// SQL function document_analysis_record refuses any other key at this level.

export const quickReadSchema = z
  .object({
    type_detected: z.enum(Constants.public.Enums.document_type),
    date: isoDate.nullable(),
    valid_until: isoDate.nullable(),
    quality: z.enum(DOCUMENT_QUALITIES),
    quality_note: z.string().trim().min(1).max(ANALYSIS_LIMITS.note).nullable(),
  })
  .strict();

export type QuickRead = z.infer<typeof quickReadSchema>;

/** The keys of a quick read, the only ones stored at this level. */
export const QUICK_READ_KEYS = Object.keys(quickReadSchema.shape) as (keyof QuickRead)[];

const day = (value: unknown) => (value === "" || value === undefined ? null : value);

/**
 * The quick read written by the model, as it is stored; null when it is not
 * one. A type the list does not know reads « autre », an empty date none, a
 * note too long is shortened; any other key the model adds is left out.
 */
export function parseQuickRead(answer: string): QuickRead | null {
  const raw = jsonObject(answer);
  if (!isRecord(raw)) return null;
  const known: readonly string[] = Constants.public.Enums.document_type;
  const parsed = quickReadSchema.safeParse({
    type_detected:
      typeof raw.type_detected === "string" && !known.includes(raw.type_detected)
        ? "autre"
        : raw.type_detected,
    date: day(raw.date),
    valid_until: day(raw.valid_until),
    quality: raw.quality,
    quality_note:
      raw.quality_note === "" || raw.quality_note === undefined
        ? null
        : modelText(raw.quality_note, ANALYSIS_LIMITS.note),
  });
  return parsed.success ? parsed.data : null;
}

/** A quick read read back from the database: null when it is not one. */
export function storedQuickRead(value: unknown): QuickRead | null {
  if (!isRecord(value)) return null;
  const parsed = quickReadSchema.safeParse({
    type_detected: value.type_detected,
    date: value.date ?? null,
    valid_until: value.valid_until ?? null,
    quality: value.quality,
    quality_note: value.quality_note ?? null,
  });
  return parsed.success ? parsed.data : null;
}
