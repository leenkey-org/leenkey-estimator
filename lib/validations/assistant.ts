import { z } from "zod";

// The assistant (L1-28, SPEC-V2 section 12): what the browser sends to the
// route /api/ai/chat and to the actions of confirmation.

/** A message to the assistant: 2 000 characters at most. */
export const ASSISTANT_MESSAGE_MAX = 2_000;

/** The contexts open to the browser: the seller (L1-28), the buyer (L2-06). */
export const ASSISTANT_CONTEXTS = ["seller", "buyer"] as const;
export type AssistantContext = (typeof ASSISTANT_CONTEXTS)[number];

const common = {
  conversationId: z.string().uuid().nullish(),
  context: z.enum(ASSISTANT_CONTEXTS),
  /** The property the conversation is about (a new conversation only). */
  propertyId: z.string().uuid().nullish(),
  /** The listing the buyer is reading when they write (the page the assistant is opened from). */
  listingId: z.string().uuid().nullish(),
  /**
   * The paid property whose count of the day the message uses, chosen by
   * the seller for a conversation about no property when they have several
   * (DECISIONS.md 2026-12-17); checked by the server.
   */
  quotaPropertyId: z.string().uuid().nullish(),
};

/** A message of the person, or the turn going on after their confirmations. */
export const chatRequestSchema = z.union([
  z.object({ ...common, message: z.string().trim().min(1).max(ASSISTANT_MESSAGE_MAX) }).strict(),
  z.object({ ...common, conversationId: z.string().uuid(), resume: z.literal(true) }).strict(),
]);

export type ChatRequest = z.infer<typeof chatRequestSchema>;

/** A question of a visitor of the public site: 500 characters at most (also in SQL). */
export const VISITOR_MESSAGE_MAX = 500;

/** A question to the assistant of the public site (no account, no property). */
export const visitorChatSchema = z
  .object({
    conversationId: z.string().uuid().nullish(),
    message: z.string().trim().min(1).max(VISITOR_MESSAGE_MAX),
  })
  .strict();

export type VisitorChatRequest = z.infer<typeof visitorChatSchema>;

/** A change proposed by the assistant, confirmed or cancelled by the person. */
export const toolCallSchema = z.object({
  conversationId: z.string().uuid(),
  toolCallId: z.string().min(1).max(200),
});

/** A reply suggested to the seller of a conversation of the messaging (L1-29). */
export const replySuggestionSchema = z.object({ conversationId: z.string().uuid() }).strict();

/**
 * A description drafted for the listing of a property (L1-29): what the
 * seller already wrote in the field is given as notes (the field holds 1 200
 * characters, a pasted text is cut there).
 */
export const descriptionDraftSchema = z
  .object({ propertyId: z.string().uuid(), notes: z.string().max(6_000) })
  .strict();

/**
 * A request to the Leenkey team summed up by the assistant (L1-31): its
 * subject in a few words, its text. The database takes more (200 and 4 000
 * characters) and asks for 10 characters of text too.
 */
export const CASE_SUBJECT_MAX = 120;
export const CASE_SUMMARY_MIN = 10;
export const CASE_SUMMARY_MAX = 1_500;

/**
 * A request written by the person themselves, where the assistant cannot
 * sum it up (its daily limit reached): as long as the question it could not
 * take. About the property of the conversation, read by the server from
 * conversationId; propertyId (the page) only counts before a conversation
 * exists.
 */
export const caseRequestSchema = z
  .object({
    conversationId: z.string().uuid().nullish(),
    propertyId: z.string().uuid().nullish(),
    message: z.string().trim().min(CASE_SUMMARY_MIN).max(ASSISTANT_MESSAGE_MAX),
  })
  .strict();

/** Who the person can write to at the daily limit: the conversation, or the property of the page. */
export const assistantHelpSchema = z
  .object({
    conversationId: z.string().uuid().nullish(),
    propertyId: z.string().uuid().nullish(),
  })
  .strict();
