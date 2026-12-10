import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { SpaceAccountLink, SpaceNotificationBell } from "@/leenkey/navigation/components/space";
import { cn } from "@/lib/utils";

/**
 * Page of a signed-in area until its screen exists: H1, the bell on its right
 * below 768 px (DECISIONS Q26; in the TopNav from there), « Mon compte »
 * before it when the tabs have no « Compte », then the content.
 * The bell is on every page of the areas: the buyer home is not a tab.
 * `wide`: a page of lists takes the width of the screen (L1-56); the account
 * and its settings keep the width of a form.
 */
export function SpacePage({
  title,
  roles,
  profileId,
  back,
  wide = false,
  children,
}: {
  title: string;
  /** Roles of the account: the bell takes the sentence of the current space. */
  roles: readonly string[];
  /** The account the page is rendered for: its notifications. */
  profileId: string;
  /** A page under another one (« Mon compte »): the way back, above the title. */
  back?: { href: string; label: string };
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "py-8 md:py-10",
        // From 1 024 px, beside the column of the space (SpaceSidebar): against it.
        wide
          ? "lk-frame"
          : // The messaging has its column from 1 280 px only (data-from, SpaceSidebar).
            "mx-auto w-full max-w-lk-settings px-5 md:px-10 lg:group-has-[>aside[data-from=lg]]/space:mx-0 xl:group-has-[>aside]/space:mx-0",
      )}
    >
      {back ? (
        <Link
          href={back.href}
          className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lk-sm pr-2 text-lk-secondary font-medium text-lk-ink-2 hover:text-lk-ink focus-visible:outline-solid focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-lk-h1 font-bold text-wide text-lk-ink lg:text-lk-h1-lg">
          {title}
        </h1>
        {/* « Mon compte » where the tabs have no « Compte » (the buyer's, DECISIONS.md 2026-12-10). */}
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <SpaceAccountLink roles={roles} />
          <SpaceNotificationBell roles={roles} profileId={profileId} />
        </div>
      </div>
      {children}
    </div>
  );
}
