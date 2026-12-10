import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssistantNote } from "@/components/shared/assistant-note";
import { FacadeRoot } from "@/components/shared/facade-root";
import { SiteFooter } from "@/components/shared/site-footer";
import { getProfile } from "@/core/auth/session";
import { AssistantAskLink } from "@/leenkey/ai/components/assistant-ask-link";
import { FavoriteButton } from "@/leenkey/favorites/components/favorite-button";
import { favoriteState } from "@/leenkey/favorites/queries";
import { BackLink } from "@/leenkey/listings/components/back-link";
import { ActionBar, PriceColumn } from "@/leenkey/listings/components/listing-actions";
import { ListingBody } from "@/leenkey/listings/components/listing-body";
import { ShareButton } from "@/leenkey/listings/components/share-button";
import { ListingBreadcrumb } from "@/leenkey/listings/components/listing-breadcrumb";
import { ListingMap } from "@/leenkey/listings/components/listing-map";
import { ListingViewTracker } from "@/leenkey/listings/components/listing-view-tracker";
import {
  buyerSignUpHref,
  communeSearchHref,
  contactLinks,
  listingJsonLd,
  listingMetaDescription,
  listingMetaTitle,
  listingPlace,
  listingSummary,
  serializeJsonLd,
} from "@/leenkey/listings/presentation";
import { getPublicListing } from "@/leenkey/listings/queries";
import { SiteTopNav } from "@/leenkey/navigation/components/site-top-nav";
import { PublicDocumentFacts } from "@/leenkey/sale-file/components/document-analysis";
import { publicDocumentFacts } from "@/leenkey/sale-file/public-facts";
import { frListing } from "@/lib/i18n/sections/listing";
import { absoluteUrl } from "@/lib/site";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { listing: frListing } as const;

// L1-17: public listing page (SPEC-V2 8.5, docs/DESIGN.md 12.7, 12.8), in
// the way of Airbnb since L1-60 (ListingBody): « Partager » and
// « Ajouter aux favoris » beside the title, over the photo on a phone.
// Published listings only: any other status, or an unknown address, is a 404.
// Photos (L1-12): the gallery, facade.svg without them. Map of the area
// (L1-16): Google Maps when it nears the screen (L1-63), a circle of 400 m
// around the public location. Not yet here: assistant summary (L2-05), offer (L2),
// documents (L3). Favourite
// (L1-18): over the mobile gallery, next to the desktop price. Contact and
// visit (L1-21): the first message to the seller, after the sign-up without
// a session. Navigation
// (L1-10): TopNav from 768 px only; on mobile the gallery and the action bar
// stay alone, without bottom tabs. SiteFooter at the end (L1-36), with room
// below it for the fixed action bar.

type Props = { params: Promise<{ slug: string }> };

const t = fr.listing;

async function loadListing(slug: string) {
  const result = await getPublicListing(slug);
  // The error boundary of the site (app/error.tsx) shows « Ça n'a pas fonctionné » (500).
  if (!result.ok) throw new Error("The listing could not be read.");
  return result.data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const listing = await loadListing((await params).slug);
  if (!listing)
    return { title: t.notFound.metaTitle, alternates: { canonical: null }, openGraph: null };
  const title = listingMetaTitle(listing);
  const description = listingMetaDescription(listing.description);
  const url = absoluteUrl(`/annonce/${listing.slug}`);
  const image = absoluteUrl(`/api/og/${listing.slug}`);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: "Leenkey",
      locale: "fr_FR",
      images: [{ url: image, width: 1200, height: 630, alt: listingSummary(listing) }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ListingPage({ params }: Props) {
  const listing = await loadListing((await params).slug);
  if (!listing) notFound();

  const signUpHref = buyerSignUpHref(listing.slug);
  // Before the read: a heart changed since then wins (favorite-store.ts).
  const checkedAt = Date.now();
  const [favorite, profile, documentFacts] = await Promise.all([
    favoriteState(listing.id),
    getProfile(),
    // What the seller chose to show from the documents of the sale file (L3-05).
    publicDocumentFacts(listing.id),
  ]);
  const links = contactLinks(listing, profile !== null);
  const heart = (variant: "white-float" | "text") => (
    <FavoriteButton
      listingId={listing.id}
      favorite={favorite}
      checkedAt={checkedAt}
      signUpHref={signUpHref}
      variant={variant}
    />
  );
  const url = absoluteUrl(`/annonce/${listing.slug}`);
  const share = (variant: "text" | "float") => (
    <ShareButton url={url} title={listing.title} variant={variant} />
  );
  const jsonLd = listingJsonLd(listing, url, absoluteUrl(`/api/og/${listing.slug}`));
  // Two factual sentences written by the assistant (L2-05): none while a new
  // one is being written after a change of the listing.
  const summary = listing.summary ? (
    <AssistantNote title={fr.listing.assistantNote.title}>{listing.summary}</AssistantNote>
  ) : null;
  // The assistant of the buyer about this listing (L2-06), for an account that buys.
  const ask = profile?.roles.includes("buyer") ? <AssistantAskLink listingId={listing.id} /> : null;
  const note =
    summary || ask ? (
      <div className="flex flex-col gap-2">
        {summary}
        {ask}
      </div>
    ) : null;

  return (
    <FacadeRoot className="min-h-screen bg-lk-surface">
      <SiteTopNav />
      <main className="mx-auto w-full max-w-lk-frame pb-10 lg:lk-gutter lg:pb-16">
        <div className="hidden items-center gap-6 pt-5 pb-3 lg:flex">
          <BackLink variant="text" />
          <ListingBreadcrumb
            city={listing.city}
            cityHref={communeSearchHref(listing.city)}
            title={listing.title}
            className="min-w-0"
          />
        </div>
        <ListingBody
          listing={listing}
          // Beside the title from 1024 px, over the photo below (L1-60, as Airbnb).
          actions={
            <>
              {share("text")}
              {heart("text")}
            </>
          }
          galleryTopLeft={<BackLink />}
          galleryTopRight={
            <div className="flex gap-2.5">
              {share("float")}
              {heart("white-float")}
            </div>
          }
          aside={<PriceColumn listing={listing} links={links} note={note} />}
          documentFacts={<PublicDocumentFacts groups={documentFacts} />}
          note={note}
          map={
            listing.location ? (
              <ListingMap
                // Public key, restricted to the domain of the site.
                apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || null}
                position={listing.location}
                place={listingPlace(listing).place}
              />
            ) : null
          }
        />
      </main>
      <SiteFooter className="pb-24 lg:pb-0" />

      <ActionBar links={links} priceCents={listing.priceCents} surfaceM2={listing.surfaceM2} />
      <ListingViewTracker listingId={listing.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
    </FacadeRoot>
  );
}
