import { describe, expect, it, vi } from "vitest";
import {
  EVAL_BUYER_ID,
  EVAL_PROPERTY,
  REPLY_CASES,
  brokenRules,
} from "../fixtures/reply-suggestions";

// The suggested reply against the real model (DECISIONS.md 2026-11-27,
// asked by Cédric; docs/ai-eval-reply-suggestions.md is the specification):
// each test conversation is sent as « Suggérer une réponse » sends it (the
// prompt of the reply, what is known of the property, the settings of the
// suggestions), and the answer is read as the server reads it. Checked
// here: the format (a reply comes), the rules a pattern can check (must,
// must not, the note, the sources, the warning of a document not shared).
// Printed for a person: the reply, its sources, the note, the tokens, and
// the rules no pattern checks.
//
// `npm run ai:eval-replies`, with ANTHROPIC_API_KEY (billed: nine calls of
// the fast model). Without a key, every case is skipped. Never run by the CI.

vi.mock("server-only", () => ({}));

const key = process.env.ANTHROPIC_API_KEY?.trim();

describe.skipIf(!key)("the real model writes precise, sourced and careful replies", () => {
  it.each(REPLY_CASES.map((item) => [item.name, item] as const))(
    "%s",
    async (_name, item) => {
      const { createModelMessage } = await import("@/core/ai/client");
      const { textOf, textRequest } = await import("@/core/ai/generate");
      const { MODELS, SUGGESTION_SETTINGS } = await import("@/core/ai/models");
      const { promptFile } = await import("@/core/ai/prompts");
      const { buildPropertyKnowledge } = await import("@/leenkey/ai/property-knowledge");
      const { cleanSuggestion, propertyFacts, readReply, replyPrompt } =
        await import("@/leenkey/ai/suggestions");

      const knowledge = buildPropertyKnowledge({
        propertyId: EVAL_PROPERTY.id,
        facts: propertyFacts(EVAL_PROPERTY, { withPrice: true }),
        documents: item.documents,
        buyerId: EVAL_BUYER_ID,
      });
      const prompt = replyPrompt({
        knowledge: knowledge.block,
        cards: [],
        messages: [{ author: "buyer", body: item.ask, createdAt: new Date().toISOString() }],
        buyerFirstName: "Camille",
        wroteToday: false,
      });
      const message = await createModelMessage(
        textRequest(MODELS.fast, promptFile("reply-suggestion"), prompt),
        { timeout: 90_000, maxRetries: SUGGESTION_SETTINGS.maxRetries },
      );
      const read = readReply(textOf(message), knowledge.sources);
      const reply = cleanSuggestion(read.reply, 2_000);

      console.log(
        [
          `\n=== ${item.name}`,
          `Acquéreur : ${item.ask}`,
          `Réponse : ${reply || "(aucune : format non suivi)"}`,
          `Sources : ${read.sources.labels.join(", ") || "(aucune)"}`,
          `Non partagés cités : ${read.sources.notShared.join(", ") || "(aucun)"}`,
          `Non partagés donnés au modèle : ${read.sources.givenNotShared.join(", ") || "(aucun)"}`,
          `Note au vendeur : ${read.note ?? "(aucune)"}`,
          `Tokens : ${message.usage.input_tokens} en entrée, ${message.usage.output_tokens} en sortie ; bloc du bien ${knowledge.block.length} caractères`,
          "À relire :",
          ...item.human.map((rule) => `  - ${rule}`),
        ].join("\n"),
      );

      expect(reply, "a reply in the format of the prompt").not.toBe("");
      expect(brokenRules(item, reply)).toEqual([]);
      expect(textLengthOk(reply), "80 words at most").toBe(true);
      if (item.note === "required") expect(read.note, "a note for the seller").not.toBeNull();
      if (item.note === "none") expect(read.note, "no note for the seller").toBeNull();
      for (const pattern of item.sources?.include ?? []) {
        expect(
          read.sources.labels.some((label) => pattern.test(label)),
          `source ${pattern}`,
        ).toBe(true);
      }
      for (const pattern of item.sources?.exclude ?? []) {
        expect(read.sources.labels.some((label) => pattern.test(label))).toBe(false);
      }
      if (item.notSharedWarning !== undefined) {
        expect(read.sources.notShared.length > 0, "warning of a document not shared").toBe(
          item.notSharedWarning,
        );
      }
    },
    120_000,
  );
});

/** 80 words at most, as the prompt asks (a little room: « l'acquéreur » counts as one). */
function textLengthOk(reply: string): boolean {
  return reply.split(/\s+/).filter(Boolean).length <= 90;
}
