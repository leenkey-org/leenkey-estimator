"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";
import { BottomNav } from "@/components/shared/bottom-nav";
import { iconButtonVariants } from "@/components/shared/icon-button";
import { matchesPath } from "@/components/shared/nav-items";
import {
  NotificationBell,
  type NotificationBellProps,
} from "@/components/shared/notification-bell";
import { useNotifications } from "@/core/notifications/store";
import { NotificationPanel } from "@/leenkey/notifications/components/notification-panel";
import { frNav } from "@/lib/i18n/sections/nav";
import { cn } from "@/lib/utils";
import { barHasAccount, bottomTabs, notificationBell, ROUTES } from "../config";
import { useSpace } from "./space-context";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { nav: frNav } as const;

/**
 * The tabs of the current space (DESIGN.md 10.6), « Mon espace » to a space
 * the account holds, « Assistant » about the property of « Ma vente » shown.
 */
export function SpaceBottomNav({ roles, label }: { roles: readonly string[]; label: string }) {
  const pathname = usePathname();
  return <BottomNav label={label} items={bottomTabs(useSpace(roles), true, roles, pathname)} />;
}

/**
 * « Mon compte » in the header of a page on a phone, beside the bell, where
 * the tabs of the space have no « Compte » (the buyer's since the assistant
 * took its place, Younes, DECISIONS.md 2026-12-10): the account stays one tap
 * away on every page of the space. Not on « Mon compte » nor its pages (their
 * way back to it); nothing from 768 px, where the TopNav has the account menu.
 */
export function SpaceAccountLink({
  roles,
  className,
}: {
  roles: readonly string[];
  className?: string;
}) {
  const pathname = usePathname();
  const space = useSpace(roles);
  if (space === "admin" || barHasAccount(bottomTabs(space, true, roles, pathname))) return null;
  // « Mon compte » and its pages, which lead back to it above their title.
  if (matchesPath(pathname, ROUTES.account)) return null;
  return (
    <Link
      href={ROUTES.account}
      aria-label={fr.nav.menu.account}
      className={cn(
        iconButtonVariants({ variant: "tint" }),
        "inline-flex items-center justify-center md:hidden",
        className,
      )}
    >
      <User aria-hidden="true" />
    </Link>
  );
}

/**
 * Bell of the account (DESIGN.md 10.7, L1-22): its unread count in real time,
 * the panel of its notifications with the filters and the empty state of the
 * current space, the back office included.
 */
export function SpaceNotificationBell({
  roles,
  profileId,
  ...props
}: {
  roles: readonly string[];
  /** The account the page is rendered for. */
  profileId: string;
} & Pick<NotificationBellProps, "size" | "tone" | "className">) {
  const space = useSpace(roles);
  const notifications = useNotifications(profileId);
  return (
    <NotificationBell
      {...notificationBell(space)}
      {...props}
      count={notifications.unread}
      panel={({ close, empty }) => (
        <NotificationPanel
          notifications={notifications}
          space={space}
          close={close}
          empty={empty}
        />
      )}
    />
  );
}
