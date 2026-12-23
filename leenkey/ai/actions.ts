"use server";

import { isAppRequest } from "@/core/native/request";
import { revalidatePath } from "next/cache";
import { describeError } from "@/core/ai/client";
import { buildHistory, type StoredToolResult } from "@/core/ai/conversation";
import { findConversation, logResult, readLog } from "@/core/ai/log";
import { getProfile, missingAcceptances } from "@/core/auth/session";
import { hasEntitlement } from "@/leenkey/billing/entitlements";
import { listConversations } from "@/leenkey/messaging/queries";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { advisorConversation } from "@/leenkey/properties/dashboard";
import { createClient } from "@/lib/supabase/server";
import {
  ASSISTANT_CONTEXTS,
  assistantHelpSchema,
  caseRequestSchema,
  descriptionDraftSchema,
  replySuggestionSchema,
  toolCallSchema,
} from "@/lib/validations/assistant";
import { DECLINED } from "./assistant";
import { caseSubject } from "./case-request";
import { assistantConversation, isFailure } from "./queries";
import {
  draftListingDescription,
  suggestReply,
  type SuggestionError,
  type SuggestionResult,
} from "./suggestions";
import { toolsFor } from "./tools";
import type { AssistantConversation } from "./types";

// The person answers an action proposed by the assistant (SPEC-V2 section
// 12, ConfirmActionCard): « Confirmer » runs the tool with their session
// (RLS), which writes its change and its result in the log in one
// transaction (ai_listing_update; propose_visit_slot logs its result itself,
// once its invitation is created); « Annuler » runs nothing. An action is
// answered once: a second click, another tab or a message written meanwhile
// finds it answered, and nothing more is written. Once every action of the
// answer is answered, the browser asks the route /api/ai/chat to go on (a
// stream, which a server action does not give, CLAUDE.md section 8).

export type ToolCallResult =
  | {
      ok: true;
      data: {
        /** What became of the action: run, failed (nothing written) or cancelled. */
        outcome: "confirmed" | "error" | "declined";
        /** Actions of the same answer still waiting: 0, the turn may go on. */
        remaining: number;
      };
    }
  | { ok: false; error: "auth" | "conditions" | "invalid" | "not_found" | "unavailable" };

/** The output of a tool that writes when the call was answered meanwhile. */
const answered = (output: unknown) =>
  typeof output === "object" && output !== null && "answered" in output && output.answered === true;

async function answer(input: unknown, confirm: boolean): Promise<ToolCallResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if ((await missingAcceptances(profile.id)).length > 0) return { ok: false, error: "conditions" };
  const parsed = toolCallSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { conversationId, toolCallId } = parsed.data;

  const supabase = await createClient();
  const conversation = await findConversation(supabase, profile.id, conversationId);
  if (!conversation.ok) return { ok: false, error: "unavailable" };
  if (!conversation.data || !profile.roles.includes(conversation.data.context)) {
    return { ok: false, error: "not_found" };
  }
  const log = await readLog(supabase, conversationId);
  if (!log.ok) return { ok: false, error: "unavailable" };
  const pending = buildHistory(log.data, { maxTurns: 1 }).pending;
  const call = pending.find((candidate) => candidate.id === toolCallId);
  // Already answered, or not an action of the last answer.
  if (!call) return { ok: false, error: "not_found" };
  const remaining = pending.length - 1;

  const context = conversation.data.context;
  const tool = toolsFor(context).find(
    (candidate) => candidate.name === call.name && candidate.requiresConfirmation,
  );
  if (!tool) return { ok: false, error: "not_found" };

  if (!confirm) {
    const declined: StoredToolResult = {
      type: "tool_result",
      tool_use_id: call.id,
      name: call.name,
      status: "declined",
      result: DECLINED,
    };
    const logged = await logResult(supabase, conversationId, declined);
    if (logged === "failed") return { ok: false, error: "unavailable" };
    if (logged === "duplicate") return { ok: false, error: "not_found" };
    return { ok: true, data: { outcome: "declined", remaining } };
  }

  const toolInput = tool.input.safeParse(call.input);
  let output: unknown;
  if (!toolInput.success) {
    output = { updated: false, error: "Invalid input: nothing was changed." };
  } else {
    try {
      output = await tool.execute(toolInput.data, {
        profileId: profile.id,
        roles: profile.roles,
        context,
        stepCode: null,
        call: { conversationId, toolUseId: call.id, name: call.name },
      });
    } catch (error) {
      console.error("[ai] confirmed tool failed", {
        user_id: profile.id,
        entity_id: conversationId,
        tool: call.name,
        error: describeError(error),
      });
      output = { updated: false, error: "The change could not be made: nothing was changed." };
    }
  }
  // Answered meanwhile (a second click, another tab, a new message): nothing written.
  if (answered(output)) return { ok: false, error: "not_found" };
  if (!isFailure(output)) {
    // Written with its result in the log. The pages of the seller show it
    // (L1-14b); those of the buyer, the draft of an offer (L2-06).
    if (context === "buyer") {
      revalidatePath("/acquereur", "layout");
      revalidatePath("/offres/nouvelle");
    } else {
      revalidatePath("/vendeur", "layout");
      // An invitation to visit is a notice in the conversation with the buyer.
      if (call.name === "propose_visit_slot") revalidatePath("/messages", "layout");
    }
    return { ok: true, data: { outcome: "confirmed", remaining } };
  }
  // Nothing written: the reason in the log, for the model and the person.
  const failed: StoredToolResult = {
    type: "tool_result",
    tool_use_id: call.id,
    name: call.name,
    status: "confirmed",
    result: output,
  };
  const logged = await logResult(supabase, conversationId, failed);
  if (logged === "failed") return { ok: false, error: "unavailable" };
  if (logged === "duplicate") return { ok: false, error: "not_found" };
  return { ok: true, data: { outcome: "error", remaining } };
}

/** « Confirmer »: the action runs, with the session of the person. */
export async function confirmToolCall(input: unknown): Promise<ToolCallResult> {
  return answer(input, true);
}

/** « Annuler »: nothing runs; the assistant reads that nothing changed. */
export async function declineToolCall(input: unknown): Promise<ToolCallResult> {
  return answer(input, false);
}

/** The adviser of a property, in the messaging; null: its plan has none. */
async function advisorHref(propertyId: string): Promise<string | null> {
  if (!(await hasEntitlement(propertyId, "advisor"))) return null;
  const conversations = await listConversations();
  const advisor = conversations.ok ? advisorConversation(conversations.data, propertyId) : null;
  return advisor ? `${ROUTES.messages}/${advisor.id}` : ROUTES.messages;
}

export type AssistantHelp = {
  /** The conversation with the adviser of the property; null: the plan has none. */
  advisorHref: string | null;
  /**
   * The plans of the property (or of the seller, without a property); null in
   * the mobile application, where no plan is proposed (DECISIONS.md 2026-12-23).
   */
  plansHref: string | null;
};

/**
 * Who a seller can write to once the assistant has reached its daily limit
 * (decision of 2026-11-11): the adviser of the property of the conversation
 * when its plan has one, shown greyed with the way to the plans otherwise;
 * the Leenkey team in every case (sendCaseRequest). Read by the server: the
 * property is the one of the conversation, and a right is never a plan name.
 */
export async function assistantHelp(
  input: unknown,
): Promise<{ ok: true; data: AssistantHelp } | { ok: false; error: "auth" | "unavailable" }> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = assistantHelpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "unavailable" };
  const supabase = await createClient();
  let propertyId = parsed.data.propertyId ?? null;
  if (parsed.data.conversationId) {
    const conversation = await findConversation(supabase, profile.id, parsed.data.conversationId);
    if (!conversation.ok) return { ok: false, error: "unavailable" };
    propertyId = conversation.data?.entityId ?? null;
  }
  const plansHref = propertyId ? `${ROUTES.plan}?bien=${propertyId}` : ROUTES.plan;
  return {
    ok: true,
    data: {
      advisorHref: propertyId ? await advisorHref(propertyId) : null,
      plansHref: (await isAppRequest()) ? null : plansHref,
    },
  };
}

export type CaseRequestResult =
  | { ok: true; data: { caseId: string } }
  | { ok: false; error: "auth" | "conditions" | "invalid" | "limit" | "unavailable" }
  /** The plan of the property has an adviser: the request is theirs, in the messaging. */
  | { ok: false; error: "advisor"; href: string };

/**
 * « Écrire à l'équipe Leenkey » (SPEC-V2 section 12, L1-31): the request the
 * person wrote themselves, where the assistant cannot sum it up (its daily
 * limit reached), becomes a case of the back office. About the property of
 * the conversation, read here (the page it is opened from may show another
 * one); a property whose plan has an adviser sends the person to them, as
 * the tool create_case does. The person cannot write a case: the function
 * SQL create_case (security definer) checks the account, the property and
 * the 5 open requests itself, and tells the team. No revalidatePath: no
 * page of the person shows their requests.
 */
export async function sendCaseRequest(input: unknown): Promise<CaseRequestResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if ((await missingAcceptances(profile.id)).length > 0) return { ok: false, error: "conditions" };
  const parsed = caseRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { message, conversationId } = parsed.data;
  const supabase = await createClient();
  let propertyId = parsed.data.propertyId ?? null;
  if (conversationId) {
    const conversation = await findConversation(supabase, profile.id, conversationId);
    if (!conversation.ok) return { ok: false, error: "unavailable" };
    propertyId = conversation.data?.entityId ?? null;
  }
  const advisor = propertyId ? await advisorHref(propertyId) : null;
  if (advisor) return { ok: false, error: "advisor", href: advisor };
  const create = (property: string | null) =>
    supabase.rpc("create_case", {
      p_subject: caseSubject(message),
      p_summary: message,
      p_source: "manual",
      p_property_id: property ?? undefined,
    });
  let { data, error } = await create(propertyId);
  // A property removed since: the request still reaches the team, about no property.
  if (error?.code === "42501" && propertyId) ({ data, error } = await create(null));
  if (!error && data) return { ok: true, data: { caseId: data } };
  if (error?.code === "54000") return { ok: false, error: "limit" };
  if (error?.code === "22023") return { ok: false, error: "invalid" };
  // 42501 here: an account suspended meanwhile. Said as a failure, not as a text to correct.
  if (error?.code !== "42501") {
    console.error("[ai] case request failed", {
      user_id: profile.id,
      entity_id: propertyId ?? undefined,
      code: error?.code,
    });
  }
  return { ok: false, error: "unavailable" };
}

/**
 * The last conversation of the person with the assistant of a context (the
 * seller, the buyer), to open it again (the panel).
 */
export async function loadAssistantConversation(
  context: unknown,
): Promise<
  { ok: true; data: AssistantConversation } | { ok: false; error: "auth" | "unavailable" }
> {
  const profile = await getProfile();
  const asked = ASSISTANT_CONTEXTS.find((candidate) => candidate === context);
  if (!profile || !asked || !profile.roles.includes(asked)) return { ok: false, error: "auth" };
  const conversation = await assistantConversation(profile, asked);
  return conversation.ok ? conversation : { ok: false, error: "unavailable" };
}

/**
 * The seller, signed in, conditions accepted (L1-29): a suggestion is theirs
 * only. Nothing is written but the log of the assistant, hence no
 * revalidatePath (CLAUDE.md section 9): the screen keeps the text.
 */
async function sellerOnly(): Promise<
  | { ok: true; profile: NonNullable<Awaited<ReturnType<typeof getProfile>>> }
  | {
      ok: false;
      error: SuggestionError;
    }
> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if ((await missingAcceptances(profile.id)).length > 0) return { ok: false, error: "conditions" };
  if (!profile.roles.includes("seller")) return { ok: false, error: "not_found" };
  return { ok: true, profile };
}

/** « Suggérer une réponse » (SPEC-V2 8.6): a reply to the last message of the buyer. */
export async function suggestReplyAction(input: unknown): Promise<SuggestionResult> {
  const parsed = replySuggestionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const seller = await sellerOnly();
  if (!seller.ok) return seller;
  return suggestReply(seller.profile, parsed.data.conversationId);
}

/** « Rédiger avec l'assistant » (SPEC-V2 8.3): a description, never saved here. */
export async function draftDescriptionAction(input: unknown): Promise<SuggestionResult> {
  const parsed = descriptionDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const seller = await sellerOnly();
  if (!seller.ok) return seller;
  return draftListingDescription({
    profile: seller.profile,
    propertyId: parsed.data.propertyId,
    notes: parsed.data.notes,
  });
}
