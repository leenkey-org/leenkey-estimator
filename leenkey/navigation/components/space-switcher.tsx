"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { frNav } from "@/lib/i18n/sections/nav";
import { cn } from "@/lib/utils";
import { spaceSwitcher } from "../config";
import { useSpace } from "./space-context";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { nav: frNav } as const;

const focus =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid";

/**
 * The switcher of the spaces of a client account (Cédric, DECISIONS.md
 * 2026-12-09): « Mon espace vendeur » ⇄ « Mon espace acquéreur », the space of
 * the page marked (aria-current="true": the page may be a sub-page of it).
 * `bar`: under 768 px, a band at the top of the signed-in pages, for an
 * account that sells and buys only (the one-space account adds the other
 * from « Mon compte », its « Compte » tab). `column`: in the card of the
 * account of the column of the space (SpaceSidebar), one row per space, and
 * for a one-space account the other one to add (« J'achète aussi », the
 * « Mes espaces » of « Mon compte »: the same action as there).
 */
export function SpaceSwitcher({
  roles,
  variant,
  className,
}: {
  roles: readonly string[];
  variant: "bar" | "column";
  className?: string;
}) {
  const current = useSpace(roles);
  const switcher = spaceSwitcher(roles);
  if (!switcher) return null;
  const { spaces, also } = switcher;

  if (variant === "bar") {
    if (spaces.length < 2) return null;
    return (
      <nav
        aria-label={fr.nav.spaces.switcher}
        className={cn("border-b border-lk-line bg-lk-surface px-5 py-2 md:hidden", className)}
      >
        <ul className="grid grid-cols-2 gap-1 rounded-full bg-lk-stone-2 p-1">
          {spaces.map((space) => {
            const active = space.space === current;
            return (
              <li key={space.space} className="flex min-w-0">
                <Link
                  href={space.href}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex min-h-10 w-full min-w-0 items-center justify-center rounded-full px-2 text-center text-lk-label transition-colors duration-140 ease-out-lk",
                    focus,
                    active
                      ? "bg-lk-surface font-semibold text-lk-ink shadow-lk-field"
                      : "font-medium text-lk-ink-2 hover:text-lk-ink",
                  )}
                >
                  {space.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={fr.nav.spaces.switcher} className={className}>
      <ul className="flex flex-col gap-0.5">
        {spaces.map((space) => {
          const active = space.space === current;
          return (
            <li key={space.space}>
              <Link
                href={space.href}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lk-xl px-3 text-lk-compact transition-colors",
                  focus,
                  active
                    ? "bg-lk-blue-tint font-semibold text-lk-blue-dark"
                    : "font-medium text-lk-ink-2 hover:bg-lk-sand hover:text-lk-ink",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2.5 shrink-0 rounded-full border-2",
                    active ? "border-lk-blue bg-lk-blue" : "border-lk-line-strong",
                  )}
                />
                <span className="min-w-0 truncate">{space.label}</span>
              </Link>
            </li>
          );
        })}
        {also ? (
          <li>
            <Link
              href={also.href}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lk-xl px-3 text-lk-compact font-semibold text-lk-blue hover:bg-lk-sand",
                focus,
              )}
            >
              <Plus aria-hidden="true" className="size-4 shrink-0" />
              <span className="min-w-0 truncate">{also.label}</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
