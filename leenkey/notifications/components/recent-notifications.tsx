"use client";

import { NotificationItem } from "@/components/shared/notification-item";
import { useNotifications } from "@/core/notifications/store";
import { internalLink } from "@/core/notifications/types";
import { formatNotificationTime } from "@/lib/format";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";
import { describeNotification } from "../catalog";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { sellerSpace: frSellerSpace } as const;

const t = fr.sellerSpace.notifications;

/**
 * « Mes dernières notifications » of « Mon espace vendeur » (avenant n° 2,
 * docs/maquettes/EspaceVendeur.dc.html): the latest notifications of the
 * account, as the bell lists them (the same store, in real time, the same
 * lines, NotificationItem), the unread ones counted beside the title. One
 * opened is read. Nothing while there is none, nor while they load.
 */
export function RecentNotifications({
  profileId,
  limit = 4,
}: {
  profileId: string;
  limit?: number;
}) {
  const { items, unread, markRead } = useNotifications(profileId);
  if (items.length === 0) return null;
  const now = new Date();
  return (
    <section aria-labelledby="dernieres-notifications" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2
          id="dernieres-notifications"
          className="text-lk-h3 font-bold text-wide text-lk-ink lg:text-lk-h3-lg"
        >
          {t.title}
        </h2>
        {unread > 0 ? (
          <span className="rounded-full bg-lk-blue-tint px-2.5 py-0.5 text-lk-micro font-semibold tabular text-lk-blue-dark">
            {t.fresh(unread)}
          </span>
        ) : null}
      </div>
      <ul className="overflow-hidden rounded-lk-2xl border border-lk-line bg-lk-surface shadow-lk-d-field [&>li:last-child>*]:border-b-0">
        {items.slice(0, limit).map((notification) => {
          const description = describeNotification(notification);
          return (
            <NotificationItem
              key={notification.id}
              icon={description.icon}
              tone={description.tone}
              title={description.title}
              detail={description.detail}
              time={formatNotificationTime(notification.createdAt, now)}
              dateTime={notification.createdAt}
              unread={!notification.readAt}
              href={internalLink(description.link)}
              onSelect={() => {
                if (!notification.readAt) markRead(notification.id);
              }}
            />
          );
        })}
      </ul>
    </section>
  );
}
