// Models of the assistant (SPEC-V2 section 3), never written anywhere else.
// The identifiers can be changed without a deployment of code
// (AI_MODEL_FAST, AI_MODEL_SMART, AI_MODEL_QUICK). The fast and the smart
// models must accept adaptive thinking and the effort setting: Claude
// Sonnet 5.5 and Claude Opus 5.5 do. The quick model is called without
// either (QUICK_READ_SETTINGS).

export const MODELS = {
  /** Conversation, suggestions, pre-analysis: where speed counts. */
  fast: process.env.AI_MODEL_FAST || "claude-sonnet-5-5",
  /** Documents of the sale, an offer explained, the daily brief of the admin. */
  smart: process.env.AI_MODEL_SMART || "claude-opus-5-5",
  /**
   * The quick read of a document of a property without `ai_extended`
   * (DECISIONS.md 2026-12-10): its type, its date, its validity. The
   * cheapest model.
   */
  quick: process.env.AI_MODEL_QUICK || "claude-haiku-5-5",
} as const;

/**
 * The conversation: adaptive thinking (the model thinks when a question
 * needs it) at low effort, the level advised for a chat; the answers stay
 * short. 16 000 tokens at most per answer, thinking included: a cap on the
 * cost of one message, far above a real answer.
 */
export const CHAT_SETTINGS = {
  effort: "low",
  maxTokens: 16_000,
  /** Calls of the model in one turn (tools read, then the answer). */
  maxSteps: 6,
} as const;

/**
 * The assistant of the public site (DECISIONS.md 2026-11-07): short answers
 * (120 words, about 250 tokens), no tool, one call per question; 1 500
 * tokens at most, thinking included, a cap on what a question of a visitor
 * costs (also checked by ai_visitor_answer).
 */
export const VISITOR_SETTINGS = {
  maxTokens: 1_500,
} as const;

/**
 * A suggestion (L1-29): a reply in the messaging, a description of a
 * listing; one call, not streamed, adaptive thinking at low effort. 4 000
 * tokens at most, thinking included: a description is about 300.
 */
export const SUGGESTION_SETTINGS = {
  effort: "low",
  maxTokens: 4_000,
  /** The seller waits for it on the screen: 30 s and one retry at most. */
  timeoutMs: 30_000,
  maxRetries: 1,
} as const;

/**
 * A file read by the model (L3-05: the documents of a sale): one call of
 * MODELS.smart, not streamed, adaptive thinking at medium effort (a document
 * is read whole, its facts copied exactly). 16 000 tokens at most, thinking
 * included: an analysis is about 1 500, the rest is room to think about a
 * long document without the answer being cut off. Nobody waits for it on a
 * screen: 45 seconds per try, and the retries of the SDK (a quota, the
 * service busy) within the time the caller has.
 */
export const ATTACHMENT_SETTINGS = {
  effort: "medium",
  maxTokens: 16_000,
  timeoutMs: 45_000,
  maxRetries: 2,
} as const;

/**
 * The quick read of a document (DECISIONS.md 2026-12-10): one call of
 * MODELS.quick, not streamed, without thinking; its answer is a small JSON
 * (about 100 tokens). Only the beginning of the document is sent: its first
 * pages as a file, or the first characters of its text (`maxChars`, about
 * 2 500 tokens) when it is longer. Nobody waits for it on a screen.
 */
export const QUICK_READ_SETTINGS = {
  maxTokens: 1_000,
  /** Pages of a PDF sent as a file; beyond, its text. */
  maxPages: 3,
  /** Characters of extracted text sent at most. */
  maxChars: 8_000,
  timeoutMs: 30_000,
  maxRetries: 2,
} as const;

/**
 * Prices of the models in dollars per million tokens (input, output), as
 * verified on 2026-10-15 (SPEC-V2 section 3, DECISIONS.md), Haiku added on
 * 2026-12-10: the cost of the back office (/admin/assistant, L1-30d) is shown
 * from them, an indication only (tokens read from the cache cost less,
 * written to it a little more). A model not listed shows its tokens without
 * a cost there; the budget of the month counts it at the highest price
 * (core/ai/budget.ts).
 */
export const MODEL_PRICES_USD: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};
