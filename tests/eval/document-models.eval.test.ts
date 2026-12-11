import { describe, expect, it, vi } from "vitest";

// `npm run ai:compare-docs` (DECISIONS.md 2026-12-10): the full analysis of
// 10 documents of STAGING by another model (claude-sonnet-5-5 by default),
// compared field by field with the one stored, and what it cost. Billed
// (about 2 $), never run by the CI nor by `npm run test`; refused against
// production. The settings: scripts/ai-compare-document-models.ts.

vi.mock("server-only", () => ({}));

const ready = Boolean(
  process.env.ANTHROPIC_API_KEY?.trim() &&
  process.env.STAGING_SUPABASE_URL &&
  process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY,
);

describe.skipIf(!ready)("another model for the analysis of the documents", () => {
  it(
    "compares 10 documents of staging with their stored analysis",
    async () => {
      const { compareDocumentModels, refusal } =
        await import("@/scripts/ai-compare-document-models");
      const refused = refusal();
      expect(refused, refused ?? "").toBeNull();
      const table = await compareDocumentModels();
      console.info(`\n${table}\n`);
      expect(table).toContain("Coût de ce passage");
    },
    20 * 60_000,
  );
});
