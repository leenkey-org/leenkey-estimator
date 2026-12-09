import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";

// « Fiche technique transmise vide » (Cédric, DECISIONS.md 2026-12-02): the
// CSP of every response said « object-src 'none' », and the PDF drawn by the
// site went out with it. A browser shows an inline PDF in its built-in
// viewer, a plugin governed by object-src: Chrome refused it and opened an
// empty page, Safari drew nothing; a test that only fetched the file never
// saw it. Each route of app/ that serves a PDF inline must now be answered
// with a CSP that lets the viewer open it, and only those routes.

const APP = path.join(process.cwd(), "app");

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

/** « app/(app)/visites/[id]/fiche-technique/route.ts » → « /visites/x1/fiche-technique ». */
function urlOf(file: string): string {
  const segments = path
    .relative(APP, path.dirname(file))
    .split(path.sep)
    .filter((segment) => !/^\(.*\)$/.test(segment))
    .map((segment) => (/^\[.*\]$/.test(segment) ? "x1" : segment));
  return `/${segments.join("/")}`;
}

/** The headers Next.js sends for a path: every matching rule, in order, the last value winning. */
async function headersFor(pathname: string): Promise<Record<string, string>> {
  const { default: config } = await import("@/next.config");
  const rules = (await config.headers?.()) ?? [];
  const sent: Record<string, string> = {};
  for (const rule of rules) {
    if (
      getPathMatch(rule.source, { removeUnnamedParams: true, strict: true })(pathname) === false
    ) {
      continue;
    }
    for (const header of rule.headers) sent[header.key.toLowerCase()] = header.value;
  }
  return sent;
}

const objectSrc = (csp: string | undefined) =>
  /(?:^|;)\s*object-src ([^;]*)/.exec(csp ?? "")?.[1]?.trim() ?? null;

const inlinePdfRoutes = routeFiles(APP)
  .filter((file) => {
    const source = readFileSync(file, "utf8");
    return source.includes('"application/pdf"') && /inline; filename=/.test(source);
  })
  .map(urlOf);

describe("the PDF served inline", () => {
  it("are known: the offer, the technical sheet of a visit, the mocked invoice", () => {
    expect(inlinePdfRoutes.sort()).toEqual([
      "/offres/x1/pdf",
      "/vendeur/formule/document",
      "/visites/x1/fiche-technique",
    ]);
  });

  it.each(inlinePdfRoutes)(
    "%s opens in the viewer of the browser (object-src 'self')",
    async (url) => {
      const sent = await headersFor(url);
      expect(objectSrc(sent["content-security-policy"])).toBe("'self'");
      // The rest of the policy and of the headers stays.
      expect(sent["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(sent["content-security-policy"]).toContain("base-uri 'self'");
      expect(sent["x-content-type-options"]).toBe("nosniff");
      expect(sent["strict-transport-security"]).toMatch(/^max-age=\d+$/);
    },
  );

  it("every other response keeps object-src 'none'", async () => {
    for (const url of [
      "/acheter",
      "/visites/x1",
      "/visites/x1/ics",
      "/offres/x1",
      "/vendeur/formule",
    ]) {
      expect(objectSrc((await headersFor(url))["content-security-policy"]), url).toBe("'none'");
    }
  });
});

// « Fiche technique vide » again (Cédric, 2026-12-06): on Vercel each route
// only ships the files it is traced with. The PDF engine loads its standard
// fonts by a dynamic require the tracing misses, and our fonts are read from
// the disk: the sheet failed on Vercel with « Cannot find module
// …/pdfkit/js/standard-fonts/Helvetica.cjs », never locally. Every route that
// draws a PDF must declare them.
describe("files of the routes that draw a PDF", () => {
  it("each route that renders a PDF declares the fonts in outputFileTracingIncludes", async () => {
    const { default: config, PDF_FILES } = await import("@/next.config");
    const includes = config.outputFileTracingIncludes ?? {};
    const drawing = routeFiles(APP).filter((file) =>
      readFileSync(file, "utf8").includes("renderOfferPdf"),
    );
    expect(drawing.length).toBeGreaterThanOrEqual(2);
    for (const file of drawing) {
      const route = urlOf(file).replace(/x1/g, "[id]");
      expect(includes[route], route).toEqual(PDF_FILES);
    }
    expect(PDF_FILES).toContain("./node_modules/pdfkit/js/standard-fonts/**/*.cjs");
  });

  // The logo of the header (DECISIONS.md 2026-12-09) is read from the disk too.
  it("declares the logo the renderer reads, and the file exists", async () => {
    const { PDF_FILES } = await import("@/next.config");
    expect(PDF_FILES).toContain("./public/brand/logo-pdf.png");
    expect(
      readFileSync(path.join(process.cwd(), "public/brand/logo-pdf.png")).length,
    ).toBeGreaterThan(1000);
    const renderer = readFileSync(path.join(process.cwd(), "leenkey/offers/pdf.tsx"), "utf8");
    expect(renderer).toContain('"public/brand/logo-pdf.png"');
  });
});
