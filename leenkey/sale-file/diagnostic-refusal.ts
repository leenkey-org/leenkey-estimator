import type { DiagnosticStage, DocumentType } from "@/lib/config/documents";
import { Constants } from "@/types/database";

// The refusals of a transition held back by the rules of the diagnostics
// (diagnostics_require, 20261127100000_diagnostic_rules.sql): a SQLSTATE of
// its own per stage, the diagnostics missing in DETAIL (« dpe,amiante »),
// in the order of the reference.

export const DIAGNOSTIC_ERROR_CODES: Record<Exclude<DiagnosticStage, "none">, string> = {
  publication: "LKD01",
  first_visit: "LKD02",
  offer: "LKD03",
  agreement: "LKD04",
};

const TYPES: readonly string[] = Constants.public.Enums.document_type;
const isDocumentType = (value: string): value is DocumentType => TYPES.includes(value);

/**
 * The diagnostics missing for `stage` when `error` is its refusal; null for
 * any other error (or none).
 */
export function diagnosticsRefusal(
  error: { code?: string | null; details?: string | null } | null | undefined,
  stage: Exclude<DiagnosticStage, "none">,
): DocumentType[] | null {
  if (!error || error.code !== DIAGNOSTIC_ERROR_CODES[stage]) return null;
  return (error.details ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(isDocumentType);
}
