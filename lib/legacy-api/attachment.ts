// The PDF a visitor's browser attaches to the emails of /api/send-report and
// /api/contact (the report drawn by the estimator, generatePDF.ts). Both
// routes are open to anyone: without these checks, any file under any name
// left from noreply@leenkey.fr, to any address for send-report (security
// audit of 2026-12-10, finding S-02). Only a PDF is accepted (its first
// bytes, « %PDF- »), at most PDF_MAX_BYTES, under a name cleaned of anything
// but letters, digits, spaces and « - _ . ( ) », always ending in « .pdf ».

/** Larger than any report of the estimator (a few hundred kB), under the body limit of Vercel. */
export const PDF_MAX_BYTES = 4 * 1024 * 1024;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
/** « %PDF- » in base64, as the start of a file. */
const PDF_MAGIC_BASE64 = "JVBERi0";
const NAME_MAX = 100;

export type PdfAttachment = { filename: string; content: string };

/** A file name safe for an attachment, ending in « .pdf »; `fallback` when nothing is left. */
export function safePdfFilename(raw: unknown, fallback: string): string {
  const base = (typeof raw === "string" ? raw : "")
    .normalize("NFC")
    .replace(/\.pdf$/i, "")
    .replace(/[^\p{L}\p{N} ._()-]/gu, "")
    .replace(/\.+/g, ".")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .slice(0, NAME_MAX - 4);
  return base ? `${base}.pdf` : fallback;
}

/**
 * The attachment to send: undefined when there is none, "invalid" when what
 * was sent is not a PDF of an acceptable size (the route answers 400 then).
 */
export function pdfAttachment(
  content: unknown,
  filename: unknown,
  fallbackName: string,
): PdfAttachment | undefined | "invalid" {
  if (content === undefined || content === null || content === "") return undefined;
  if (typeof content !== "string") return "invalid";
  const compact = content.replace(/\s+/g, "");
  if (!BASE64.test(compact) || !compact.startsWith(PDF_MAGIC_BASE64)) return "invalid";
  const padding = compact.endsWith("==") ? 2 : compact.endsWith("=") ? 1 : 0;
  if ((compact.length * 3) / 4 - padding > PDF_MAX_BYTES) return "invalid";
  return { filename: safePdfFilename(filename, fallbackName), content: compact };
}
