import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Clock,
  Eye,
  FileSignature,
  FileText,
  FileWarning,
  Flag,
  Folder,
  FolderOpen,
  type LucideIcon,
  MessageCircle,
  PencilLine,
  Undo2,
  UserPlus,
} from "lucide-react";
import type { NotificationTone } from "@/components/shared/notification-item";
import type { NotificationView } from "@/core/notifications/types";
import type { Space } from "@/leenkey/navigation/spaces";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { visitDateTime } from "@/leenkey/visits/dates";
import { formatAmount, formatDateTime, formatDay, formatPrice } from "@/lib/format";
import { frAdminUsers } from "@/lib/i18n/sections/adminUsers";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frNotifications } from "@/lib/i18n/sections/notifications";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { adminUsers: frAdminUsers, notifications: frNotifications } as const;

// The types of notifications of Leenkey (SPEC-V2 section 10) and their
// wording, from the facts written by the database (supabase/migrations,
// L1-22): the title and the detail of the panel, the visual, the filters it
// falls under. The other types of SPEC 10 come with their events (offers L2,
// visits and alerts L3).

const t = fr.notifications.types;

/** The filters of the panel (docs/DESIGN.md 10.7), per space. */
export type NotificationFilter = "all" | "searches" | "visitsOffers" | "messages" | "offersVisits";

export const FILTERS: Record<Space, readonly NotificationFilter[]> = {
  buyer: ["all", "searches", "visitsOffers"],
  seller: ["all", "messages", "offersVisits"],
  admin: ["all"],
};

type Entry = {
  icon: LucideIcon;
  tone: NotificationTone;
  /** The filters besides « Toutes » that show it. */
  filters: readonly NotificationFilter[];
  title: (data: Record<string, unknown>) => string;
  detail: (data: Record<string, unknown>) => string | null;
  /** A link from its facts, more precise than the one written with it (L1-30c). */
  link?: (data: Record<string, unknown>) => string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The sheet of a case of the back office, from its id. */
function caseLink(data: Record<string, unknown>): string | null {
  return typeof data.case_id === "string" && UUID.test(data.case_id)
    ? `/admin/dossiers/${data.case_id}`
    : null;
}

/** A case asked by a user (create_case), not the case of a plan paid. */
function isRequest(data: Record<string, unknown>): boolean {
  return data.source === "assistant_handoff" || data.source === "manual";
}

/** « Alice D. »: who asks, « Sans nom » without a first name. */
function accountLabel(data: Record<string, unknown>): string {
  const first = text(data.first_name);
  if (!first) return fr.adminUsers.noName;
  const initial = text(data.last_initial);
  return initial ? `${first} ${initial}.` : first;
}

/** « Vendeur, Acquéreur »: the roles of an account, as the back office names them. */
export function roleLabels(roles: unknown): string {
  const labels = fr.adminUsers.roles;
  return (Array.isArray(roles) ? (roles as unknown[]) : [])
    .map((role) =>
      role === "seller" || role === "buyer" || role === "admin" ? labels[role] : null,
    )
    .filter((label): label is (typeof labels)[keyof typeof labels] => label !== null)
    .join(", ");
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function position(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

function amount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** How many documents a statement shared; null when the facts do not say. */
function documentCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

/** « 2026-11-20 » as « 20 novembre 2026 »; null when the facts hold no day. */
function day(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDay(value) : null;
}

/** The event of a document to refresh: soon, now, or a file to complete. */
function refreshEvent(value: unknown): "expired" | "expiring" | "incomplete" {
  return value === "expiring" || value === "incomplete" ? value : "expired";
}

/** What is wrong with a document, in a few words; null when the facts do not say. */
function documentProblem(value: unknown): string | null {
  const problems: Record<string, string> = t.documentNeedsAttention.problems;
  return typeof value === "string" ? (problems[value] ?? null) : null;
}

/** The town, unless the title of the listing carries it already. */
function cityBesides(title: string | null, city: string | null): string | null {
  if (!title || !city) return city;
  return title.toLocaleLowerCase("fr-FR").includes(city.toLocaleLowerCase("fr-FR")) ? null : city;
}

/** « samedi 21 novembre à 10 h 30 », from a date of the facts; null when it is none. */
function dateTime(value: unknown): string | null {
  const iso = text(value);
  return iso && !Number.isNaN(Date.parse(iso)) ? visitDateTime(iso) : null;
}

/** « 29 nov. à 14 h 05 », the deadline of a request; null when it is none. */
function dueDate(value: unknown): string | null {
  const iso = text(value);
  return iso && !Number.isNaN(Date.parse(iso)) ? formatDateTime(iso) : null;
}

/** How many pieces a notification of the notary file speaks of. */
function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

const notary = frNotaryTransmission.notifications;

const CATALOG: Record<string, Entry> = {
  // DECISIONS.md 2026-12-10: the sale file sent to the notary. To the team: a
  // check asked (the plan with the check), a file sent (never a copy of the
  // email). To the seller: the decision of the team, with its note.
  "notary.review_requested": {
    icon: FileSignature,
    tone: "blue",
    filters: [],
    title: () => notary.reviewRequested.title,
    detail: (data) =>
      notary.reviewRequested.detail(accountLabel(data), text(data.reference), count(data.count)),
  },
  "notary.sent": {
    icon: FileSignature,
    tone: "stone",
    filters: [],
    title: () => notary.sent.title,
    detail: (data) =>
      notary.sent.detail(accountLabel(data), text(data.reference), count(data.count)),
  },
  // DECISIONS.md 2026-12-13: pieces added to a file sent (no new check).
  "notary.completed": {
    icon: FileSignature,
    tone: "stone",
    filters: [],
    title: () => notary.completed.title,
    detail: (data) =>
      notary.completed.detail(accountLabel(data), text(data.reference), count(data.count)),
  },
  "notary.checked": {
    icon: CircleCheck,
    tone: "success",
    filters: [],
    title: () => notary.checked.title,
    detail: (data) => notary.checked.detail(text(data.note)),
  },
  "notary.missing_piece": {
    icon: FileWarning,
    tone: "warning",
    filters: [],
    title: () => notary.missingPiece.title,
    detail: (data) => notary.missingPiece.detail(text(data.note)),
  },
  "message.new": {
    icon: MessageCircle,
    tone: "blue",
    filters: ["messages"],
    title: (data) => t.messageNew.title(text(data.sender_first_name)),
    detail: (data) => {
      const excerpt = text(data.excerpt);
      return excerpt ? t.messageNew.detail(excerpt, data.truncated === true) : null;
    },
  },
  // L1-34: the conversation with the adviser.
  "advisor.message": {
    icon: MessageCircle,
    tone: "blue",
    filters: ["messages"],
    title: () => t.advisorMessage.title,
    detail: (data) => {
      const excerpt = text(data.excerpt);
      return excerpt ? t.messageNew.detail(excerpt, data.truncated === true) : null;
    },
  },
  "advisor.message_from_client": {
    icon: MessageCircle,
    tone: "blue",
    filters: [],
    // A request for an intervention (advisor_intervention_request) is a message of
    // the seller too: it says so, and leads to the list of the back office.
    title: (data) =>
      data.intervention === true
        ? t.advisorFromClient.intervention(text(data.sender_first_name))
        : data.handoff === true
          ? t.advisorFromClient.handoff(text(data.sender_first_name))
          : t.advisorFromClient.title(text(data.sender_first_name)),
    detail: (data) =>
      t.advisorFromClient.detail(
        text(data.reference),
        text(data.excerpt),
        data.truncated === true,
      ) || null,
  },
  "listing.pending": {
    icon: ClipboardList,
    tone: "stone",
    filters: [],
    title: () => t.listingPending.title,
    detail: (data) => {
      const title = text(data.title);
      const city = text(data.city);
      // The town once: the titles often carry it already (« … · Épinay-sur-Orge »).
      const place =
        city && !title?.toLocaleLowerCase("fr-FR").includes(city.toLocaleLowerCase("fr-FR"));
      return t.listingPending.detail([title, text(data.reference), place ? city : null]);
    },
  },
  // L1-35: a listing online changed by its seller (in the app only, SPEC 10).
  "listing.revised": {
    icon: PencilLine,
    tone: "stone",
    filters: [],
    title: () => t.listingRevised.title,
    detail: (data) => {
      const fields = (Array.isArray(data.fields) ? (data.fields as unknown[]) : []).flatMap(
        (field) =>
          typeof field === "string" && t.listingRevised.fields[field]
            ? [t.listingRevised.fields[field]]
            : [],
      );
      const before = typeof data.old_price_cents === "number" ? data.old_price_cents : null;
      const after = typeof data.price_cents === "number" ? data.price_cents : null;
      return (
        t.listingRevised.detail([
          text(data.title),
          text(data.reference),
          t.listingRevised.changed(fields),
          before !== null && after !== null && before !== after
            ? t.listingRevised.price(formatPrice(before), formatPrice(after))
            : null,
        ]) || null
      );
    },
  },
  "listing.published": {
    icon: CircleCheck,
    tone: "success",
    filters: [],
    title: () => t.listingPublished.title,
    detail: (data) => {
      const title = text(data.title);
      return title ? t.listingPublished.detail(title) : null;
    },
  },
  "listing.rejected": {
    icon: CircleAlert,
    tone: "warning",
    filters: [],
    title: () => t.listingRejected.title,
    detail: (data) => {
      const title = text(data.title);
      return title ? t.listingRejected.detail(title) : null;
    },
  },
  // DECISIONS.md 2026-11-22: the request of the team to bring a listing into
  // line, its reminder, the deletion once the deadline passed (the seller).
  "listing.compliance_requested": {
    icon: FileWarning,
    tone: "warning",
    filters: [],
    title: () => t.listingComplianceRequested.title,
    detail: (data) => t.listingComplianceRequested.detail(text(data.title), dueDate(data.due_at)),
  },
  "listing.compliance_reminder": {
    icon: FileWarning,
    tone: "warning",
    filters: [],
    title: () => t.listingComplianceReminder.title,
    detail: (data) => t.listingComplianceReminder.detail(text(data.title), dueDate(data.due_at)),
  },
  "listing.deleted": {
    icon: CircleAlert,
    tone: "warning",
    filters: [],
    title: () => t.listingDeleted.title,
    detail: (data) => t.listingDeleted.detail(text(data.title)),
  },
  // L1-30e (DECISIONS.md 2026-11-24): a listing changed by the team from the
  // back office, to its seller, with the reason.
  "listing.team_edited": {
    icon: PencilLine,
    tone: "blue",
    filters: [],
    title: () => t.listingTeamEdited.title,
    detail: (data) => {
      const fields = (Array.isArray(data.fields) ? (data.fields as unknown[]) : []).flatMap(
        (field) =>
          typeof field === "string" && t.listingRevised.fields[field]
            ? [t.listingRevised.fields[field]]
            : [],
      );
      return (
        t.listingRevised.detail([
          text(data.title),
          t.listingRevised.changed(fields),
          text(data.reason) ? t.listingTeamEdited.reason(text(data.reason) ?? "") : null,
        ]) || null
      );
    },
  },
  // L1-40: a plan ending within 30 days (the seller), a withdrawal to refund (the team).
  "plan.ending": {
    icon: CalendarClock,
    tone: "warning",
    filters: [],
    title: (data) => t.planEnding.title(text(data.plan_name)),
    detail: (data) => {
      const endsAt = text(data.ends_at);
      return t.planEnding.detail(endsAt ? legalDate(endsAt) : null);
    },
  },
  "plan.withdrawn": {
    icon: CircleAlert,
    tone: "warning",
    filters: [],
    title: () => t.planWithdrawn.title,
    // The refunds of the back office (DECISIONS.md 2026-11-25), not the case.
    link: () => "/admin/remboursements",
    detail: (data) => t.planWithdrawn.detail(text(data.plan_name), text(data.reference)),
  },
  // L1-26: a plan paid (the seller), its case and its refunds (the team).
  "plan.activated": {
    icon: CircleCheck,
    tone: "success",
    filters: [],
    title: (data) => t.planActivated.title(text(data.plan_name)),
    detail: (data) => t.planActivated.detail(text(data.reference)),
  },
  "case.created": {
    icon: Folder,
    tone: "blue",
    filters: [],
    // A plan paid (L1-26), or a request of a user to the team (create_case, L1-31).
    title: (data) =>
      isRequest(data)
        ? t.caseCreated.requestTitle
        : data.check === true
          ? t.caseCreated.checkTitle(data.held === true)
          : t.caseCreated.title(text(data.plan_name), data.upgrade === true),
    // Written with the list (L1-26): the sheet of the case since L1-30c.
    link: caseLink,
    detail: (data) =>
      isRequest(data)
        ? t.caseCreated.requestDetail(text(data.subject), accountLabel(data), text(data.reference))
        : t.caseCreated.detail(text(data.reference)),
  },
  "plan.refunded": {
    icon: CircleAlert,
    tone: "warning",
    filters: [],
    title: (data) =>
      data.check === true ? t.planRefunded.checkTitle : t.planRefunded.title(data.full === true),
    // Its status and its credit note (DECISIONS.md 2026-11-25); a check stays in the cases.
    link: (data) => (data.check === true ? null : "/admin/remboursements"),
    detail: (data) =>
      t.planRefunded.detail(
        typeof data.amount_cents === "number" ? formatAmount(data.amount_cents) : null,
        text(data.reference),
      ),
  },
  // L2-10: a closed account the scheduled task could not anonymise, to each
  // admin, in the bell only (account_anonymize_failed, once a day at most).
  "account.anonymize_failed": {
    icon: CircleAlert,
    tone: "warning",
    filters: [],
    title: () => t.accountAnonymizeFailed.title,
    detail: () => t.accountAnonymizeFailed.detail,
  },
  // 2026-11-08: an account confirmed, to each admin (and by email, grouped).
  "account.created": {
    icon: UserPlus,
    tone: "stone",
    filters: [],
    title: () => t.accountCreated.title,
    detail: (data) => {
      const initial = text(data.last_initial);
      const name = [text(data.first_name), initial ? `${initial}.` : null]
        .filter(Boolean)
        .join(" ");
      return t.accountCreated.detail(name || null, roleLabels(data.roles) || null);
    },
  },
  // L1-30c: a conversation reported, to each admin (and by email, grouped).
  "report.created": {
    icon: Flag,
    tone: "warning",
    filters: [],
    title: () => t.reportCreated.title,
    detail: (data) => {
      const excerpt = text(data.excerpt);
      return t.reportCreated.detail(
        excerpt ? `${excerpt}${data.truncated === true ? "…" : ""}` : null,
        text(data.reference),
      );
    },
  },
  // In the app only (SPEC-V2 section 10): « Étape 3 sur 6 · Maison 5 pièces ».
  // L2-04a: an offer received by its seller; read, then answered, for its buyer.
  "offer.received": {
    icon: FileSignature,
    tone: "blue",
    filters: ["offersVisits"],
    title: (data) => t.offerReceived.title(text(data.buyer_first_name)),
    detail: (data) => {
      const price = amount(data.price_cents);
      return t.offerReceived.detail(price ? formatPrice(price) : null, text(data.title));
    },
  },
  // L2-07: an offer accepted on a property whose plan has an adviser, for the team.
  "offer.accepted_team": {
    icon: FileSignature,
    tone: "blue",
    filters: [],
    title: () => t.offerAcceptedTeam.title,
    detail: (data) => {
      const price = amount(data.price_cents);
      return t.offerAcceptedTeam.detail(
        price ? formatPrice(price) : null,
        text(data.listing_reference),
        text(data.city),
      );
    },
  },
  // 2026-11-21: an offer received on a property whose plan has an adviser, for
  // the team: the listing and the price, never who the buyer is.
  "offer.received_team": {
    icon: FileSignature,
    tone: "blue",
    filters: [],
    title: () => t.offerReceivedTeam.title,
    detail: (data) => {
      const price = amount(data.price_cents);
      return t.offerReceivedTeam.detail(
        price ? formatPrice(price) : null,
        text(data.listing_reference),
        text(data.city),
      );
    },
  },
  // 2026-11-21: a proof of financing checked, for its buyer; a report handled,
  // for its author.
  "financing.checked": {
    icon: CircleCheck,
    tone: "success",
    filters: [],
    title: () => t.financingChecked.title,
    detail: () => t.financingChecked.detail,
  },
  // 2026-11-23: the identity document of a buyer checked or refused by the
  // team, for its buyer (the reason of a refusal is written for them).
  "identity.checked": {
    icon: CircleCheck,
    tone: "success",
    filters: [],
    title: () => t.identityChecked.title,
    detail: () => t.identityChecked.detail,
  },
  "identity.refused": {
    icon: CircleAlert,
    tone: "warning",
    filters: [],
    title: () => t.identityRefused.title,
    detail: (data) => t.identityRefused.detail(text(data.reason)),
  },
  "report.handled": {
    icon: Flag,
    tone: "stone",
    filters: [],
    title: () => t.reportHandled.title,
    detail: (data) => t.reportHandled.detail(text(data.listing_title)),
  },
  "offer.viewed": {
    icon: Eye,
    tone: "stone",
    filters: ["visitsOffers"],
    title: () => t.offerViewed.title,
    detail: (data) => {
      const title = text(data.title);
      return title ? t.offerViewed.detail(title) : null;
    },
  },
  "offer.answered": {
    icon: FileSignature,
    tone: "blue",
    filters: ["visitsOffers"],
    title: (data) => (data.accepted === true ? t.offerAnswered.accepted : t.offerAnswered.declined),
    detail: (data) => {
      const title = text(data.title);
      return title ? t.offerAnswered.detail(title) : null;
    },
  },
  // L2-04b: an offer withdrawn by its buyer, for its seller; an offer past its
  // validity, for its buyer and its seller (`role` says which one reads it).
  "offer.withdrawn": {
    icon: Undo2,
    tone: "stone",
    filters: ["offersVisits"],
    title: (data) => t.offerWithdrawn.title(text(data.buyer_first_name)),
    detail: (data) => {
      const price = amount(data.price_cents);
      return t.offerWithdrawn.detail(price ? formatPrice(price) : null, text(data.title));
    },
  },
  "offer.expired": {
    icon: Clock,
    tone: "stone",
    filters: ["visitsOffers", "offersVisits"],
    title: (data) => (data.role === "seller" ? t.offerExpired.seller : t.offerExpired.buyer),
    detail: (data) => {
      const price = amount(data.price_cents);
      return t.offerExpired.detail(price ? formatPrice(price) : null, text(data.title));
    },
  },
  // L3-02: a visit on invitation. The invitation, for the buyer; a booking and
  // a reminder, for both parties; a cancelling, for the party who did not
  // cancel (`role` says who reads it). The address is in none of them.
  "visit.invited": {
    icon: CalendarPlus,
    tone: "blue",
    filters: ["visitsOffers"],
    title: (data) => t.visitInvited.title(text(data.seller_first_name)),
    detail: (data) => {
      const title = text(data.title);
      const until = dateTime(data.expires_at);
      return t.visitInvited.detail([
        title ? `«\u00A0${title}\u00A0»` : null,
        until ? t.visitInvited.until(until) : null,
      ]);
    },
  },
  "visit.booked": {
    icon: CalendarCheck,
    tone: "success",
    filters: ["visitsOffers", "offersVisits"],
    title: (data) =>
      data.role === "seller"
        ? t.visitBooked.seller(text(data.buyer_first_name))
        : t.visitBooked.buyer,
    detail: (data) => t.visitBooked.detail(dateTime(data.starts_at), text(data.title)),
  },
  "visit.cancelled": {
    icon: CalendarX,
    tone: "warning",
    filters: ["visitsOffers", "offersVisits"],
    title: (data) =>
      data.role === "seller"
        ? t.visitCancelled.seller(text(data.buyer_first_name))
        : t.visitCancelled.buyer,
    detail: (data) => t.visitCancelled.detail(dateTime(data.starts_at), text(data.title)),
  },
  "visit.reminder": {
    icon: CalendarClock,
    tone: "stone",
    filters: ["visitsOffers", "offersVisits"],
    title: () => t.visitReminder.title,
    detail: (data) => t.visitReminder.detail(dateTime(data.starts_at), text(data.title)),
  },
  // L3-03: the day after a visit that took place, both parties are asked once.
  "visit.feedback_requested": {
    icon: PencilLine,
    tone: "blue",
    filters: ["visitsOffers", "offersVisits"],
    title: (data) =>
      data.role === "seller"
        ? t.visitFeedbackRequested.seller(text(data.buyer_first_name))
        : t.visitFeedbackRequested.buyer,
    detail: (data) => t.visitFeedbackRequested.detail(dateTime(data.starts_at), text(data.title)),
  },
  // L3-04: the sale file. Documents shared, for the buyer; a request to read
  // the documents, for the seller of the property. No name of a document, no
  // amount: the financing status of the request is read on its page.
  "document.shared": {
    icon: FileText,
    tone: "blue",
    filters: ["visitsOffers"],
    title: (data) => t.documentShared.title(documentCount(data.count)),
    detail: (data) => {
      const title = text(data.title);
      return t.documentShared.detail(title, cityBesides(title, text(data.city)));
    },
  },
  "document.access_requested": {
    icon: FolderOpen,
    tone: "blue",
    filters: ["offersVisits"],
    title: (data) => t.documentAccessRequested.title(text(data.buyer_first_name)),
    detail: (data) => t.documentAccessRequested.detail(text(data.title)),
  },
  // L3-05: a document the assistant read as illegible, incomplete or not what
  // its type says, for its seller. What the assistant wrote about it is read
  // on the tab, never here.
  "document.needs_attention": {
    icon: FileWarning,
    tone: "warning",
    filters: [],
    title: () => t.documentNeedsAttention.title,
    detail: (data) =>
      t.documentNeedsAttention.detail(text(data.document_title), documentProblem(data.quality)),
  },
  // DECISIONS.md 2026-12-08: a document of the sale file to bring up to date,
  // 30 days before its end or once it passed, or the file to complete, for
  // its seller (the daily task document-freshness).
  "document.to_refresh": {
    icon: CalendarClock,
    tone: "warning",
    filters: [],
    title: (data) => t.documentToRefresh.titles[refreshEvent(data.event)],
    detail: (data) => {
      if (refreshEvent(data.event) === "incomplete") return t.documentToRefresh.minutes;
      const until = day(data.valid_until);
      return until ? t.documentToRefresh.until(text(data.document_title), until) : null;
    },
  },
  "step.advanced": {
    icon: Flag,
    tone: "stone",
    filters: [],
    title: (data) => t.stepAdvanced.title(text(data.step_title)),
    detail: (data) => {
      const step = position(data.step_position);
      const total = position(data.steps_total);
      return (
        t.stepAdvanced.detail([
          step && total ? t.stepAdvanced.position(step, total) : null,
          text(data.title) ?? text(data.city),
        ]) || null
      );
    },
  },
};

export type NotificationDescription = {
  title: string;
  detail: string | null;
  icon: LucideIcon;
  tone: NotificationTone;
  /** Where it leads: from its facts when its type says so, else the link written with it. */
  link: string | null;
};

/** Title, detail and visual of a notification: written at its creation, or from its type. */
export function describeNotification(notification: NotificationView): NotificationDescription {
  const entry = CATALOG[notification.type];
  if (!entry) {
    return {
      title: notification.title ?? t.fallback,
      detail: notification.body,
      icon: Bell,
      tone: "stone",
      link: notification.link,
    };
  }
  return {
    title: notification.title ?? entry.title(notification.data),
    detail: notification.body ?? entry.detail(notification.data),
    icon: entry.icon,
    tone: entry.tone,
    link: entry.link?.(notification.data) ?? notification.link,
  };
}

/** Whether a notification is shown under a filter of the panel. */
export function inFilter(notification: NotificationView, filter: NotificationFilter): boolean {
  if (filter === "all") return true;
  return CATALOG[notification.type]?.filters.includes(filter) ?? false;
}

/** Types written by the database today: for the tests. */
export const NOTIFICATION_TYPES = Object.keys(CATALOG);
