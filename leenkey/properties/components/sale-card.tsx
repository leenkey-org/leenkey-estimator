import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarClock,
  FileWarning,
  HandCoins,
  MapPin,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/shared/button";
import { FacadeDrawing } from "@/components/shared/facade-drawing";
import { Photo } from "@/components/shared/photo";
import { StatusBadge } from "@/components/shared/status-badge";
import { StepProgress } from "@/components/shared/step-progress";
import { listingSummary } from "@/leenkey/listings/presentation";
import { formatPrice } from "@/lib/format";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";
import { cn } from "@/lib/utils";
import { photoUrl } from "../photo-files";
import type { SellerProperty } from "../queries";
import { cardCounters, type CounterKey, type SaleCounters } from "../seller-space";
import { propertyName } from "../sheet";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleDashboard: frSaleDashboard, sellerSpace: frSellerSpace } as const;

const t = fr.sellerSpace.card;

const COUNTER_ICONS: Record<CounterKey, LucideIcon> = {
  unread: MessageSquare,
  offers: HandCoins,
  visits: CalendarDays,
  missing: FileWarning,
  refresh: CalendarClock,
};

const COUNTER_TEXTS: Record<CounterKey, (count: number) => string> = {
  unread: t.counters.unread,
  offers: t.counters.offers,
  visits: t.counters.visits,
  missing: t.counters.missing,
  refresh: t.counters.refresh,
};

/** « Appartement 3 pièces · 68 m² », null while the characteristics are missing. */
function summary(property: SellerProperty): string | null {
  const { type, rooms, surfaceM2 } = property.characteristics;
  return type !== null && rooms !== null && surfaceM2 !== null
    ? listingSummary({ type, rooms, surfaceM2 })
    : null;
}

export type SaleCardData = {
  property: SellerProperty;
  /** « Formule Accompagné »; null without progress. */
  plan: string | null;
  progress: { current: number; total: number; label: string; title: string } | null;
  /** The next action in words, or the end of the sale; null: nothing to say. */
  next: { label: string; text: string } | null;
  counters: SaleCounters | null;
  /** « Gérer ma vente », « Reprendre la création » or « Voir le bilan de ma vente ». */
  action: { href: string; label: string; primary: boolean };
};

/**
 * A sale on « Mon espace vendeur » (avenant n° 2, DECISIONS.md 2026-12-08,
 * docs/maquettes/EspaceVendeur.dc.html): its photo with its status, its
 * name, summary, address and price, its plan; its step (StepProgress), its
 * next action, what waits (unread conversations, offers to answer, visits to
 * come, documents missing or to refresh), then the way into « Ma vente ». No
 * views here (answer 4 of the notes): they stay on its dashboard. The photo
 * on the left from 768 px, the sale on the right from 1 024 px.
 */
export function SaleCard({ data }: { data: SaleCardData }) {
  const { property, progress, next, counters, action } = data;
  const name = propertyName(property);
  // Under the title of the listing; the title itself without one.
  const kind = property.listing ? summary(property) : null;
  const pending = counters ? cardCounters(counters) : [];
  const headingId = `vente-${property.id}`;
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-lk-d-card border border-lk-line bg-lk-surface p-3 shadow-lk-d-field md:p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]"
    >
      <div className="flex gap-4">
        <div
          aria-hidden="true"
          className="relative size-24 shrink-0 overflow-hidden rounded-lk-xl bg-lk-stone-2 md:h-36 md:w-48"
        >
          {property.coverPath ? (
            <Photo
              src={photoUrl(property.coverPath)}
              alt=""
              sizes="(min-width: 768px) 192px, 96px"
            />
          ) : (
            <span className="flex h-full items-center justify-center">
              <FacadeDrawing className="w-3/5 text-lk-ink-3" />
            </span>
          )}
          <StatusBadge
            status={property.listingStatus ?? "draft"}
            className="absolute top-2 left-2 hidden shadow-lk-badge md:inline-flex"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={headingId} className="line-clamp-2 text-lk-title font-semibold text-lk-ink">
            {name}
          </h3>
          {kind ? <p className="truncate text-lk-label text-lk-ink-2">{kind}</p> : null}
          <p className="flex min-w-0 items-center gap-1 text-lk-caption text-lk-ink-3">
            <MapPin aria-hidden="true" strokeWidth={1.75} className="size-3.5 shrink-0" />
            <span className="truncate">
              {property.address.line} · {property.address.city}
            </span>
          </p>
          {property.listing ? (
            <p className="text-lk-card-price font-bold text-wide tabular text-lk-ink">
              {formatPrice(property.listing.priceCents)}
            </p>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <StatusBadge status={property.listingStatus ?? "draft"} className="md:hidden" />
            {data.plan ? (
              <span className="rounded-full bg-lk-blue-tint px-2.5 py-1 text-lk-micro font-semibold text-lk-blue-dark">
                {data.plan}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3.5 border-t border-lk-line pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
        {progress ? (
          <StepProgress
            current={progress.current}
            total={progress.total}
            label={progress.label}
            heading={{
              position: fr.saleDashboard.stepOf(progress.current, progress.total),
              title: progress.title,
            }}
          />
        ) : null}
        {next ? (
          <div className="flex flex-col gap-0.5">
            <p className="flex items-center gap-2 text-lk-caption font-semibold text-lk-blue-dark">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-lk-indigo-mark" />
              {next.label}
            </p>
            <p className="text-lk-compact font-semibold text-pretty text-lk-ink">{next.text}</p>
          </div>
        ) : null}
        {pending.length ? (
          <ul aria-label={t.countersLabel} className="flex flex-wrap gap-2">
            {pending.map(({ key, count }) => {
              const Icon = COUNTER_ICONS[key];
              return (
                <li
                  key={key}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-lk-caption font-semibold",
                    key === "missing" || key === "refresh"
                      ? "bg-lk-warning-bg text-lk-warning-fg"
                      : "bg-lk-blue-tint text-lk-blue-dark",
                  )}
                >
                  <Icon aria-hidden="true" strokeWidth={1.75} className="size-3.5 shrink-0" />
                  {COUNTER_TEXTS[key](count)}
                </li>
              );
            })}
          </ul>
        ) : null}
        <Button
          asChild
          variant={action.primary ? "primary" : "secondary"}
          className="mt-auto w-full"
        >
          <Link href={action.href} aria-label={t.manageLabel(action.label, name)}>
            {action.label}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </div>
    </article>
  );
}
