import "server-only";
import { displayItems } from "@/core/ai/conversation";
import { lastConversation, readLog } from "@/core/ai/log";
import { AI_DAILY_LIMITS, dailyLimit, remainingToday } from "@/core/ai/quotas";
import type { AiContext } from "@/core/ai/tools/types";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { offerFormPath } from "@/leenkey/offers/paths";
import { sellerProperties } from "@/leenkey/properties/queries";
import { propertyName } from "@/leenkey/properties/sheet";
import { createClient } from "@/lib/supabase/server";
import { actionPreview } from "./previews";
import { paidPropertyQuotas } from "./quota";
import type { AssistantQuota } from "./quota-counter";
import { shownDocuments, shownListings, sourcesAfterAnswer } from "./shown";
import { toolsFor } from "./tools";
import type { ActionState, AssistantConversation, ChatItem } from "./types";

// The last conversation of the person with the assistant, as they see it
// again when they open it (L1-28): their messages, the answers, and the
// actions proposed with what became of them; those still waiting read their
// before and after again (the listing may have changed meanwhile); the
// listings a search showed (L2-06) and the documents an answer was written
// from (L3-07), read again from the log and checked.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where a confirmed action leads: the form of the offer prepared
 * (prefill_offer), the alerts of the buyer (create_alert, L3-06).
 */
export function actionHref(name: string, input: Record<string, unknown>): string | undefined {
  if (name === "create_alert") return ROUTES.buyerAlerts;
  if (name !== "prefill_offer") return undefined;
  const listingId = input.listingId;
  return typeof listingId === "string" && UUID.test(listingId)
    ? offerFormPath(listingId)
    : undefined;
}

/**
 * The messages left today to the person (DECISIONS.md 2026-12-13 and
 * 2026-12-17), shown near the field: on the count of the account, its limit
 * (core/ai/quotas.ts) less its count of the day (profiles.ai_messages_today),
 * null without a limit (the admin); on each property under a paid plan, 100
 * less its own count of the day, with its name. Undefined when it could not
 * be read (nothing shown).
 */
export async function remainingMessages(
  profile: { id: string; roles: readonly string[] },
  now = new Date(),
): Promise<AssistantQuota | undefined> {
  const supabase = await createClient();
  const [counted, paid] = await Promise.all([
    supabase
      .from("profiles")
      .select("ai_messages_today, ai_messages_date")
      .eq("id", profile.id)
      .maybeSingle(),
    paidPropertyQuotas(supabase, profile),
  ]);
  if (counted.error || !counted.data || !paid) return undefined;
  let names = new Map<string, string>();
  if (paid.length > 0) {
    const properties = await sellerProperties(profile.id);
    if (!properties.ok) return undefined;
    names = new Map(properties.data.map((property) => [property.id, propertyName(property)]));
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
  return {
    account: remainingToday(
      dailyLimit(profile.roles),
      { used: counted.data.ai_messages_today, date: counted.data.ai_messages_date },
      today,
    ),
    properties: paid.map((property) => ({
      id: property.propertyId,
      name: names.get(property.propertyId) ?? "",
      // Counted today by ai_paid_property_quotas (0 on another day).
      remaining: Math.max(0, AI_DAILY_LIMITS.paidProperty - property.used),
    })),
  };
}

export async function assistantConversation(
  profile: { id: string; roles: readonly string[] },
  context: AiContext,
): Promise<{ ok: true; data: AssistantConversation } | { ok: false }> {
  const [read, quota] = await Promise.all([
    readConversation(profile, context),
    remainingMessages(profile),
  ]);
  return read.ok ? { ok: true, data: { ...read.data, quota } } : read;
}

async function readConversation(
  profile: { id: string; roles: readonly string[] },
  context: AiContext,
): Promise<{ ok: true; data: AssistantConversation } | { ok: false }> {
  const profileId = profile.id;
  const supabase = await createClient();
  const conversation = await lastConversation(supabase, profileId, context);
  if (!conversation.ok) return { ok: false };
  if (!conversation.data) {
    return { ok: true, data: { conversationId: null, items: [], propertyId: null } };
  }
  const log = await readLog(supabase, conversation.data.id);
  if (!log.ok) return { ok: false };

  const tools = toolsFor(context);
  const confirmable = (name: string) =>
    tools.some((tool) => tool.name === name && tool.requiresConfirmation);
  const shows = (name: string) => tools.some((tool) => tool.name === name && tool.show);
  const read = await Promise.all(
    displayItems(log.data, confirmable, shows).map(
      async (item, index): Promise<ChatItem | null> => {
        const id = `${conversation.data?.id}-${index}`;
        if (item.kind === "result") {
          // Shown as the tool shows it, then checked: the log is the person's to write.
          const tool = tools.find((candidate) => candidate.name === item.name);
          let shown: unknown = null;
          try {
            shown = tool?.show?.(item.result) ?? null;
          } catch {
            shown = null;
          }
          const listings = shownListings.safeParse(shown);
          if (listings.success) return { id, kind: "listings", data: listings.data };
          const documents = shownDocuments.safeParse(shown);
          return documents.success ? { id, kind: "documents", data: documents.data } : null;
        }
        if (item.kind !== "action") return { id, ...item };
        // An action that ran and failed reads as an error, as one refused.
        const state: ActionState =
          item.state === "done"
            ? "confirmed"
            : item.state === "confirmed" && isFailure(item.result)
              ? "error"
              : item.state;
        let preview = null;
        if (state === "pending") {
          const tool = tools.find((candidate) => candidate.name === item.name);
          const input = tool?.input.safeParse(item.input);
          if (tool?.preview && input?.success) {
            // A preview reads what would change, it never calls the model.
            const read = await tool.preview(input.data, {
              profileId,
              roles: profile.roles,
              context,
              stepCode: null,
            });
            const parsed = read.ok ? actionPreview.safeParse(read.data) : null;
            preview = parsed?.success ? parsed.data : null;
          }
        }
        return {
          id,
          kind: "action",
          toolCallId: item.toolCallId,
          name: item.name,
          state,
          preview,
          ...(state === "confirmed" ? { href: actionHref(item.name, item.input) } : {}),
        };
      },
    ),
  );
  // The documents read for an answer show under it, as when it streamed.
  const items = sourcesAfterAnswer(read.filter((item): item is ChatItem => item !== null));
  return {
    ok: true,
    data: { conversationId: conversation.data.id, items, propertyId: conversation.data.entityId },
  };
}

/**
 * The output of a tool that writes, when nothing was written: { updated:
 * false } (the listing), { sent: false } (contact_advisor, create_case),
 * { prefilled: false } (prefill_offer, L2-06), { invited: false }
 * (propose_visit_slot, L3-02), { created: false } (create_alert, L3-06).
 */
export function isFailure(result: unknown): boolean {
  if (typeof result !== "object" || result === null) return false;
  return (
    ("updated" in result && result.updated === false) ||
    ("sent" in result && result.sent === false) ||
    ("prefilled" in result && result.prefilled === false) ||
    ("invited" in result && result.invited === false) ||
    ("created" in result && result.created === false)
  );
}
