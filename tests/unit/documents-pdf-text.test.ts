import { describe, expect, it, vi } from "vitest";
import { diagnosticPage, textPdf } from "./sale-file/pdf-fixture";

// core/documents/pdf-text.ts: the text of a PDF, page by page (unpdf), with
// its guards (DECISIONS.md 2026-12-07).

vi.mock("server-only", () => ({}));
const { pdfTextByPage, visibleLength } = await import("@/core/documents/pdf-text");

describe("the text of a PDF, page by page", () => {
  it("reads each page in order, an empty page as an empty text", async () => {
    const data = textPdf(["Premiere page (DPE) classe D", "", diagnosticPage(3, 300)]);
    const read = await pdfTextByPage(data);
    expect(read).not.toBeNull();
    expect(read?.totalPages).toBe(3);
    expect(read?.complete).toBe(true);
    expect(read?.pages[0]).toBe("Premiere page (DPE) classe D");
    expect(read?.pages[1]).toBe("");
    expect(read?.pages[2]).toContain("Diagnostic page 3");
    // The buffer of the caller is left whole (PDF.js takes the copy it is given).
    expect(data.byteLength).toBeGreaterThan(0);
  });

  it("stops at its limits: pages, characters", async () => {
    const data = textPdf(Array.from({ length: 6 }, (_, index) => diagnosticPage(index + 1, 500)));
    expect(await pdfTextByPage(data, { maxPages: 2 })).toMatchObject({
      totalPages: 6,
      complete: false,
    });
    expect((await pdfTextByPage(data, { maxPages: 2 }))?.pages).toHaveLength(2);
    const byChars = await pdfTextByPage(data, { maxChars: 1_200 });
    expect(byChars?.complete).toBe(false);
    expect(byChars?.pages.length).toBeLessThan(6);
  });

  it("a file it cannot open, an empty one or one heavier than allowed gives null", async () => {
    expect(await pdfTextByPage(new TextEncoder().encode("%PDF"))).toBeNull();
    expect(await pdfTextByPage(new Uint8Array())).toBeNull();
    expect(await pdfTextByPage(textPdf(["x"]), { maxBytes: 10 })).toBeNull();
  });

  it("past its time, it stops", async () => {
    const data = textPdf(Array.from({ length: 4 }, (_, index) => diagnosticPage(index + 1)));
    const read = await pdfTextByPage(data, { timeoutMs: 0 });
    // Either not opened in time, or opened and stopped before a page.
    expect(read === null || (read.complete === false && read.pages.length === 0)).toBe(true);
  });

  it("counts what a page really holds, blanks left out", () => {
    expect(visibleLength(" a b\n\tc ")).toBe(3);
  });
});
