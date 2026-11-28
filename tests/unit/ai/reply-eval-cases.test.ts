import { describe, expect, it, vi } from "vitest";
import {
  EVAL_BUYER_ID,
  EVAL_PROPERTY,
  REPLY_CASES,
  brokenRules,
} from "../../fixtures/reply-suggestions";

// The cases of the evaluation of the suggested reply against the real model
// (`npm run ai:eval-replies`, tests/eval/reply-suggestions.eval.test.ts),
// checked here without it: each good reply passes the rules a pattern
// checks, each bad one breaks one, and what the model is given holds the
// documents of the case, never the date of the DPE.

vi.mock("server-only", () => ({}));

const { buildPropertyKnowledge } = await import("@/leenkey/ai/property-knowledge");
const { propertyFacts } = await import("@/leenkey/ai/suggestions");

describe("the cases of the evaluation of the suggested reply", () => {
  it.each(REPLY_CASES.map((item) => [item.name, item] as const))("%s", (_name, item) => {
    expect(brokenRules(item, item.good)).toEqual([]);
    expect(brokenRules(item, item.bad).length).toBeGreaterThan(0);
    const { block, sources } = buildPropertyKnowledge({
      propertyId: EVAL_PROPERTY.id,
      facts: propertyFacts(EVAL_PROPERTY, { withPrice: true }),
      documents: item.documents,
      buyerId: EVAL_BUYER_ID,
    });
    expect(sources).toHaveLength(1 + item.documents.length);
    // The date of the DPE (a fact of its analysis) never; another diagnostic keeps its own.
    expect(block).not.toMatch(/14\/03\/2025|Date de réalisation/);
    for (const pattern of item.sources?.include ?? []) {
      expect(
        sources.some((source) => pattern.test(source.shown)),
        String(pattern),
      ).toBe(true);
    }
  });
});
