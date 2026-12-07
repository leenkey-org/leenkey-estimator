import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, Plus } from "lucide-react";
import { FacadeDrawing } from "@/components/shared/facade-drawing";
import { Photo } from "@/components/shared/photo";
import { StatusBadge } from "@/components/shared/status-badge";
import { StepProgress } from "@/components/shared/step-progress";
import { AssistantHeaderLink } from "@/leenkey/ai/components/assistant-header-link";
import { SpaceNotificationBell } from "@/leenkey/navigation/components/space";
import { frSaleDashboard } from "@/lib/i18n/sections/saleDashboard";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database";
import { PropertySwitcher, type PropertyChoice } from "./property-switcher";
import { SaleNav, type SaleNavItem } from "./sale-nav";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleDashboard: frSaleDashboard, sellerSpace: frSellerSpace } as const;

const t = fr.sellerSpace.sale;

type ListingStatus = Database["public"]["Enums"]["listing_status"];

export type SaleFrameProperty = {
  id: string;
  name: string;
  /** The main photo (photo-files.ts); null: facade.svg. */
  photoSrc: string | null;
  /** « 239 000 € · publié le 14 nov. ». */
  figures: string | null;
  /** « 18 rue de la Gare · 91600 Savigny-sur-Orge ». */
  address: string;
  status: ListingStatus;
};

const backLink =
  "-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-lk-sm pr-2 text-lk-secondary font-medium focus-visible:outline-solid focus-visible:outline-3 focus-visible:outline-offset-2";

/**
 * « Ma vente », the space of one property (avenant n° 2, DECISIONS.md
 * 2026-11-27 and 2026-12-08, docs/maquettes/MaVente.dc.html): around each of
 * its sections, the header of the property on the night of the charte (its
 * photo, « Ma vente », its name as the title of the page, its price, its
 * address, its status, its step and its plan), then the section. From
 * 1 024 px, the column of the property on the left (it takes the place of
 * the column of the space, DECISIONS.md 2026-11-26): « Mon espace vendeur »,
 * « Changer de bien », then the ten sections; below, the way back and
 * « Changer de bien » in the header, the sections in a row of tabs under it.
 * A seller with one property (who lands here from /vendeur): no way back,
 * no « Changer de bien », « Vendre un autre bien » in the column.
 */
export function SaleFrame({
  property,
  progress,
  choices,
  sections,
  roles,
  profileId,
  backHref,
  newPropertyHref,
  children,
}: {
  property: SaleFrameProperty;
  progress: { current: number; total: number; label: string; title: string; plan: string } | null;
  /** The properties of the seller; one only: the variant of the single sale. */
  choices: readonly PropertyChoice[];
  sections: readonly SaleNavItem[];
  roles: readonly string[];
  profileId: string;
  /** « Mon espace vendeur ». */
  backHref: string;
  newPropertyHref: string;
  children: ReactNode;
}) {
  const several = choices.length > 1;
  const all = { href: backHref, label: fr.sellerSpace.sale.all };
  return (
    <div className="lg:flex">
      {/* The column of the property, from 1 024 px. */}
      <div className="hidden w-66 shrink-0 self-start py-10 pl-(--lk-gutter) lg:sticky lg:top-18 lg:flex lg:max-h-[calc(100dvh-4.5rem)] lg:flex-col lg:gap-4 lg:overflow-y-auto xl:w-74">
        {several ? (
          <>
            <Link
              href={backHref}
              className={cn(
                backLink,
                "text-lk-ink-2 hover:text-lk-ink focus-visible:outline-lk-brand-blue",
              )}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
              {t.back}
            </Link>
            <PropertySwitcher
              choices={choices}
              tone="light"
              shown={{ name: property.name, photoSrc: property.photoSrc }}
              all={all}
            />
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-lk-2xl border border-lk-line bg-lk-surface p-2.5 shadow-lk-d-field">
              <span
                aria-hidden="true"
                className="relative size-12 shrink-0 overflow-hidden rounded-lk-md bg-lk-stone-2"
              >
                {property.photoSrc ? (
                  <Photo src={property.photoSrc} alt="" sizes="48px" />
                ) : (
                  <span className="flex h-full items-center justify-center">
                    <FacadeDrawing className="w-3/5 text-lk-ink-3" />
                  </span>
                )}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-lk-micro font-medium text-lk-ink-3">{t.label}</span>
                <span className="line-clamp-2 text-lk-label font-semibold text-lk-ink">
                  {property.name}
                </span>
              </span>
            </div>
            <Link
              href={newPropertyHref}
              className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full border border-lk-line bg-lk-surface px-4 text-lk-label font-semibold text-lk-blue transition-colors duration-140 ease-out-lk hover:border-lk-blue-border focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid"
            >
              <Plus aria-hidden="true" className="size-4" />
              {t.another}
            </Link>
          </>
        )}
        <SaleNav
          label={t.sectionsLabel}
          items={sections}
          variant="column"
          className="rounded-lk-2xl border border-lk-line bg-lk-surface p-2"
        />
      </div>

      <div className="w-full min-w-0 lg:max-w-lk-space lg:flex-1">
        <div className="md:px-10 md:pt-10">
          <header className="lk-hero-bg relative isolate overflow-hidden text-white md:rounded-lk-3xl">
            {/* The dots of the charte, fading, behind the top. */}
            <div
              aria-hidden="true"
              className="lk-dots-white pointer-events-none absolute -top-6 -left-6 -z-10 h-40 w-72 opacity-15 mask-radial-from-0% mask-radial-to-70% mask-radial-at-top-left"
            />
            <div className="flex flex-col gap-5 px-5 pt-4 pb-6 md:p-6 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] xl:items-center xl:gap-8 xl:p-7">
              {/* The way back and the bell below 1 024 px (the column, the top bar above). */}
              {several ? (
                <div className="-mb-2 flex items-center justify-between gap-3 lg:hidden">
                  <Link
                    href={backHref}
                    className={cn(
                      backLink,
                      "text-white/80 hover:text-white focus-visible:outline-white",
                    )}
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                    {t.back}
                  </Link>
                  <div className="flex shrink-0 items-center gap-2 md:hidden">
                    <AssistantHeaderLink propertyId={property.id} />
                    <SpaceNotificationBell roles={roles} profileId={profileId} tone="dark" />
                  </div>
                </div>
              ) : (
                <div className="-mb-2 flex justify-end gap-2 md:hidden">
                  <AssistantHeaderLink propertyId={property.id} />
                  <SpaceNotificationBell roles={roles} profileId={profileId} tone="dark" />
                </div>
              )}
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-4 md:gap-5">
                  <div
                    aria-hidden="true"
                    className="relative size-24 shrink-0 overflow-hidden rounded-lk-xl bg-white/6 ring-1 ring-white/10 md:h-28 md:w-40"
                  >
                    {property.photoSrc ? (
                      <Photo
                        src={property.photoSrc}
                        alt=""
                        priority
                        sizes="(min-width: 768px) 160px, 96px"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center">
                        <FacadeDrawing className="w-3/5 text-white/55" />
                      </span>
                    )}
                    <StatusBadge
                      status={property.status}
                      className="absolute top-2 left-2 hidden shadow-lk-badge md:inline-flex"
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-lk-caption font-medium text-white/75">{t.label}</p>
                    <h1 className="text-lk-h3 font-bold text-wide text-balance md:text-lk-h2">
                      {property.name}
                    </h1>
                    {property.figures ? (
                      <p className="text-lk-compact tabular text-lk-night-text">
                        {property.figures}
                      </p>
                    ) : null}
                    <p className="text-lk-caption text-white/60">{property.address}</p>
                  </div>
                </div>
                {/* Its status on a phone (on the photo from 768 px), « Changer de bien »
                    below 1 024 px (in the column above). */}
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-3",
                    several ? "lg:hidden" : "md:hidden",
                  )}
                >
                  <StatusBadge status={property.status} className="shadow-lk-badge md:hidden" />
                  {several ? <PropertySwitcher choices={choices} all={all} /> : null}
                </div>
              </div>
              {progress ? (
                <div className="rounded-lk-2xl border border-white/10 bg-white/6 p-4">
                  <StepProgress
                    tone="dark"
                    current={progress.current}
                    total={progress.total}
                    label={progress.label}
                    heading={{
                      position: fr.saleDashboard.stepOf(progress.current, progress.total),
                      title: progress.title,
                    }}
                    trailing={progress.plan}
                  />
                </div>
              ) : null}
            </div>
          </header>
        </div>
        {/* The sections below 1 024 px, under the header. */}
        <SaleNav
          label={t.sectionsLabel}
          items={sections}
          variant="tabs"
          className="md:mx-10 md:mt-4 md:rounded-lk-md md:border md:px-4 lg:hidden"
        />
        <div className="px-5 py-6 md:px-10 md:py-8 lg:pb-10">{children}</div>
      </div>
    </div>
  );
}
