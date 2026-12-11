import type { ReactNode } from "react";
import Link from "next/link";
import { Calendar, FileSignature, type LucideIcon } from "lucide-react";
import type { PublicListing } from "../queries";
import type { ContactLinks } from "../presentation";
import { Button, buttonVariants } from "@/components/shared/button";
import { PriceBlock } from "@/components/shared/price-block";
import { frListing } from "@/lib/i18n/sections/listing";
import { cn } from "@/lib/utils";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { listing: frListing } as const;

const t = fr.listing.actions;

// Contact and visit (SPEC-V2 8.5): the first message to the seller (L1-21),
// about a visit for the second until the visits (L3); without a session,
// the sign-up first, then that message. « Faire une offre » (L2-03) opens
// the offer form. The favourite (L1-18) is over the mobile gallery and next
// to the desktop price.

/**
 * An icon of the mobile bar and its short label under it (audit UX P-09,
 * Cédric 2026-12-10): one link, named in full (« Demander une visite »).
 */
function BarLink({
  href,
  name,
  label,
  icon: Icon,
}: {
  href: string;
  name: string;
  label: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={name}
      className="group flex w-12 shrink-0 flex-col items-center gap-0.5 rounded-lk-sm text-lk-micro font-semibold text-lk-blue focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lk-brand-blue focus-visible:outline-solid"
    >
      <span
        className={cn(
          buttonVariants({ variant: "secondary", size: "md" }),
          "inline-flex size-10 items-center justify-center px-0 group-hover:bg-lk-blue-tint [&_svg]:size-4.5",
        )}
      >
        <Icon aria-hidden="true" />
      </span>
      {label}
    </Link>
  );
}

/**
 * Mobile action bar, fixed at the bottom (docs/DESIGN.md 10.3), in the way of
 * Airbnb since L1-60: the price and its price per m² on the left, the visit,
 * the offer (L2-03), each with its short label, and « Contacter » on the right.
 */
export function ActionBar({
  links,
  priceCents,
  surfaceM2,
}: {
  links: ContactLinks;
  priceCents: number;
  surfaceM2: number | null;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2.5 border-t border-lk-line bg-lk-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:hidden">
      <PriceBlock
        priceCents={priceCents}
        surfaceM2={surfaceM2}
        size="sm"
        className="mr-auto min-w-0"
      />
      <BarLink href={links.visit} name={t.visit} label={t.visitShort} icon={Calendar} />
      <BarLink href={links.offer} name={t.offer} label={t.offerShort} icon={FileSignature} />
      <Button asChild variant="cta" size="lg" className="shrink-0 px-6">
        <Link href={links.contact} prefetch={false} aria-label={t.contact}>
          {t.contactShort}
        </Link>
      </Button>
    </div>
  );
}

/**
 * Desktop price column, sticky 96 px from the top (docs/DESIGN.md 10.3,
 * 12.8), the booking card of Airbnb since L1-60: the price, the actions
 * (« Contacter le vendeur » in the gradient, the visit, the offer since
 * L2-03), what an account is for. The
 * seller and the heart are beside the title now.
 */
export function PriceColumn({
  listing,
  links,
  note,
}: {
  listing: PublicListing;
  /** null: the preview of the seller before sending (L1-13), buttons inactive. */
  links: ContactLinks | null;
  /** Under the column, following it down the page: the summary of the assistant (L2-05). */
  note?: ReactNode;
}) {
  const column = (
    <div className="flex flex-col gap-4 rounded-lk-3xl border border-lk-line bg-lk-surface p-6 shadow-lk-d-block">
      <PriceBlock priceCents={listing.priceCents} surfaceM2={listing.surfaceM2} size="lg" />
      {links ? (
        <>
          <Button asChild variant="cta" size="lg" className="mt-1">
            <Link href={links.contact} prefetch={false}>
              {t.contact}
            </Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link href={links.visit} prefetch={false}>
              {t.visit}
            </Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link href={links.offer} prefetch={false}>
              {t.offer}
            </Link>
          </Button>
        </>
      ) : (
        <>
          <Button variant="cta" size="lg" disabled className="mt-1">
            {t.contact}
          </Button>
          <Button variant="secondary" size="lg" disabled>
            {t.visit}
          </Button>
          <Button variant="secondary" size="lg" disabled>
            {t.offer}
          </Button>
        </>
      )}
      {links?.signedIn ? null : (
        <p className="text-center text-lk-caption text-lk-ink-3">
          {links ? t.accountRequired : t.inactive}
        </p>
      )}
    </div>
  );
  return (
    <div className="sticky top-24 flex flex-col gap-4">
      {column}
      {note}
    </div>
  );
}
