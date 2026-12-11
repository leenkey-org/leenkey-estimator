"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/shared/button";
import { Skeleton } from "@/components/shared/skeleton";
import { lastSearchDigest } from "@/leenkey/search/actions";
import { storedSearch } from "@/leenkey/search/last-search";
import { frBuyerSpace } from "@/lib/i18n/sections/buyerSpace";
import { SEARCH_PATH } from "@/lib/validations/search";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { buyerSpace: frBuyerSpace } as const;

const t = fr.buyerSpace.home;

type State =
  | { kind: "reading" }
  | { kind: "none" }
  /** criteria: null when they could not be read (the search is still there to resume). */
  | { kind: "search"; href: string; criteria: string[] | null; fresh: number };

/**
 * Under the greeting of the buyer home (DESIGN.md 12.10), on its one tinted
 * panel: the search kept by
 * this browser, its criteria and its listings published since it was last
 * seen, to resume it or start a new one; without one, the way to the
 * listings. Read after the first paint (localStorage): skeletons of about
 * the same height meanwhile. One main button per screen (DESIGN.md 13.2,
 * audit UX P-10): `primary` false while the buyer file is incomplete, its
 * « Compléter mon dossier » is then the main one and this card's secondary.
 */
export function LastSearchCard({
  primary = true,
  className,
}: {
  primary?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<State>({ kind: "reading" });

  useEffect(() => {
    const stored = storedSearch();
    if (!stored) {
      setState({ kind: "none" });
      return;
    }
    let live = true;
    lastSearchDigest({ href: stored.href, since: stored.at })
      .then((result) => {
        if (!live) return;
        setState(
          result.ok
            ? { kind: "search", href: stored.href, ...result.data }
            : { kind: "search", href: stored.href, criteria: null, fresh: 0 },
        );
      })
      .catch(() => {
        if (live) setState({ kind: "search", href: stored.href, criteria: null, fresh: 0 });
      });
    return () => {
      live = false;
    };
  }, []);

  const search = state.kind === "search" ? state : null;
  return (
    <section
      aria-labelledby="derniere-recherche"
      aria-busy={state.kind === "reading" || undefined}
      className={cn(
        // The one tinted panel of the buyer home (2026-11-26).
        "lk-gradient-soft flex flex-col gap-4 rounded-lk-2xl border border-lk-blue-border p-5 md:p-7",
        className,
      )}
    >
      <div className="flex items-start gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lk-sm bg-lk-surface">
          <Search aria-hidden="true" strokeWidth={1.8} className="lk-icon-gradient size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="derniere-recherche" className="text-lk-title font-semibold text-lk-ink">
            {state.kind === "reading" ? (
              <>
                <span className="sr-only">{t.lastSearch.reading}</span>
                <Skeleton className="my-1 h-5 w-3/4" />
              </>
            ) : search ? (
              t.lastSearch.title
            ) : (
              t.start.title
            )}
          </h2>
          {state.kind === "reading" ? (
            <Skeleton className="my-0.5 h-4 w-1/2" />
          ) : (
            <p className="text-lk-compact text-lk-ink-2">
              {/* A no-break space keeps the height of the line when the criteria could not be read. */}
              {search
                ? search.criteria === null
                  ? "\u00A0"
                  : search.criteria.length > 0
                    ? search.criteria.join(" · ")
                    : t.lastSearch.any
                : t.start.text}
            </p>
          )}
        </div>
        {search && search.fresh > 0 ? (
          <span className="shrink-0 rounded-full bg-lk-surface px-2.5 py-1 text-lk-caption font-semibold text-lk-blue">
            {t.lastSearch.newCount(search.fresh)}
          </span>
        ) : null}
      </div>
      {state.kind === "reading" ? (
        <Skeleton className="h-11 w-full sm:w-1/2" />
      ) : (
        <div className="grid gap-2.5 sm:max-w-120 sm:grid-cols-2">
          {search ? (
            <>
              <Button asChild variant={primary ? "primary" : "secondary"}>
                <Link href={search.href}>{t.lastSearch.resume}</Link>
              </Button>
              <Button asChild variant="outline-ink">
                <Link href={SEARCH_PATH}>{t.lastSearch.fresh}</Link>
              </Button>
            </>
          ) : (
            <Button
              asChild
              variant={primary ? "primary" : "secondary"}
              className="sm:col-span-2 md:col-span-1"
            >
              <Link href={SEARCH_PATH}>{t.start.action}</Link>
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
