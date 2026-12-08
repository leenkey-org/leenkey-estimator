"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "@/components/shared/nav-icon";
import { currentHref, type NavIconName } from "@/components/shared/nav-items";
import { cn } from "@/lib/utils";

export type SaleNavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
  match?: readonly string[];
  /** A number beside the label (unread, to come, to answer); none at 0. */
  count?: number;
  /** What the number means, read after it (« 2 non lues »). */
  countLabel?: string;
};

function Count({ item, active }: { item: SaleNavItem; active: boolean }) {
  if (!item.count) return null;
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-lk-micro font-semibold tabular",
          active ? "lk-gradient text-white" : "bg-lk-blue text-white",
        )}
      >
        {item.count}
      </span>
      {item.countLabel ? <span className="sr-only">{`, ${item.countLabel}`}</span> : null}
    </>
  );
}

/**
 * The sections of « Ma vente » (avenant n° 2, DECISIONS.md 2026-12-08,
 * docs/maquettes/MaVente.dc.html), the current one marked with
 * aria-current. `column`: the column of the property from 1 024 px, rows of
 * 44 px with their icon, the current one on a tinted pill, as the column of
 * the space (SpaceSidebar). `tabs`: below 1 024 px, the row of tabs under
 * the header, scrolled sideways (LinkTabs, docs/DESIGN.md 10.2), the
 * current one brought into view.
 */
export function SaleNav({
  label,
  items,
  variant,
  className,
}: {
  /** « Rubriques de votre bien ». */
  label: string;
  items: readonly SaleNavItem[];
  variant: "column" | "tabs";
  className?: string;
}) {
  const pathname = usePathname();
  const current = currentHref(pathname, items);
  if (variant === "column") {
    return (
      <nav aria-label={label} className={className}>
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => {
            const active = item.href === current;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lk-xl px-3 text-lk-compact transition-colors focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-lk-brand-blue focus-visible:outline-solid",
                    active
                      ? "bg-lk-blue-tint font-semibold text-lk-blue-dark"
                      : "font-medium text-lk-ink-2 hover:bg-lk-sand hover:text-lk-ink",
                  )}
                >
                  <NavIcon
                    name={item.icon}
                    className={cn("size-5 shrink-0", active ? "lk-icon-gradient" : "text-lk-ink-3")}
                  />
                  <span className="min-w-0 truncate">{item.label}</span>
                  <Count item={item} active={active} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }
  return (
    <nav
      aria-label={label}
      className={cn(
        "overflow-x-auto border-b border-lk-line bg-lk-surface px-5 md:px-10",
        className,
      )}
    >
      <ul className="flex gap-6">
        {items.map((item) => {
          const active = item.href === current;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                // The current tab in view when the row opens on it (a section on the right).
                ref={
                  active
                    ? (node) => node?.scrollIntoView({ block: "nearest", inline: "nearest" })
                    : undefined
                }
                className={cn(
                  "relative inline-flex min-h-12 items-center gap-1.5 rounded-lk-sm text-lk-compact whitespace-nowrap",
                  "focus-visible:outline-solid focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-lk-brand-blue",
                  active
                    ? "font-semibold text-lk-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.75 after:rounded-full after:bg-lk-indigo-mark"
                    : "font-medium text-lk-ink-3 hover:text-lk-ink",
                )}
              >
                {item.label}
                <Count item={item} active={active} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
