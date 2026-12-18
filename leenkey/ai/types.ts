import type { ActionPreview } from "./previews";
import type { AssistantQuota } from "./quota-counter";
import type { ShownDocuments, ShownListings } from "./shown";

// The conversation with the assistant as the browser shows it (L1-28).

export type ActionState = "pending" | "confirmed" | "declined" | "superseded" | "error";

export type ChatItem =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string }
  | {
      id: string;
      kind: "action";
      toolCallId: string;
      name: string;
      state: ActionState;
      /** Before and after, read when the action waits for the person; null once answered. */
      preview: ActionPreview | null;
      /** Where a confirmed action leads (prefill_offer: the form of the offer; create_alert: the alerts). */
      href?: string;
    }
  /** The listings of a search of the assistant (search_listings), as cards. */
  | { id: string; kind: "listings"; data: ShownListings }
  /** The documents an answer was written from (summarize_shared_documents), under it. */
  | { id: string; kind: "documents"; data: ShownDocuments };

export type AssistantConversation = {
  conversationId: string | null;
  items: ChatItem[];
  /** The property the conversation is about (its count of the day, when it is paid). */
  propertyId?: string | null;
  /**
   * Messages left today (DECISIONS.md 2026-12-13), on the count of the
   * account and of each paid property (2026-12-17); undefined: not read.
   */
  quota?: AssistantQuota;
};

// The suggestions of the assistant (L1-29): a reply in the messaging, a
// description at the price step (leenkey/ai/suggestions.ts).

export type SuggestionError =
  | "auth"
  | "conditions"
  | "invalid"
  | "not_found"
  | "nothing"
  /** The free assistant paused for the month (DECISIONS.md 2026-12-13). */
  | "paused"
  | "quota"
  | "refused"
  | "unavailable";

/**
 * A suggestion: its text; for a reply (DECISIONS.md 2026-11-27), the sources
 * its facts come from, as labels of ours, those of them that are documents
 * not shared with the buyer, the documents not shared whose content the
 * model was given (it may draw on them), and a note for the seller when an information
 * is missing or contradictory (never part of the text to send).
 */
export type SuggestionData = {
  text: string;
  sources?: { labels: string[]; notShared: string[]; givenNotShared: string[] };
  note?: string | null;
};

export type SuggestionResult =
  | { ok: true; data: SuggestionData }
  | { ok: false; error: SuggestionError };
