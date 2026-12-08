import { stepAction } from "@/core/steps/next-action";
import type { Progress, Step, StepTask } from "@/core/steps/types";
import type { ConversationSummary } from "@/leenkey/messaging/types";
import { inCreation } from "./creation";
import type { SellerProperty } from "./queries";
import { creationHref, editHref, photosEditable, sheetHref, statusActions } from "./sheet";

// The next action of a sale (SPEC-V2 8.7, L1-23), first rule that applies:
// 1) listing refused, to correct; 2) offer received not read (L2);
// 3) message of the advisor not read (L1-34); 4) visit to confirm (L3); 5) a buyer waiting for an answer for more
// than 24 h; 6) the first task not done of the current step that the seller
// can do; 7) documents of the sale file to refresh or to complete
// (DECISIONS.md 2026-12-08), never before a task; 8) points to check in the
// sale file (DECISIONS.md 2026-12-06), last because a difference may stay
// for a good reason (a rent revised): it never hides a task; 9) else the
// advice of that step. The same for the three plans:
// only the tasks change. Nothing once sold: the summary of the sale takes
// its place (SPEC-V2 section 9).

/** A buyer whose last message has had no answer yet. */
export type WaitingBuyer = { conversationId: string; firstName: string | null; since: string };

export type SaleSituation = {
  property: Pick<SellerProperty, "id" | "listingStatus" | "characteristics" | "listing">;
  progress: Progress;
  waitingBuyers: readonly WaitingBuyer[];
  /** The conversation with the adviser when its last message is unread (L1-34). */
  advisorUnread?: { conversationId: string; since: string } | null;
  /** How many points to check its sale file has (« Points à vérifier », DECISIONS.md 2026-12-06). */
  pointsToCheck?: number;
  /**
   * How many documents of its sale file are to refresh or to complete now
   * (« Documents à actualiser ou à compléter », DECISIONS.md 2026-12-08).
   */
  documentsToRefresh?: number;
};

export type NextAction =
  | { rule: "listingRejected"; href: string; reason: string | null }
  | { rule: "advisorUnread"; href: string; since: string }
  | { rule: "buyerWaiting"; href: string; firstName: string | null; since: string }
  /** href null: a task ticked by hand, from the list of the tasks (L1-24). */
  | { rule: "task"; step: Step; task: StepTask; href: string | null }
  | { rule: "documentsToRefresh"; href: string; count: number }
  | { rule: "pointsToCheck"; href: string; count: number }
  | { rule: "advice"; step: Step };

/**
 * The situation of a sale from what was read for it: the conversations of
 * the seller (all their properties: only this one's are kept) and the review
 * of its file (null when unread or sold: a help, never a block).
 */
export function situationOf(
  property: SaleSituation["property"],
  progress: Progress,
  conversations: readonly ConversationSummary[],
  review: { points: number; refresh: number } | null,
): SaleSituation {
  // The conversations about this property where the buyer spoke last.
  const waitingBuyers: WaitingBuyer[] = conversations
    .filter(
      (conversation) =>
        conversation.kind === "listing" &&
        conversation.role === "seller" &&
        conversation.propertyId === property.id &&
        !conversation.closed &&
        !conversation.lastMessageMine,
    )
    .map((conversation) => ({
      conversationId: conversation.id,
      firstName: conversation.counterpartFirstName,
      since: conversation.lastMessageAt,
    }));
  // The adviser wrote and the seller has not read it (L1-34; closed: no more).
  const advisor = conversations.find(
    (conversation) =>
      conversation.kind === "advisor" &&
      conversation.propertyId === property.id &&
      conversation.unread &&
      !conversation.closed,
  );
  return {
    property,
    progress,
    waitingBuyers,
    advisorUnread: advisor ? { conversationId: advisor.id, since: advisor.lastMessageAt } : null,
    pointsToCheck: review?.points ?? 0,
    documentsToRefresh: review?.refresh ?? 0,
  };
}

const ANSWER_WITHIN_MS = 24 * 60 * 60 * 1000;

/**
 * Where the seller does a task ticked by an event; null when nothing they do
 * on a screen ticks it: the analysis of value is made before the property
 * (L1-13b), the offers, the contacts, the first visit and the publication are
 * not their doing. The documents and the slots of visit (L3-07b): their tab.
 */
export function taskHref(code: string, property: SaleSituation["property"]): string | null {
  switch (code) {
    case "property_complete":
      return editHref(property, "characteristics");
    case "photos_min6":
      return photosEditable(property.listingStatus) ? sheetHref(property.id, "photos") : null;
    case "listing_written":
      return editHref(property, "listing");
    case "listing_submitted":
      return inCreation(property.listingStatus) ? creationHref(property) : null;
    case "checklist_viewed":
    case "diagnostics_listed":
    case "notary_file_complete":
      return sheetHref(property.id, "documents");
    case "visit_slots_opened":
      return sheetHref(property.id, "visites");
    case "deed_signed":
      return statusActions(property.listingStatus).includes("sold")
        ? sheetHref(property.id, "annonce")
        : null;
    default:
      return null;
  }
}

/** The seller does the tasks that are theirs (or shared): by hand, or where taskHref leads. */
export function sellerCanDo(task: StepTask, property: SaleSituation["property"]): boolean {
  if (task.owner !== "seller" && task.owner !== "both") return false;
  return task.autoTrigger === null || taskHref(task.code, property) !== null;
}

export function getNextAction(situation: SaleSituation, now = new Date()): NextAction | null {
  const { property, progress } = situation;
  if (property.listingStatus === "sold") return null;

  if (property.listingStatus === "rejected") {
    return {
      rule: "listingRejected",
      href: creationHref(property),
      reason: property.listing?.rejectionReason ?? null,
    };
  }

  if (situation.advisorUnread) {
    return {
      rule: "advisorUnread",
      href: `/messages/${situation.advisorUnread.conversationId}`,
      since: situation.advisorUnread.since,
    };
  }

  // The one waiting the longest first.
  const waiting = situation.waitingBuyers
    .filter((buyer) => now.getTime() - new Date(buyer.since).getTime() > ANSWER_WITHIN_MS)
    .sort((a, b) => a.since.localeCompare(b.since))[0];
  if (waiting) {
    return {
      rule: "buyerWaiting",
      href: `/messages/${waiting.conversationId}`,
      firstName: waiting.firstName,
      since: waiting.since,
    };
  }

  const action = stepAction(progress, (task) => sellerCanDo(task, property));
  if (!action) return null;
  if (action.kind === "advice") {
    const refresh = situation.documentsToRefresh ?? 0;
    if (refresh > 0) {
      return {
        rule: "documentsToRefresh",
        href: sheetHref(property.id, "documents"),
        count: refresh,
      };
    }
    const count = situation.pointsToCheck ?? 0;
    return count > 0
      ? { rule: "pointsToCheck", href: sheetHref(property.id, "documents"), count }
      : { rule: "advice", step: action.step };
  }
  return {
    rule: "task",
    step: action.step,
    task: action.task,
    href: action.task.autoTrigger === null ? null : taskHref(action.task.code, property),
  };
}
