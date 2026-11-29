"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/shared/button";
import { FormActionBar } from "@/components/shared/form-action-bar";
import { InlineAlert } from "@/components/shared/inline-alert";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { submitListing, type SubmitListingResult } from "../listing-actions";
import { DEPOSIT_ANCHOR } from "../deposit-anchor";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties, saleFile: frSaleFile } as const;

const t = fr.properties.preview;
const common = fr.properties.creation;

type Failure = Extract<SubmitListingResult, { ok: false }> | { error: "network" };

/** The message of a refusal, and the step that completes the listing. */
type Refusal = {
  text: string;
  href: string | null;
  action?: string;
  /** The page is read again (a document removed meanwhile: the deposit shows again). */
  refresh?: boolean;
};

function failure(refusal: Failure, propertyId: string): Refusal {
  const step = (name: string) => `/vendeur/biens/${propertyId}/${name}`;
  if (refusal.error === "dpe" && "issue" in refusal) {
    return { text: t.errors.dpe[refusal.issue], href: step("caracteristiques"), action: t.fixDpe };
  }
  // The diagnostics the rules ask before the sending (DECISIONS.md
  // 2026-11-27): deposited on this page, above.
  if (refusal.error === "diagnostics" && "missing" in refusal) {
    const names = refusal.missing.map((type) => fr.saleFile.types[type]).join(", ");
    return {
      text: names ? t.errors.diagnostics(names) : t.errors.diagnosticsAny,
      href: `${step("apercu")}#${DEPOSIT_ANCHOR}`,
      action: t.fixDocument,
      refresh: true,
    };
  }
  switch (refusal.error) {
    case "auth":
      return { text: common.signedOut, href: null };
    case "characteristics":
      return { text: t.errors.characteristics, href: step("caracteristiques") };
    case "listing":
      return { text: t.errors.listing, href: step("prix") };
    case "invalid":
    case "not_found":
      return { text: t.errors.notFound, href: "/vendeur" };
    default:
      return { text: t.errors.unavailable, href: null };
  }
}

/**
 * « Précédent » and « Envoyer en validation » under the preview (step 4,
 * SPEC-V2 8.3). Sent, the listing waits for the review of Leenkey (pending):
 * the end screen tells the seller what comes next.
 */
export function SubmitListing({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const [sending, startSending] = useTransition();
  const [error, setError] = useState<Refusal | null>(null);
  // One sending at a time: a second click would only race the first.
  const submitting = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);

  // A refusal is said where the seller looks: above the sticky bar of the
  // buttons on a phone, focused for a screen reader. The page is read again
  // outside the sending, so that the button is not left busy meanwhile.
  useEffect(() => {
    if (!error) return;
    alertRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    alertRef.current?.focus({ preventScroll: true });
    if (error.refresh) router.refresh();
  }, [error, router]);

  function send() {
    if (submitting.current) return;
    submitting.current = true;
    setError(null);
    startSending(async () => {
      let result: SubmitListingResult | null = null;
      try {
        result = await submitListing({ propertyId });
      } catch (caught) {
        console.error("[properties] listing submit failed", caught);
      }
      if (!result?.ok) {
        submitting.current = false;
        setError(failure(result ?? { error: "network" }, propertyId));
        return;
      }
      // In the transition: the button stays busy until the end screen shows.
      startSending(() => router.push(`/vendeur/biens/${propertyId}/envoye`));
    });
  }

  return (
    <div className="lk-frame flex flex-1 flex-col gap-4 pt-5 md:pb-16">
      {error ? (
        <div
          ref={alertRef}
          tabIndex={-1}
          className="scroll-mb-36 outline-none md:max-w-lk-form md:self-end"
        >
          <InlineAlert
            tone="danger"
            action={
              error.href ? (
                <Link
                  href={error.href}
                  className="font-semibold underline underline-offset-2 hover:no-underline"
                >
                  {error.action ?? (error.href === "/vendeur" ? common.leave : t.fix)}
                </Link>
              ) : undefined
            }
          >
            {error.text}
          </InlineAlert>
        </div>
      ) : null}
      <FormActionBar className="md:mt-2 md:w-full md:max-w-lk-form md:self-end">
        {sending ? (
          <Button variant="secondary" disabled>
            {common.previous}
          </Button>
        ) : (
          <Button asChild variant="secondary">
            <Link href={`/vendeur/biens/${propertyId}/prix`}>{common.previous}</Link>
          </Button>
        )}
        <Button type="button" loading={sending} onClick={send}>
          {t.submit}
        </Button>
      </FormActionBar>
    </div>
  );
}
