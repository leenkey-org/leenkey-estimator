import "server-only";
import { getDocumentProxy } from "unpdf";

// The text of a PDF, page by page, read on our side with unpdf (the
// serverless build of PDF.js: no worker, no canvas, no file read from the
// disk). Generic: a PDF in, its text out; what the document is about is the
// caller's. A scan gives (almost) no text: no OCR here.
//
// Guarded: a file heavier than `maxBytes` is not opened, the reading stops
// at `timeoutMs` (checked between pages, and while the file is opened), at
// `maxPages` pages, at `maxChars` characters, or when `signal` aborts. A file
// that cannot be opened (damaged, protected by a password) gives null.

export type PdfTextOptions = {
  /** Heavier: not opened. */
  maxBytes?: number;
  /** The whole reading, opening included. */
  timeoutMs?: number;
  /** Pages read at most; the others are left out (`complete: false`). */
  maxPages?: number;
  /** Characters read at most, over all the pages; the reading stops past it (`complete: false`). */
  maxChars?: number;
  signal?: AbortSignal;
};

export type PdfText = {
  /** The pages of the file. */
  totalPages: number;
  /** The text of each page read, in order: pages[0] is page 1. */
  pages: string[];
  /** False when the reading stopped before the last page (a limit, the time). */
  complete: boolean;
};

export const PDF_TEXT_DEFAULTS = {
  maxBytes: 20 * 1024 * 1024,
  timeoutMs: 15_000,
  maxPages: 1_000,
  maxChars: 2_000_000,
} as const;

/** The text of a page: its items in order, a line break where PDF.js reads one. */
function pageText(items: readonly unknown[]): string {
  let text = "";
  for (const item of items) {
    if (typeof item !== "object" || item === null || !("str" in item)) continue;
    const { str } = item as { str: unknown };
    if (typeof str === "string") text += str;
    if ("hasEOL" in item && (item as { hasEOL: unknown }).hasEOL === true) text += "\n";
  }
  return text.replace(/[ \t]+\n/g, "\n").trim();
}

/** Non-blank characters of a text: what a page really holds. */
export function visibleLength(text: string): number {
  return text.replace(/\s+/g, "").length;
}

export async function pdfTextByPage(
  data: Uint8Array,
  options: PdfTextOptions = {},
): Promise<PdfText | null> {
  const maxBytes = options.maxBytes ?? PDF_TEXT_DEFAULTS.maxBytes;
  const maxPages = options.maxPages ?? PDF_TEXT_DEFAULTS.maxPages;
  const maxChars = options.maxChars ?? PDF_TEXT_DEFAULTS.maxChars;
  const deadline = Date.now() + (options.timeoutMs ?? PDF_TEXT_DEFAULTS.timeoutMs);
  if (data.byteLength === 0 || data.byteLength > maxBytes) return null;
  // At the deadline it is late: a time of 0 reads no page, however fast the opening.
  const late = () => Date.now() >= deadline || options.signal?.aborted === true;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), Math.max(0, deadline - Date.now()));
  });
  // PDF.js takes the buffer it is given (detached): a copy, the caller keeps its own.
  // Its errors only (verbosity 0): the warnings of PDF.js would print in the logs of each file.
  const opening = getDocumentProxy(new Uint8Array(data), { verbosity: 0 }).catch(() => null);
  const document = await Promise.race([opening, timeout]);
  clearTimeout(timer);
  if (!document) {
    // Opened too late: closed when it is.
    void opening.then((opened) => opened?.loadingTask.destroy());
    return null;
  }

  try {
    const totalPages = document.numPages;
    const pages: string[] = [];
    let chars = 0;
    let complete = true;
    for (let number = 1; number <= totalPages; number += 1) {
      if (number > maxPages || chars >= maxChars || late()) {
        complete = false;
        break;
      }
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = pageText(content.items);
      page.cleanup();
      pages.push(text);
      chars += text.length;
    }
    return { totalPages, pages, complete };
  } catch {
    return null;
  } finally {
    await document.loadingTask.destroy().catch(() => undefined);
  }
}
