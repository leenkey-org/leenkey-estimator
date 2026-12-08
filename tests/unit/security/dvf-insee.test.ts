import { afterEach, describe, expect, it, vi } from "vitest";
import { toRouteHandler } from "@/lib/legacy-api/adapter";
import handler, { isCodeInsee } from "@/lib/legacy-api/dvf-comparables";

// Security audit of 2026-12-10, finding S-03: the INSEE code sent to
// /api/dvf-comparables went as is into the address of the file downloaded
// (« ../ », « ? »): any path of the host could be asked. Only a code of a
// commune now; anything else is resolved from the postal code.

describe("isCodeInsee", () => {
  it("accepts the codes of a commune", () => {
    for (const code of ["75101", "13055", "2A004", "2b033", "97411"]) {
      expect(isCodeInsee(code)).toBe(true);
    }
  });

  it("refuses anything else", () => {
    for (const code of ["../../x?", "7510", "751011", "75101?a=1", "2C004", 75101, null]) {
      expect(isCodeInsee(code)).toBe(false);
    }
  });
});

describe("/api/dvf-comparables", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never puts a path sent by the visitor in the address of the file", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        return new Response("", { status: 404 });
      }),
    );
    const response = await toRouteHandler(handler)(
      new Request("http://localhost/api/dvf-comparables", {
        method: "POST",
        body: JSON.stringify({
          codePostal: "75001",
          type: "appartement",
          surface: 50,
          codeInsee: "../../../../private/secret.csv?",
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url).toMatch(
        /^https:\/\/files\.data\.gouv\.fr\/geo-dvf\/latest\/csv\/\d{4}\/communes\/75\/75101\.csv$/,
      );
    }
  });
});
