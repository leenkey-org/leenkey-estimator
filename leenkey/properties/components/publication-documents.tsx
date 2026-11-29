import Link from "next/link";
import { InfoNote } from "@/components/shared/info-note";
import { DdtUploadForm } from "@/leenkey/sale-file/components/ddt-controls";
import { UploadForm } from "@/leenkey/sale-file/components/upload-form";
import type { SaleFileGates } from "@/leenkey/sale-file/requirements";
import { DDT_TYPE, EXEMPTIBLE_DOCUMENTS } from "@/lib/config/documents";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import { DEPOSIT_ANCHOR } from "../deposit-anchor";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties, saleFile: frSaleFile } as const;

const t = fr.properties.preview.document;

/**
 * The documents the rules ask before the sending (Cédric, DECISIONS.md
 * 2026-11-27: « DPE dès la mise en ligne ou DDT si effectué »), deposited
 * here, on the preview (step 4), without leaving it: the report alone, or
 * the DDT at once with what it holds; and why the whole DDT is worth having
 * early. Nothing to deposit and no DDT yet: the advice alone, with the way
 * to the tab « Documents ». A DDT filed: nothing.
 */
export function PublicationDocuments({
  propertyId,
  gates,
}: {
  propertyId: string;
  gates: SaleFileGates;
}) {
  const missing = gates.publication;
  if (missing.length === 0) {
    if (gates.hasDdt) return null;
    return (
      <InfoNote title={t.whyTitle} className="max-w-lk-prose">
        <p>{t.ddtLater}</p>
        <Link
          href={`/vendeur/biens/${propertyId}/documents`}
          className="self-start font-semibold underline underline-offset-2 hover:no-underline"
        >
          {t.ddtLaterAction}
        </Link>
      </InfoNote>
    );
  }
  const names = missing.map((type) => fr.saleFile.types[type]).join(", ");
  // The DDT may hold what is missing: offered beside the report, unless one is there.
  const ddtHelps =
    !gates.hasDdt &&
    gates.coverable.length > 0 &&
    missing.some((type) => gates.coverable.includes(type));
  return (
    <section
      id={DEPOSIT_ANCHOR}
      aria-labelledby={`${DEPOSIT_ANCHOR}-title`}
      className="flex max-w-lk-prose scroll-mt-24 flex-col gap-4 rounded-lk-xl border border-lk-line bg-lk-surface p-4 md:p-5"
    >
      <div className="flex flex-col gap-1.5">
        <h3 id={`${DEPOSIT_ANCHOR}-title`} className="text-lk-body font-semibold text-lk-ink">
          {t.title}
        </h3>
        <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.intro(names)}</p>
        {missing.some((type) => EXEMPTIBLE_DOCUMENTS.includes(type)) ? (
          <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.notConcerned}</p>
        ) : null}
      </div>
      <UploadForm
        propertyId={propertyId}
        types={missing.filter((type) => type !== DDT_TYPE)}
        heading={t.uploadTitle}
      />
      {ddtHelps ? (
        <div className="flex flex-col gap-3 border-t border-lk-line pt-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-lk-body font-semibold text-lk-ink">{t.ddtTitle}</h3>
            <p className="text-lk-secondary text-pretty text-lk-ink-2">{t.ddtIntro}</p>
          </div>
          <DdtUploadForm
            propertyId={propertyId}
            diagnostics={gates.coverable}
            ticked={gates.coverable}
          />
        </div>
      ) : null}
      <InfoNote title={t.whyTitle}>
        <p>{t.why}</p>
      </InfoNote>
    </section>
  );
}
