import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDF_MAX_BYTES, pdfAttachment, safePdfFilename } from "@/lib/legacy-api/attachment";
import { toRouteHandler } from "@/lib/legacy-api/adapter";
import contactHandler from "@/lib/legacy-api/contact";
import sendReportHandler from "@/lib/legacy-api/send-report";

// Security audit of 2026-12-10, finding S-02: /api/send-report and
// /api/contact are open to anyone and sent any file under any name from
// noreply@leenkey.fr (send-report: to any address). Only a PDF now, under a
// cleaned name ending in « .pdf ».

const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF").toString("base64");
const HTML = Buffer.from("<html><script>alert(1)</script></html>").toString("base64");
const EXE = Buffer.from("MZ\x90\x00 executable").toString("base64");

describe("pdfAttachment", () => {
  it("keeps a PDF and its name", () => {
    expect(pdfAttachment(PDF, "Rapport-valorisation-Dupont-LK-123.pdf", "x.pdf")).toEqual({
      filename: "Rapport-valorisation-Dupont-LK-123.pdf",
      content: PDF,
    });
  });

  it("no attachment when none is sent", () => {
    expect(pdfAttachment(undefined, "a.pdf", "x.pdf")).toBeUndefined();
    expect(pdfAttachment("", "a.pdf", "x.pdf")).toBeUndefined();
  });

  it("refuses what is not a PDF", () => {
    expect(pdfAttachment(HTML, "rapport.pdf", "x.pdf")).toBe("invalid");
    expect(pdfAttachment(EXE, "rapport.pdf", "x.pdf")).toBe("invalid");
    expect(pdfAttachment("not base64 at all!", "rapport.pdf", "x.pdf")).toBe("invalid");
    expect(pdfAttachment({ content: PDF }, "rapport.pdf", "x.pdf")).toBe("invalid");
  });

  it("refuses a file larger than the limit", () => {
    const big = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(PDF_MAX_BYTES)]).toString(
      "base64",
    );
    expect(pdfAttachment(big, "rapport.pdf", "x.pdf")).toBe("invalid");
  });
});

describe("safePdfFilename", () => {
  it("always ends in .pdf, whatever the name sent", () => {
    expect(safePdfFilename("facture.exe", "x.pdf")).toBe("facture.exe.pdf");
    expect(safePdfFilename("facture.html", "x.pdf")).toBe("facture.html.pdf");
    expect(safePdfFilename("Rapport Éloïse (2).PDF", "x.pdf")).toBe("Rapport Éloïse (2).pdf");
  });

  it("keeps no path, quote or control character", () => {
    expect(safePdfFilename("../../etc/passwd", "x.pdf")).toBe("etcpasswd.pdf");
    expect(safePdfFilename('a"b\r\nc<d>.pdf', "x.pdf")).toBe("abcd.pdf");
  });

  it("falls back when nothing is left", () => {
    expect(safePdfFilename("///", "x.pdf")).toBe("x.pdf");
    expect(safePdfFilename(42, "x.pdf")).toBe("x.pdf");
    expect(safePdfFilename("a".repeat(500), "x.pdf")).toHaveLength(100);
  });
});

describe("the routes", () => {
  const sent: Array<Record<string, unknown>> = [];

  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("RESEND_API_KEY", "re_test_dummy");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ id: "email" }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const post = (handler: Parameters<typeof toRouteHandler>[0], body: unknown) =>
    toRouteHandler(handler)(
      new Request("http://localhost/api/x", { method: "POST", body: JSON.stringify(body) }),
    );

  it("send-report: refuses a file that is not a PDF, and sends nothing", async () => {
    const response = await post(sendReportHandler, {
      contact: { email: "victim@example.com", prenom: "Eve" },
      pdfBase64: HTML,
      pdfFilename: "facture.html",
    });
    expect(response.status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it("send-report: the report of the estimator leaves as a PDF", async () => {
    const response = await post(sendReportHandler, {
      contact: { email: "client@example.com", prenom: "Anne" },
      ref: "LK-1",
      pdfBase64: PDF,
      pdfFilename: "Rapport-valorisation-Anne-LK-1.pdf",
    });
    expect(response.status).toBe(200);
    expect(sent[0]?.attachments).toEqual([
      { filename: "Rapport-valorisation-Anne-LK-1.pdf", content: PDF },
    ]);
  });

  it("contact: refuses a file that is not a PDF, and sends nothing", async () => {
    const response = await post(contactHandler, {
      source: "contact",
      data: { email: "a@example.com", prenom: "Eve" },
      pdfBase64: EXE,
      pdfFilename: "devis.exe",
    });
    expect(response.status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it("contact: a PDF reaches the team under a cleaned name", async () => {
    const response = await post(contactHandler, {
      source: "estimation",
      data: { email: "a@example.com", prenom: "Anne" },
      pdfBase64: PDF,
      pdfFilename: "../Rapport.pdf",
      sendToClient: false,
    });
    expect(response.status).toBe(200);
    expect(sent[0]?.attachments).toEqual([{ filename: "Rapport.pdf", content: PDF }]);
  });
});
