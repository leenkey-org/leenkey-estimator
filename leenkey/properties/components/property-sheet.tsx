import type { ReactNode } from "react";
import { InlineAlert } from "@/components/shared/inline-alert";
import { formatDate, formatDateTime, formatPrice } from "@/lib/format";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { frLegal } from "@/lib/i18n/sections/legal";
import { frProperties } from "@/lib/i18n/sections/properties";
import type { ListingDeletionFacts, SellerProperty } from "../queries";
import { creationHref } from "../sheet";
import { ListingStatusActions } from "./listing-status-actions";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { legal: frLegal, properties: frProperties } as const;

const t = fr.properties.sheet;

/**
 * What the status of the listing means for the seller, and what Leenkey said:
 * the title on its own line, in bold, then the text.
 */
function StatusNotice({ property }: { property: SellerProperty }) {
  const s = t.status;
  const listing = property.listing;
  const notice = (
    tone: "info" | "warning" | "success" | "danger",
    title: string,
    body: ReactNode,
  ) => (
    <InlineAlert tone={tone} live={false}>
      <span className="block font-semibold">{title}</span>
      {body ? <span>{body}</span> : null}
    </InlineAlert>
  );
  switch (property.listingStatus ?? "draft") {
    case "draft":
      return notice("info", s.draft.title, s.draft.text);
    case "pending":
      return notice("info", s.pending.title, s.pending.text);
    case "rejected":
      return notice(
        "warning",
        s.rejected.title,
        listing?.rejectionReason ? s.rejected.text(listing.rejectionReason) : null,
      );
    case "published":
      return notice(
        "success",
        s.published.title,
        s.published.text(listing?.publishedAt ? formatDate(listing.publishedAt) : null),
      );
    case "paused":
      return notice("info", s.paused.title, s.paused.text);
    case "suspended":
      return notice(
        "danger",
        s.suspended.title,
        <>
          {/* The reason on its own line: Leenkey writes it without a full stop. */}
          {listing?.suspensionReason ? (
            <span className="block">{s.suspended.text(listing.suspensionReason)}</span>
          ) : null}
          {s.suspended.readOnly}{" "}
          <a
            href={`mailto:${fr.legal.contactEmail}`}
            className="font-semibold underline underline-offset-2"
          >
            {fr.legal.contactEmail}
          </a>
          .
        </>,
      );
    case "sold":
      return notice(
        "success",
        s.sold.title,
        s.sold.text(
          listing?.soldAt ? formatDate(listing.soldAt) : null,
          listing?.soldPriceCents ? formatPrice(listing.soldPriceCents) : null,
        ),
      );
  }
}

/**
 * The request of the team to bring the listing into line (DECISIONS.md
 * 2026-11-22): its reason, its deadline, what follows without a change.
 */
function ComplianceNotice({ compliance }: { compliance: { reason: string; dueAt: string } }) {
  const c = t.compliance;
  // The deadline passed: the team may delete it (by hand, DECISIONS.md 2026-11-22).
  const overdue = new Date(compliance.dueAt).getTime() <= Date.now();
  return (
    <InlineAlert tone={overdue ? "danger" : "warning"} live={false}>
      <span className="block font-semibold">{c.title}</span>
      {/* The reason on its own line: the team writes it without a full stop. */}
      <span className="block">{c.reason(compliance.reason)}</span>
      <span>{overdue ? c.overdue : c.deadline(formatDateTime(compliance.dueAt))}</span>
    </InlineAlert>
  );
}

/** What the seller can still change: the request of the team is shown then only. */
const COMPLIANCE_STATUSES: readonly SellerProperty["listingStatus"][] = [
  "published",
  "paused",
  "rejected",
];

/**
 * The status of the listing and the actions it allows (L1-14, SPEC-V2 8.3):
 * what the status means and what Leenkey said, the request of the team to
 * bring the listing into line, then the actions (resume, pause, mark as
 * sold, delete…). At the top of « Annonce et photos » in « Ma vente »
 * (avenant n° 2, DECISIONS.md 2026-12-08): they are about the listing.
 */
export function ListingStatusPanel({
  property,
  deletion = null,
}: {
  property: SellerProperty;
  /** A request of the team, a paid plan: said around the deletion; null when unknown. */
  deletion?: ListingDeletionFacts | null;
}) {
  const { listing } = property;
  return (
    <div className="flex flex-col gap-4">
      <StatusNotice property={property} />
      {deletion?.compliance && COMPLIANCE_STATUSES.includes(property.listingStatus) ? (
        <ComplianceNotice compliance={deletion.compliance} />
      ) : null}
      <ListingStatusActions
        propertyId={property.id}
        listingId={listing?.id ?? null}
        status={property.listingStatus}
        resumeHref={creationHref(property)}
        publicHref={listing?.status === "published" ? `/annonce/${listing.slug}` : null}
        paidPlan={deletion?.paidPlan ?? false}
        withdrawalUntil={deletion?.withdrawalUntil ? legalDate(deletion.withdrawalUntil) : null}
        contactEmail={fr.legal.contactEmail}
      />
    </div>
  );
}

/** The statuses the dashboard of « Ma vente » explains: the others have their next action. */
const DASHBOARD_NOTICES: readonly SellerProperty["listingStatus"][] = ["paused", "suspended"];

/**
 * What the dashboard of « Ma vente » says of the listing: a pause or a
 * suspension (the next action does not say them), the request of the team
 * to bring it into line (its notifications lead to the dashboard). Nothing
 * otherwise.
 */
export function DashboardListingNotices({
  property,
  deletion = null,
}: {
  property: SellerProperty;
  deletion?: ListingDeletionFacts | null;
}) {
  const status = DASHBOARD_NOTICES.includes(property.listingStatus);
  const compliance =
    deletion?.compliance && COMPLIANCE_STATUSES.includes(property.listingStatus)
      ? deletion.compliance
      : null;
  if (!status && !compliance) return null;
  return (
    <div className="flex flex-col gap-4">
      {status ? <StatusNotice property={property} /> : null}
      {compliance ? <ComplianceNotice compliance={compliance} /> : null}
    </div>
  );
}
