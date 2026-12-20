import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AssistantNote } from "@/components/shared/assistant-note";
import { Gallery } from "@/components/shared/gallery";
import { InlineAlert } from "@/components/shared/inline-alert";
import { KeyFactsTable } from "@/components/shared/key-facts-table";
import { KeyFigures } from "@/components/shared/key-figures";
import { PriceBlock } from "@/components/shared/price-block";
import { SectionTitle } from "@/components/shared/section-title";
import { StatusBadge } from "@/components/shared/status-badge";
import { requireAdmin } from "@/core/auth/session";
import { listingCompliance } from "@/leenkey/admin/compliance";
import { ListingCompliance } from "@/leenkey/admin/components/listing-compliance";
import { ListingEdit } from "@/leenkey/admin/components/listing-edit";
import {
  ListingModeration,
  ModerationFeedback,
} from "@/leenkey/admin/components/listing-moderation";
import {
  DpeRegistryCheck,
  DpeRegistryPending,
} from "@/leenkey/admin/components/dpe-registry-check";
import { OutOfZoneFlag } from "@/leenkey/admin/components/listing-place";
import { ReviewPanel } from "@/leenkey/admin/components/listing-review";
import { adminListing } from "@/leenkey/admin/queries";
import { RegulatoryMentions } from "@/leenkey/listings/components/listing-body";
import { ListingEnergyScales } from "@/leenkey/listings/components/listing-energy-scales";
import { NotaryReview, type NotaryReviewItem } from "@/leenkey/admin/components/notary-review";
import { adminNotaryTransmissions } from "@/leenkey/sale-file/notary-transmission-queries";
import { ConsistencyPoints } from "@/leenkey/sale-file/components/consistency-points";
import { RefreshList } from "@/leenkey/sale-file/components/refresh-list";
import { teamPropertyFileReview } from "@/leenkey/sale-file/consistency-data";
import { ListingDescription } from "@/leenkey/listings/components/listing-description";
import { RevisionHistory } from "@/leenkey/listings/components/revision-history";
import { listingRevisions } from "@/leenkey/listings/revisions";
import { listingKeyFacts } from "@/leenkey/listings/key-facts";
import { galleryPhotos, listingKeyFigures } from "@/leenkey/listings/presentation";
import { capitalize, formatDateShort, formatDateTime, formatRelative } from "@/lib/format";
import { frAdminListings } from "@/lib/i18n/sections/adminListings";
import { frListingRevisions } from "@/lib/i18n/sections/listingRevisions";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { frPlan } from "@/lib/i18n/sections/plan";
import { adminListingsHref, listingEditable } from "@/lib/validations/admin";
import { AdminPage } from "../../_components/admin-page";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = {
  adminListings: frAdminListings,
  listingRevisions: frListingRevisions,
  notaryTransmission: frNotaryTransmission,
  plan: frPlan,
} as const;

const t = fr.adminListings;

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(id: string) {
  if (!UUID.test(id)) return null;
  return adminListing(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireAdmin();
  const result = await load((await params).id);
  return {
    title:
      result?.ok && result.data ? t.detailMetaTitle(result.data.listing.reference) : t.metaTitle,
  };
}

function historyLabel(action: string): string {
  return t.history.actions[action] ?? t.history.other;
}

// L1-19: a listing as the back office sees it (SPEC-V2 section 17): status,
// seller, plan, the motive of a refusal or a suspension, the decisions, the
// pre-analysis (L1-30d), the preview of the listing, the changes made by
// its seller once online (L1-35) and its history (audit_log); « Modifier »
// its title, description and price (L1-30e). Not yet here: the detail panel
// of the desktop list (later, DECISIONS 2026-10-17).
export default async function AdminListingPage({ params }: Props) {
  await requireAdmin();
  const result = await load((await params).id);
  if (!result) notFound();
  if (!result.ok) {
    return (
      <AdminPage title={t.title}>
        <InlineAlert tone="danger">{t.error}</InlineAlert>
      </AdminPage>
    );
  }
  if (!result.data) notFound();
  const detail = result.data;
  const { listing } = detail;
  // Once online (published, paused, then suspended or sold): its changes
  // (L1-35); in review, those of the team only (L1-30e), when there are some.
  const revisions = ["published", "paused", "suspended", "sold", "pending"].includes(detail.status)
    ? await listingRevisions(listing.id)
    : null;
  const showRevisions =
    revisions !== null &&
    (detail.status !== "pending" || !revisions.ok || revisions.data.entries.length > 0);
  const now = new Date();
  // The request to bring it into line (DECISIONS.md 2026-11-22).
  const [compliance, consistency, notaryFiles] = await Promise.all([
    listingCompliance(listing.id),
    // What the seller declared against their documents (DECISIONS.md
    // 2026-12-06) and the documents to refresh or to complete (DECISIONS.md
    // 2026-12-08), read only; a help: nothing shown when it cannot be read.
    teamPropertyFileReview(detail.propertyId),
    // The file sent to the notary, and the checks asked (DECISIONS.md 2026-12-10).
    adminNotaryTransmissions(detail.propertyId),
  ]);
  const notaryItems: NotaryReviewItem[] = notaryFiles.ok
    ? notaryFiles.data.map((item) => ({
        id: item.id,
        status: item.status,
        documents: item.documents,
        requestedOn: item.reviewRequestedAt ? formatDateTime(item.reviewRequestedAt, now) : null,
        checkedOn: item.checkedAt ? formatDateTime(item.checkedAt, now) : null,
        checkedBy: item.checkedByFirstName,
        teamNote: item.teamNote,
        sent:
          item.sentAt && item.notaryEmail
            ? {
                name: item.notaryName ?? "",
                office: item.notaryOffice ?? "",
                email: item.notaryEmail,
                on: formatDateTime(item.sentAt, now),
              }
            : null,
        lastOpenedOn: item.lastOpenedAt ? formatDateTime(item.lastOpenedAt, now) : null,
      }))
    : [];
  const request = compliance.ok ? compliance.data : null;
  const reason =
    detail.status === "rejected"
      ? { label: t.detail.rejection, text: detail.rejectionReason }
      : detail.status === "suspended"
        ? { label: t.detail.suspension, text: detail.suspensionReason }
        : null;
  const facts = [
    { label: t.detail.seller, value: detail.sellerName ?? t.sellerUnknown },
    { label: t.detail.plan, value: fr.plan[detail.plan] },
    {
      label: t.detail.received,
      value: detail.submittedAt
        ? capitalize(formatRelative(detail.submittedAt, now))
        : t.notReceived,
    },
    ...(listing.publishedAt
      ? [{ label: t.detail.published, value: formatDateShort(listing.publishedAt, now) }]
      : []),
  ];

  return (
    <AdminPage
      title={listing.title}
      titleOnMobile
      back={
        <Link
          href={adminListingsHref({})}
          className="inline-flex min-h-11 items-center gap-1 text-lk-secondary font-semibold text-lk-blue"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
      }
    >
      <ModerationFeedback>
        <section className="flex flex-col gap-4 rounded-lk-md border border-lk-line bg-lk-surface p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={detail.status} />
            <span className="text-lk-secondary font-semibold text-lk-ink-2">
              {listing.reference}
            </span>
            <span className="text-lk-secondary text-lk-ink-3">
              {listing.city} · {listing.postalCode}
              <OutOfZoneFlag postalCode={listing.postalCode} city={listing.city} />
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="flex flex-col gap-0.5">
                <dt className="text-lk-caption text-lk-ink-3">{fact.label}</dt>
                <dd className="text-lk-label font-semibold text-lk-ink">{fact.value}</dd>
              </div>
            ))}
          </dl>
          {reason?.text ? (
            <div className="rounded-lk-md bg-lk-danger-bg px-4 py-3 text-lk-danger-fg">
              <p className="text-lk-caption font-semibold">{reason.label}</p>
              <p className="text-lk-secondary whitespace-pre-line">{reason.text}</p>
            </div>
          ) : null}
          {detail.status === "pending" && detail.dpe.issue ? (
            <InlineAlert tone="warning" live={false}>
              {t.detail.dpeMissing}
            </InlineAlert>
          ) : null}
          {detail.dpe.exemptionReason ? (
            <div className="rounded-lk-md bg-lk-warning-bg px-4 py-3 text-lk-warning-fg">
              <p className="text-lk-caption font-semibold">
                {detail.status === "pending" ? t.detail.dpeExemptionToCheck : t.detail.dpeExemption}
              </p>
              <p className="text-lk-secondary whitespace-pre-line">{detail.dpe.exemptionReason}</p>
            </div>
          ) : null}
          {/* Its DPE against the register of ADEME (L1-66), while the team decides. */}
          {detail.dpe.number && (detail.status === "pending" || detail.status === "published") ? (
            <Suspense fallback={<DpeRegistryPending number={detail.dpe.number} />}>
              <DpeRegistryCheck
                number={detail.dpe.number}
                date={detail.dpe.date}
                kwhM2Year={detail.dpe.kwhM2Year}
                gesKgM2Year={detail.dpe.gesKgM2Year}
                listing={listing}
              />
            </Suspense>
          ) : null}
          {consistency.ok ? (
            <>
              <ConsistencyPoints points={consistency.data.points} reader="team" />
              <RefreshList items={consistency.data.refresh} reader="team" />
            </>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ListingModeration
              listingId={listing.id}
              reference={listing.reference}
              status={detail.status}
              size="md"
            />
            {detail.status === "published" ? (
              <Link
                href={`/annonce/${listing.slug}`}
                className="inline-flex min-h-11 items-center text-lk-secondary font-semibold text-lk-blue underline underline-offset-2 hover:no-underline"
              >
                {t.detail.publicPage}
              </Link>
            ) : null}
          </div>
          {compliance.ok ? (
            <ListingCompliance
              listingId={listing.id}
              reference={listing.reference}
              canRequest={["published", "paused", "rejected"].includes(detail.status)}
              compliance={
                request
                  ? {
                      reason: request.reason,
                      requestedAt: formatDateTime(request.requestedAt, now),
                      dueAt: formatDateTime(request.dueAt, now),
                      remindedAt: request.remindedAt
                        ? formatDateTime(request.remindedAt, now)
                        : null,
                      changed: request.changed,
                      deletable: !request.changed && new Date(request.dueAt) <= now,
                    }
                  : null
              }
            />
          ) : (
            <InlineAlert tone="danger" live={false}>
              {t.compliance.error}
            </InlineAlert>
          )}
          {listingEditable(detail.status) ? (
            <ListingEdit
              listingId={listing.id}
              reference={listing.reference}
              values={{
                title: listing.title,
                description: listing.description,
                priceCents: listing.priceCents,
              }}
            />
          ) : null}
        </section>

        {!notaryFiles.ok || notaryItems.length > 0 ? (
          <section
            id="dossier-notaire"
            aria-labelledby="dossier-notaire-titre"
            className="flex scroll-mt-24 flex-col gap-4"
          >
            <SectionTitle id="dossier-notaire-titre">
              {fr.notaryTransmission.admin.title}
            </SectionTitle>
            {notaryFiles.ok ? (
              <NotaryReview items={notaryItems} />
            ) : (
              <InlineAlert tone="danger" live={false}>
                {t.error}
              </InlineAlert>
            )}
          </section>
        ) : null}

        <section aria-labelledby="pre-analyse" className="flex flex-col gap-4">
          <SectionTitle id="pre-analyse">{t.review.title}</SectionTitle>
          <ReviewPanel
            review={detail.review}
            priceCents={listing.priceCents}
            valueCents={detail.valueCents}
          />
        </section>

        <section aria-labelledby="apercu" className="flex flex-col gap-4">
          <SectionTitle id="apercu">{t.detail.preview}</SectionTitle>
          {/* The photos first: « Photos trompeuses » is a frequent reason (Q44). */}
          <Gallery photos={galleryPhotos(listing)} className="overflow-hidden rounded-lk-md" />
          <div className="flex flex-col gap-4 rounded-lk-md border border-lk-line bg-lk-surface p-5">
            <PriceBlock priceCents={listing.priceCents} surfaceM2={listing.surfaceM2} />
            <KeyFigures items={listingKeyFigures(listing)} />
            <ListingDescription text={listing.description} />
            {/* Written by the assistant from the listing: read by the team as buyers read it. */}
            {listing.summary ? (
              <AssistantNote title={t.detail.summary}>{listing.summary}</AssistantNote>
            ) : null}
            <KeyFactsTable items={listingKeyFacts(listing)} />
            <ListingEnergyScales listing={listing} />
            <RegulatoryMentions listing={listing} className="mt-0" />
          </div>
        </section>

        {revisions && showRevisions ? (
          <section aria-labelledby="modifications" className="flex flex-col gap-3">
            <SectionTitle id="modifications">{fr.listingRevisions.adminTitle}</SectionTitle>
            <p className="text-lk-secondary text-lk-ink-3">{fr.listingRevisions.adminIntro}</p>
            <RevisionHistory result={revisions} />
          </section>
        ) : null}

        <section aria-labelledby="historique" className="flex flex-col gap-3">
          <SectionTitle id="historique">{t.detail.history}</SectionTitle>
          {detail.history.length === 0 ? (
            <p className="text-lk-secondary text-lk-ink-3">{t.detail.historyEmpty}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-lk-line rounded-lk-md border border-lk-line bg-lk-surface">
              {detail.history.map((entry) => (
                <li key={entry.id} className="flex flex-col gap-0.5 px-5 py-3">
                  <p className="text-lk-label font-semibold text-lk-ink">
                    {historyLabel(entry.action)}
                    {entry.actorName ? (
                      <span className="font-normal text-lk-ink-3">
                        {" "}
                        {t.history.by(entry.actorName)}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-lk-caption text-lk-ink-3">{formatDateTime(entry.at, now)}</p>
                  {entry.reason ? (
                    <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                      {t.history.reason(entry.reason)}
                    </p>
                  ) : null}
                  {entry.dpeExemption ? (
                    <p className="text-lk-secondary whitespace-pre-line text-lk-ink-2">
                      {t.history.dpeExemption(entry.dpeExemption)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </ModerationFeedback>
    </AdminPage>
  );
}
