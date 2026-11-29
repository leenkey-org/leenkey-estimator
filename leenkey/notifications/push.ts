import { internalLink, type NotificationView } from "@/core/notifications/types";
import { frNotifications } from "@/lib/i18n/sections/notifications";
import { describeNotification } from "./catalog";
import { emailPolicy } from "./email-catalog";

// What the lock screen of a phone shows of a notification of Leenkey
// (APP-01, DECISIONS.md 2026-11-29): its title in the bell, written from its
// type (« Nouveau message de Chloé », « Chloé vous a fait une offre
// d'achat »), never its detail: neither the content of a message, nor an
// amount, nor an address, nor the title of a listing. No body. Its data: the
// link inside the site it leads to, opened by the application on a tap.

/** The notifications of the team (back office): in the bell and by email only. */
const TEAM_TYPES = new Set(["listing.revised", "plan.refunded", "account.anonymize_failed"]);

export function isTeamNotification(type: string, link: string | null): boolean {
  return (
    emailPolicy(type)?.audience === "team" ||
    TEAM_TYPES.has(type) ||
    (link !== null && (link === "/admin" || link.startsWith("/admin/")))
  );
}

export type PushPayload = { title: string; data: Record<string, string> };

/** Null when this notification is not pushed (the team's). */
export function pushPayload(notification: NotificationView): PushPayload | null {
  // The wording of the type only: a title written with the row could say more.
  const description = describeNotification({ ...notification, title: null, body: null });
  if (isTeamNotification(notification.type, description.link)) return null;
  const title = description.title.trim() || frNotifications.types.fallback;
  const link = internalLink(description.link);
  return { title, data: link ? { link } : {} };
}
