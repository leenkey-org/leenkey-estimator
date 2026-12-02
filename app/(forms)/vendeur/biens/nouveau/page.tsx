import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AddressStep } from "@/leenkey/properties/components/address-step";
import { CreationHeader } from "@/leenkey/properties/components/creation-header";
import { CreationBody } from "@/leenkey/properties/components/creation-page";
import { InfoNote } from "@/components/shared/info-note";
import { EstimationClaim } from "@/leenkey/properties/components/estimation-claim";
import { KeptEstimation } from "@/leenkey/properties/components/kept-estimation";
import { estimationStart, unusedEstimation } from "@/leenkey/properties/estimation";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { formatDate } from "@/lib/format";
import { frProperties } from "@/lib/i18n/sections/properties";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties } as const;

const t = fr.properties.creation;

export const metadata: Metadata = { title: t.metaTitle(t.steps.address) };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const estimationParam = z.string().uuid();
const addressParam = z.string().trim().min(3).max(200);

// L1-11, step 1 of 4: the address of a new property (SPEC-V2 section 8.3).
// The property is saved as a draft with « Continuer » or « Enregistrer ».
// L1-13b: ?estimation= starts it from an analysis of value of the seller,
// its address searched again and its characteristics taken over.
// ?adresse=: the address typed in the tab « Vendre » of the home page
// (DECISIONS 2026-10-26), searched at once in the same way.
// Without either (DECISIONS.md 2026-12-02): an analysis made in this browser
// before the account is taken over (KeptEstimation), and the latest analysis
// of the seller that no property was made from is offered.
export default async function NewPropertyPage({ searchParams }: Props) {
  const params = await searchParams;
  const parsed = estimationParam.safeParse(params.estimation);
  const typed = addressParam.safeParse(params.adresse);
  const estimationId = parsed.success ? parsed.data : null;
  const start = estimationId ? await estimationStart(estimationId) : null;
  if (start?.state === "resume") redirect(start.href);
  const fromEstimation = start?.state === "new" ? start : null;
  const plain = !estimationId && !typed.success;
  const unused = plain ? await unusedEstimation() : null;
  return (
    <>
      <CreationHeader step="address" back={{ href: "/vendeur", label: t.leave }} />
      <CreationBody>
        {estimationId && start?.state === "claim" ? (
          <EstimationClaim estimationId={estimationId} />
        ) : null}
        {plain ? <KeptEstimation /> : null}
        {unused ? (
          <InfoNote className="mb-5">
            <p>{fr.properties.unusedEstimation.text(formatDate(unused.madeAt), unused.address)}</p>
            <p>
              <Link
                href={`${ROUTES.newProperty}?estimation=${unused.id}`}
                className="font-semibold underline underline-offset-2 hover:no-underline"
              >
                {fr.properties.unusedEstimation.action}
              </Link>
            </p>
          </InfoNote>
        ) : null}
        <AddressStep
          // Taken over once the analysis is attached: the field starts again.
          key={fromEstimation ? "estimation" : "new"}
          estimationId={fromEstimation && estimationId ? estimationId : undefined}
          initialText={
            fromEstimation?.address ?? (!estimationId && typed.success ? typed.data : undefined)
          }
          note={
            fromEstimation
              ? fr.properties.fromEstimation(formatDate(fromEstimation.madeAt))
              : undefined
          }
        />
      </CreationBody>
    </>
  );
}
