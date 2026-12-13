import type { Progress, Step, StepTask } from "@/core/steps/types";
import type { ConversationSummary } from "@/leenkey/messaging/types";
import { formatRelative } from "@/lib/format";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import type { NextAction } from "./next-action";
import { sellerCanDo, type SaleSituation } from "./next-action";
import { taskButton } from "./task-buttons";
import type { SellerProperty } from "./queries";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleDashboard: frSaleDashboard } as const;

// What « Ma vente » shows of a sale (L1-24, SPEC-V2 8.7), as plain values
// (unit-tested): the property shown, its step, the next action in words,
// the tasks of the current step, the figures.

const t = fr.saleDashboard;

/** draft: still in creation; sold: the recap of the sale; sale: the dashboard. */
export type DashboardMode = "draft" | "sale" | "sold";

export function dashboardMode(property: Pick<SellerProperty, "listingStatus">): DashboardMode {
  const status = property.listingStatus;
  if (status === null || status === "draft") return "draft";
  return status === "sold" ? "sold" : "sale";
}

/** On sale first, the most recently published; then the drafts, the newest; the sold last. */
const RANK: Record<DashboardMode, number> = { sale: 0, draft: 1, sold: 2 };

/**
 * The property of the dashboard: the one asked (?bien=, the link of the
 * notifications of a step) when it is the seller's, otherwise the one the
 * sale is about.
 */
export function chooseProperty<
  P extends Pick<SellerProperty, "id" | "listingStatus" | "listing" | "createdAt">,
>(properties: readonly P[], requested?: string | null): P | null {
  const asked = properties.find((property) => property.id === requested);
  if (asked) return asked;
  const date = (property: P) => property.listing?.publishedAt ?? property.createdAt;
  return (
    [...properties].sort(
      (a, b) => RANK[dashboardMode(a)] - RANK[dashboardMode(b)] || date(b).localeCompare(date(a)),
    )[0] ?? null
  );
}

/** « Étape 3 sur 6 · Gérer mes contacts et mes visites », with its position. */
export function stepHeading(progress: Progress): { current: number; total: number; label: string } {
  const total = progress.steps.length;
  const index = progress.steps.findIndex((step) => step.code === progress.currentStepCode);
  const current = index === -1 ? 1 : index + 1;
  const title = progress.steps[index]?.title ?? "";
  return { current, total, label: t.step(current, total, title) };
}

export type ActionLink = { label: string; href: string };

/** The next action in words: an icon key, a title, a detail, its actions. */
export type NextActionView = {
  icon: "rejected" | "message" | "task" | "advice";
  title: string;
  detail: string | null;
  /** A link, or the task the seller ticks by hand. */
  primary: ActionLink | { label: string; taskId: string; taskTitle: string } | null;
  secondary: ActionLink | null;
};

export type ActionLinks = {
  sheet: string;
  steps: string;
  messages: string;
  /** Its public page, once published. */
  listing: string | null;
};

export function nextActionView(
  action: NextAction,
  links: ActionLinks,
  now = new Date(),
  listingStatus: SellerProperty["listingStatus"] = null,
): NextActionView {
  const n = t.next;
  switch (action.rule) {
    case "listingRejected":
      return {
        icon: "rejected",
        title: n.rejected.title,
        detail: action.reason ?? n.rejected.text,
        primary: { label: n.rejected.action, href: action.href },
        secondary: { label: n.rejected.secondary, href: links.sheet },
      };
    case "advisorUnread":
      return {
        icon: "message",
        title: n.advisor.title,
        detail: n.advisor.text(formatRelative(action.since, now).toLocaleLowerCase("fr-FR")),
        primary: { label: n.advisor.action, href: action.href },
        secondary: null,
      };
    case "buyerWaiting":
      return {
        icon: "message",
        title: n.waiting.title(action.firstName),
        detail: n.waiting.text(formatRelative(action.since, now).toLocaleLowerCase("fr-FR")),
        primary: { label: n.waiting.action, href: action.href },
        secondary: { label: n.waiting.secondary, href: links.messages },
      };
    case "task":
      return {
        icon: "task",
        title: n.task.titles[action.task.code] ?? action.task.title,
        detail: n.task.text(action.step.title),
        // The button of the task (DECISIONS.md 2026-12-13); « C'est fait » for a task by hand.
        primary: action.href
          ? { label: action.label ?? n.task.action, href: action.href }
          : { label: n.task.done, taskId: action.task.id, taskTitle: action.task.title },
        secondary: { label: n.task.secondary, href: links.steps },
      };
    case "documentsToRefresh":
      return {
        icon: "task",
        title: n.refresh.title(action.count),
        detail: n.refresh.text,
        primary: { label: n.refresh.action, href: action.href },
        secondary: { label: n.task.secondary, href: links.steps },
      };
    case "pointsToCheck":
      return {
        icon: "task",
        title: n.points.title(action.count),
        detail: n.points.text,
        primary: { label: n.points.action, href: action.href },
        secondary: { label: n.task.secondary, href: links.steps },
      };
    case "advice":
      // Nothing for the seller to do: while Leenkey reviews the listing, when
      // it comes back; online, the listing as buyers see it.
      if (listingStatus === "pending") {
        return {
          icon: "advice",
          title: n.review.title,
          detail: n.review.text,
          primary: { label: n.advice.sheet, href: links.sheet },
          secondary: null,
        };
      }
      return {
        icon: "advice",
        title: action.step.title,
        detail: action.step.description || null,
        primary:
          listingStatus === "published" && links.listing
            ? { label: n.advice.listing, href: links.listing }
            : { label: n.advice.sheet, href: links.sheet },
        secondary: null,
      };
  }
}

export type TaskLine = {
  id: string;
  title: string;
  detail: string | null;
  state: "done" | "current" | "todo";
  /** Its button: where the seller does it (leenkey/properties/task-buttons.ts). */
  action: ActionLink | null;
  /** The seller ticks it by hand (or unticks it). */
  manual: boolean;
};

/** Ticked by hand by the seller: no event, and theirs (RLS: sale_task_is_seller_manual). */
function byHand(task: StepTask): boolean {
  return task.autoTrigger === null && (task.owner === "seller" || task.owner === "both");
}

/**
 * The tasks of a step, as « À faire » lists them: the next one the seller can
 * do is current; a button where it is done (« Choisir », « Transmettre »…,
 * DECISIONS.md 2026-12-13), ticked from what Leenkey then holds; « Fait » for
 * the tasks by hand; who does the others.
 */
export function taskLines(
  step: Step,
  property: SaleSituation["property"],
  editable: boolean,
): TaskLine[] {
  const next = step.tasks.find((task) => task.doneAt === null && sellerCanDo(task, property));
  return step.tasks.map((task) => {
    const done = task.doneAt !== null;
    const manual = editable && byHand(task);
    // Theirs only: a task of Leenkey says who does it.
    const action =
      done || task.autoTrigger === null || (task.owner !== "seller" && task.owner !== "both")
        ? null
        : taskButton(task.code, property);
    // Who does it: said of the tasks by hand even when they cannot be ticked
    // yet (a later step), never « automatically ».
    const detail =
      task.owner === "leenkey"
        ? t.todo.leenkey
        : byHand(task)
          ? done
            ? null
            : t.todo.manual
          : done || action
            ? null
            : t.todo.automatic;
    return {
      id: task.id,
      title: task.title,
      detail,
      state: done ? "done" : task.id === next?.id ? "current" : "todo",
      action,
      manual,
    };
  });
}

/** Its tasks can still be ticked by hand: neither suspended by Leenkey nor sold. */
export function saleEditable(listingStatus: SellerProperty["listingStatus"]): boolean {
  return listingStatus !== "suspended" && listingStatus !== "sold";
}

/** The steps whose tasks are ticked by hand: up to the current one, the later ones wait for it. */
export function stepTickable(progress: Progress, step: Step): boolean {
  const current = progress.steps.findIndex((item) => item.code === progress.currentStepCode);
  return progress.steps.indexOf(step) <= current;
}

/**
 * A task the seller may tick (or untick) by hand now (setSaleTaskDone): theirs
 * and without event, in a step up to the current one, on a sale they may
 * still change (DECISIONS L1-24). The RLS checks the property and the task.
 */
export function taskTickable(
  progress: Progress,
  taskId: string,
  listingStatus: SellerProperty["listingStatus"],
): boolean {
  if (!saleEditable(listingStatus)) return false;
  return progress.steps.some(
    (step) =>
      stepTickable(progress, step) && step.tasks.some((task) => task.id === taskId && byHand(task)),
  );
}

/** Financing at least declared (SPEC-V2 8.7): never the amounts, only the status. */
const QUALIFIED = new Set(["declared", "document_provided", "document_checked"]);

/**
 * The conversations of the buyers about a property, the most recent first
 * (never the one with the adviser, L1-34).
 */
export function propertyConversations(
  conversations: readonly ConversationSummary[],
  propertyId: string,
): ConversationSummary[] {
  return conversations
    .filter(
      (conversation) =>
        conversation.kind === "listing" &&
        conversation.role === "seller" &&
        conversation.propertyId === propertyId,
    )
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export type SaleFigures = { views: number; contacts: number; qualified: number };

export function saleFigures(
  conversations: readonly ConversationSummary[],
  views: readonly { count: number }[],
): SaleFigures {
  return {
    views: views.reduce((sum, row) => sum + row.count, 0),
    contacts: conversations.length,
    qualified: conversations.filter(
      (conversation) =>
        conversation.buyerFinancingStatus !== null &&
        QUALIFIED.has(conversation.buyerFinancingStatus),
    ).length,
  };
}

/** The first day of the last seven, in Paris (« 2026-10-22 » on the 28th). */
export function weekStart(now = new Date()): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 6)).toISOString().slice(0, 10);
}

/** Days on sale, from its publication to its sale (at least one). */
export function daysOnSale(publishedAt: string | null, soldAt: string | null): number | null {
  if (!publishedAt || !soldAt) return null;
  const days = Math.round((Date.parse(soldAt) - Date.parse(publishedAt)) / 86_400_000);
  return Math.max(1, days);
}

/** The conversation with the adviser of a property (L1-34), or null. */
export function advisorConversation(
  conversations: readonly ConversationSummary[],
  propertyId: string,
): ConversationSummary | null {
  return (
    conversations.find(
      (conversation) => conversation.kind === "advisor" && conversation.propertyId === propertyId,
    ) ?? null
  );
}
