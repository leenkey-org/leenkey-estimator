import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InlineAlert } from "@/components/shared/inline-alert";
import { PriceColumn } from "@/leenkey/listings/components/listing-actions";
import { ListingBody } from "@/leenkey/listings/components/listing-body";
import { CreationHeader } from "@/leenkey/properties/components/creation-header";
import { CreationLoadError } from "@/leenkey/properties/components/creation-page";
import { UpgradePromptSlot } from "@/leenkey/billing/components/upgrade-prompt-slot";
import { propertyUpgradePrompt } from "@/leenkey/billing/upgrade-queries";
import { PublicationDocuments } from "@/leenkey/properties/components/publication-documents";
import { SubmitListing } from "@/leenkey/properties/components/submit-listing";
import { creationStep } from "@/leenkey/properties/creation";
import { getDpeSettings } from "@/leenkey/properties/dpe-rules";
import { propertyForCreation } from "@/leenkey/properties/load";
import { sellerListingPreview } from "@/leenkey/properties/preview";
import { propertyGates } from "@/leenkey/sale-file/requirements";
import { frProperties } from "@/lib/i18n/sections/properties";
import { dpeIssue } from "@/lib/validations/property";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties } as const;

const t = fr.properties;

export const metadata: Metadata = {
  title: t.creation.metaTitle(t.creation.steps.preview),
};

type Props = { params: Promise<{ id: string }> };

// L1-13, step 4 of 4 (SPEC-V2 8.3, docs/DESIGN.md 13 « aperçu = page annonce
// réelle dans un cadre bordé »): the listing as its page will show it, in a
// frame, with the contact buttons inactive; then « Envoyer en validation ».
// Without its price or its description, back to the step that asks for it.
// A listing refused by Leenkey shows the motive of the refusal above it;
// one without its DPE says it before the sending (L1-65), which refuses it.
// The documents the rules of the diagnostics ask before the sending (the
// report of the DPE, or a DDT that holds it: DECISIONS.md 2026-11-27) are
// deposited here, above the listing, with why the whole DDT is worth having
// early; without them listing_submit refuses the sending (LKD01).
export default async function PropertyPreviewPage({ params }: Props) {
  const { id } = await params;
  const property = await propertyForCreation(id);
  const header = (
    <CreationHeader
      step="preview"
      back={{ href: `/vendeur/biens/${id}/prix`, label: t.creation.previousStep }}
      save={false}
    />
  );
  const [preview, settings, prompt, gates] = property
    ? await Promise.all([
        sellerListingPreview(property.id),
        getDpeSettings(),
        // listing_ready (L2-09), shown below only when the listing can be sent.
        propertyUpgradePrompt(property.id, { kind: "submit" }),
        propertyGates(property.id),
      ])
    : [null, null, null, null];
  if (
    !property ||
    !preview?.ok ||
    !settings ||
    !gates?.ok ||
    (preview.data === null && property.listing !== null)
  ) {
    return (
      <>
        {header}
        <CreationLoadError href={`/vendeur/biens/${id}/apercu`} />
      </>
    );
  }
  const step = creationStep(property.characteristics, property.listing);
  if (step !== "apercu" || !preview.data) redirect(`/vendeur/biens/${id}/${step}`);
  const listing = preview.data;
  const dpe = dpeIssue(property.characteristics, settings.rules);
  return (
    <>
      {header}
      <div className="flex flex-1 flex-col">
        <div className="lk-frame flex flex-col gap-1.5 pt-6 md:pt-10">
          <h2 className="text-lk-h2 font-bold text-wide text-lk-ink">{t.preview.title}</h2>
          <p className="max-w-lk-prose text-lk-secondary text-lk-ink-2">{t.preview.lead}</p>
          {property.listing?.status === "rejected" ? (
            <InlineAlert tone="warning" live={false} className="mt-3 max-w-lk-prose">
              <span className="block font-semibold">{t.preview.rejected}</span>
              {property.listing.rejectionReason ? (
                <span className="block whitespace-pre-line">
                  {property.listing.rejectionReason}
                </span>
              ) : null}
              <span className="block">{t.preview.rejectedNext}</span>
            </InlineAlert>
          ) : null}
          {dpe ? (
            <InlineAlert
              tone="warning"
              live={false}
              className="mt-3 max-w-lk-prose"
              action={
                <Link
                  href={`/vendeur/biens/${id}/caracteristiques`}
                  className="font-semibold underline underline-offset-2 hover:no-underline"
                >
                  {t.preview.fixDpe}
                </Link>
              }
            >
              {t.preview.errors.dpe[dpe]}
            </InlineAlert>
          ) : null}
          <div className="mt-3 empty:hidden">
            <PublicationDocuments propertyId={property.id} gates={gates.data} />
          </div>
        </div>
        <div className="mx-auto mt-5 w-full max-w-lk-frame md:lk-gutter">
          <ListingBody
            listing={listing}
            level={3}
            // No action bar here: the price under the facts line on a phone.
            inlinePrice
            aside={<PriceColumn listing={listing} links={null} />}
            className="border-y border-lk-line bg-lk-surface pb-6 md:overflow-hidden md:rounded-lk-md md:border lg:px-8 lg:pb-8"
          />
        </div>
        {/* listing_ready (L2-09, SPEC 11 bis): after the listing, never in place of its button;
            only when it is complete (a DPE or a document missing refuses the sending) and not to correct. */}
        {!dpe && gates.data.publication.length === 0 && property.listing?.status !== "rejected" ? (
          <div className="lk-frame w-full pt-5 empty:hidden">
            <UpgradePromptSlot prompt={prompt} className="max-w-lk-prose" />
          </div>
        ) : null}
        <SubmitListing propertyId={property.id} />
      </div>
    </>
  );
}
