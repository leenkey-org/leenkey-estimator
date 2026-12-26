import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { isAiMock, streamModel, type ModelCall } from "@/core/ai/client";
import { buildHistory, type StoredToolResult } from "@/core/ai/conversation";
import { knowledgeCards } from "@/core/ai/knowledge";
import { findConversation, logResult, logUser, openConversation, readLog } from "@/core/ai/log";
import { pausedByBreaker } from "@/core/ai/budget";
import { MODELS } from "@/core/ai/models";
import { systemPrompt } from "@/core/ai/prompts";
import { AI_DAILY_LIMITS, dailyLimit } from "@/core/ai/quotas";
import type { AnyAiTool, ToolContext } from "@/core/ai/tools/types";
import type { SessionProfile } from "@/core/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ChatRequest } from "@/lib/validations/assistant";
import { buyerFile } from "./buyer-data";
import { buyerContextText, sellerContextText } from "./context";
import { freeAssistantPaused } from "./free-pause";
import { mockModel } from "./mock";
import { paidPropertyQuotas } from "./quota";
import { ACCOUNT_COUNTER, quotaCounter, type QuotaCounter } from "./quota-counter";
import { sellerFile } from "./seller-data";
import { toolsFor } from "./tools";

// A turn of the assistant of a seller (L1-28) or of a buyer (L2-06), prepared
// before the answer streams (app/api/ai/chat/route.ts): the conversation
// (found or opened), the message of the person counted against their daily
// limit and logged with their file, the history, the system prompt with the
// FAQ of their audience, the tools of their context.

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** History of a turn: the last 10 messages of the person and what followed each (SPEC: about 20 messages). */
export const HISTORY_TURNS = 10;

/** What the model reads of an action the person did not confirm. */
export const DECLINED = "The person cancelled this action: nothing was changed.";
export const SUPERSEDED =
  "Not run: the person wrote a new message before answering this action; nothing was changed.";

export type PreparedTurn = {
  conversationId: string;
  supabase: Supabase;
  model: string;
  callModel: ModelCall;
  system: string;
  tools: AnyAiTool[];
  messages: Anthropic.MessageParam[];
  ctx: ToolContext;
};

export type PrepareError =
  /** paused: the free assistant, for the rest of the month (DECISIONS.md 2026-12-13). */
  | { error: "not_found" | "pending" | "nothing" | "unavailable" | "invalid" | "paused" }
  | { error: "quota"; limit: number };

type Prepared = { ok: true; data: PreparedTurn } | ({ ok: false } & PrepareError);

/**
 * Every turn counts against a limit of the day, a message as the turn going
 * on after confirmations (`resume`): each one calls the model. Counted once
 * the turn is known to be valid, before anything is written, on the count
 * the message uses (leenkey/ai/quota-counter.ts, DECISIONS.md 2026-12-17):
 * a property under a paid plan has its own, everything else the account's.
 * A message on the count of the account is refused first while the breaker
 * of the month holds (DECISIONS.md 2026-12-13): not counted then; one on a
 * paid property is never paused.
 */
export async function consumeQuota(
  supabase: Supabase,
  profile: SessionProfile,
  counter: QuotaCounter = ACCOUNT_COUNTER,
): Promise<{ ok: true } | ({ ok: false } & PrepareError)> {
  const onPaidProperty = counter.kind === "property";
  if (pausedByBreaker(profile.roles, { onPaidProperty }) && (await freeAssistantPaused(supabase))) {
    return { ok: false, error: "paused" };
  }
  const limit = onPaidProperty ? AI_DAILY_LIMITS.paidProperty : dailyLimit(profile.roles);
  // No limit (an admin): the largest the function takes, the turn still counted.
  const quota = await supabase.rpc("ai_quota_consume", {
    p_limit: limit ?? 2_147_483_647,
    ...(onPaidProperty ? { p_property: counter.propertyId } : {}),
  });
  if (quota.error) {
    console.error("[ai] quota failed", {
      user_id: profile.id,
      entity_id: onPaidProperty ? counter.propertyId : undefined,
      code: quota.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!quota.data[0]?.allowed) return { ok: false, error: "quota", limit: limit ?? 0 };
  return { ok: true };
}

/**
 * The count of a message of the person (leenkey/ai/quota-counter.ts): their
 * paid properties read with their session; null when they cannot be read,
 * "choose" when the seller has several and chose none of them.
 */
export async function counterFor(
  supabase: Supabase,
  profile: SessionProfile,
  input: { context: "seller" | "buyer"; about: string | null; chosen?: string | null },
): Promise<QuotaCounter | "choose" | null> {
  const admin = profile.roles.includes("admin");
  if (admin || input.context === "buyer") return ACCOUNT_COUNTER;
  const paid = await paidPropertyQuotas(supabase, profile);
  if (!paid) return null;
  return (
    quotaCounter({ ...input, paid: paid.map((property) => property.propertyId), admin }) ?? "choose"
  );
}

/** The last message of a history holds results of tools not answered yet. */
const endsWithResults = (messages: readonly Anthropic.MessageParam[]) => {
  const last = messages.at(-1);
  return (
    last?.role === "user" &&
    Array.isArray(last.content) &&
    last.content.some((block) => block.type === "tool_result")
  );
};

/**
 * The file of the person in the context of the turn: the properties a
 * conversation may be about, and the summary given to the model with their
 * message.
 */
type TurnFile = {
  owns(propertyId: string): boolean;
  contextText(propertyId: string | null): string;
};

async function turnFile(
  profile: SessionProfile,
  request: ChatRequest,
  inApp: boolean,
): Promise<TurnFile | null> {
  const now = new Date();
  if (request.context === "buyer") {
    const file = await buyerFile(profile.id, request.listingId ?? null);
    if (!file) return null;
    return {
      // A conversation of a buyer is about no property of theirs.
      owns: () => false,
      contextText: () => buyerContextText({ firstName: profile.firstName, now, file, inApp }),
    };
  }
  const file = await sellerFile(profile.id);
  if (!file) return null;
  return {
    owns: (propertyId) => file.properties.some((property) => property.id === propertyId),
    contextText: (propertyId) =>
      sellerContextText({
        firstName: profile.firstName,
        now,
        overview: file.overview,
        total: file.properties.length,
        propertyId,
        inApp,
      }),
  };
}

export async function prepareTurn(
  profile: SessionProfile,
  request: ChatRequest,
  /** The message comes from the mobile application: said in the file (base.md). */
  inApp: boolean = false,
): Promise<Prepared> {
  const supabase = await createClient();
  const context = request.context;

  let conversationId = request.conversationId ?? null;
  // The property of the conversation: given when it opens, kept after (a seller only).
  let about = context === "seller" ? (request.propertyId ?? null) : null;
  if (conversationId) {
    const found = await findConversation(supabase, profile.id, conversationId);
    if (!found.ok) return { ok: false, error: "unavailable" };
    if (!found.data || found.data.context !== context) return { ok: false, error: "not_found" };
    about = found.data.entityId;
  }

  const [cards, file] = await Promise.all([
    knowledgeCards(context),
    turnFile(profile, request, inApp),
  ]);
  if (!cards.ok || !file) return { ok: false, error: "unavailable" };

  const ready = (history: ReturnType<typeof buildHistory>): Prepared => ({
    ok: true,
    data: {
      conversationId: conversationId ?? "",
      supabase,
      model: MODELS.fast,
      callModel: isAiMock() ? mockModel : streamModel,
      system: systemPrompt(context, cards.data),
      tools: toolsFor(context),
      messages: history.messages,
      ctx: { profileId: profile.id, roles: profile.roles, context, stepCode: null },
    },
  });

  // The count of the message: the property of the conversation, or the one chosen.
  const consumeOn = async (
    property: string | null,
  ): Promise<{ ok: true } | ({ ok: false } & PrepareError)> => {
    const counter = await counterFor(supabase, profile, {
      context,
      about: property,
      chosen: request.quotaPropertyId ?? null,
    });
    if (!counter) return { ok: false, error: "unavailable" };
    if (counter === "choose") return { ok: false, error: "invalid" };
    return consumeQuota(supabase, profile, counter);
  };

  if ("resume" in request) {
    // Going on after confirmations: the history ends with their results, not yet answered.
    if (!conversationId) return { ok: false, error: "not_found" };
    const log = await readLog(supabase, conversationId);
    if (!log.ok) return { ok: false, error: "unavailable" };
    const history = buildHistory(log.data, { maxTurns: HISTORY_TURNS });
    if (history.pending.length > 0) return { ok: false, error: "pending" };
    if (!endsWithResults(history.messages)) return { ok: false, error: "nothing" };
    const quota = await consumeOn(about);
    return quota.ok ? ready(history) : quota;
  }

  if (about && !file.owns(about)) {
    // Deleted since the conversation opened: about none of them now.
    if (request.conversationId) about = null;
    else return { ok: false, error: "invalid" };
  }
  const quota = await consumeOn(about);
  if (!quota.ok) return quota;

  if (!conversationId) {
    conversationId = await openConversation(supabase, profile.id, context, about);
    if (!conversationId) return { ok: false, error: "unavailable" };
  } else {
    // Actions left waiting: the person wrote instead of answering them.
    const log = await readLog(supabase, conversationId);
    if (!log.ok) return { ok: false, error: "unavailable" };
    for (const call of buildHistory(log.data, { maxTurns: 1 }).pending) {
      const result: StoredToolResult = {
        type: "tool_result",
        tool_use_id: call.id,
        name: call.name,
        status: "superseded",
        result: SUPERSEDED,
      };
      if ((await logResult(supabase, conversationId, result)) === "failed") {
        return { ok: false, error: "unavailable" };
      }
    }
  }

  const contextText = file.contextText(about);
  const logged = await logUser(supabase, conversationId, {
    type: "user",
    text: request.message,
    context: contextText,
  });
  if (logged !== "ok") return { ok: false, error: "unavailable" };

  const log = await readLog(supabase, conversationId);
  if (!log.ok) return { ok: false, error: "unavailable" };
  const history = buildHistory(log.data, { maxTurns: HISTORY_TURNS });
  if (history.pending.length > 0) return { ok: false, error: "pending" };
  return ready(history);
}
