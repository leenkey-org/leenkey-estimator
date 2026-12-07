import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/shared/button";
import { InfoNote } from "@/components/shared/info-note";
import { KeyFactsTable } from "@/components/shared/key-facts-table";
import { KeyFigures } from "@/components/shared/key-figures";
import { editableOnceSent } from "@/leenkey/properties/creation";
import { SavedNotice } from "@/components/shared/saved-notice";
import { SheetSection } from "@/leenkey/properties/components/sheet-section";
import { propertyForSheet } from "@/leenkey/properties/load";
import { editHref, propertyName, sellerFacts, sheetFigures } from "@/leenkey/properties/sheet";
import { canValue, valuationHref } from "@/leenkey/properties/valuation";
import { formatDate, formatPrice } from "@/lib/format";
import { frLegal } from "@/lib/i18n/sections/legal";
import { frProperties } from "@/lib/i18n/sections/properties";
import { frSellerSpace } from "@/lib/i18n/sections/sellerSpace";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { legal: frLegal, properties: frProperties, sellerSpace: frSellerSpace } as const;

const t = fr.properties.sheet;
const edits = fr.properties.edit;
const v = t.valuation;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modifie?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const property = await propertyForSheet((await params).id);
  const name = property ? propertyName(property) : fr.properties.creation.title;
  return { title: fr.sellerSpace.sale.metaTitle(fr.sellerSpace.sale.sections.infos, name) };
}

// L1-14, tab Infos, « Informations du bien » of « Ma vente » (/infos since
// DECISIONS.md 2026-12-08; the page of the property is its dashboard): its
// key figures and its reference (at the top of the page of the property
// before), the private address and the characteristics. A draft or a
// rejected listing changes through the steps of the creation; once sent,
// its characteristics change from here (L1-14b), its address no longer.
export default async function PropertyInfosPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const property = await propertyForSheet(id);
  if (!property) return null;
  const status = property.listingStatus;
  const facts = sellerFacts(property);
  const figures = sheetFigures(property);
  const edit = (href: string | null, label: string) =>
    href ? (
      <Button asChild variant="ghost" size="sm">
        <Link href={href} aria-label={label}>
          {t.infos.edit}
        </Link>
      </Button>
    ) : null;
  return (
    <div className="flex flex-col gap-8">
      {query.modifie === "1" && editableOnceSent(status) ? (
        <SavedNotice text={edits.saved[status]} />
      ) : null}
      <div className="flex flex-col gap-3">
        <h2 className="text-lk-h2 font-bold text-wide text-lk-ink">
          {fr.sellerSpace.sale.sections.infos}
        </h2>
        {property.listing ? (
          <p className="text-lk-secondary text-lk-ink-3">
            {t.reference(property.listing.reference)}
          </p>
        ) : null}
        {figures.length > 0 ? <KeyFigures items={figures} /> : null}
      </div>
      <SheetSection
        id="adresse"
        title={t.infos.address}
        action={edit(editHref(property, "address"), t.infos.editAddress)}
      >
        <p className="text-lk-body text-lk-ink">
          {property.address.line}
          <br />
          {property.address.postalCode} {property.address.city}
        </p>
        <InfoNote>
          <p>{t.infos.addressNote}</p>
          {/* While the rest changes; suspended or sold, nothing does. */}
          {editableOnceSent(status) ? (
            <p>
              {edits.addressLocked}{" "}
              <a
                href={`mailto:${fr.legal.contactEmail}`}
                className="font-semibold underline underline-offset-2"
              >
                {fr.legal.contactEmail}
              </a>
              .
            </p>
          ) : null}
        </InfoNote>
      </SheetSection>
      <SheetSection
        id="caracteristiques"
        title={t.infos.characteristics}
        action={edit(editHref(property, "characteristics"), t.infos.editCharacteristics)}
      >
        {facts ? (
          <KeyFactsTable items={facts} />
        ) : (
          <p className="text-lk-body text-lk-ink-2">{fr.properties.list.untitled}</p>
        )}
      </SheetSection>
      {/* « Mon avis de valeur » (DECISIONS.md 2026-12-02): the analysis of the
          property, made again by the estimator from what is entered here. */}
      <SheetSection id="valorisation" title={v.title}>
        {property.estimation ? (
          <div className="flex flex-col gap-1 rounded-lk-xl border border-lk-line bg-lk-surface p-4 md:p-5">
            <p className="text-lk-caption text-lk-ink-3">
              {v.made(property.estimation.madeAt ? formatDate(property.estimation.madeAt) : null)}
            </p>
            <p className="text-lk-h3 font-semibold text-lk-ink tabular">
              {formatPrice(property.estimation.valueCents)}
            </p>
            {property.estimation.lowCents !== null && property.estimation.highCents !== null ? (
              <p className="text-lk-secondary text-lk-ink-2 tabular">
                {v.range(
                  formatPrice(property.estimation.lowCents),
                  formatPrice(property.estimation.highCents),
                )}
              </p>
            ) : null}
          </div>
        ) : null}
        {canValue(status) ? (
          <>
            <p className="text-lk-secondary text-lk-ink-2">
              {property.estimation ? v.again : v.none}
            </p>
            <div>
              <Button asChild variant="secondary" size="sm">
                <Link href={valuationHref(property.id)}>{v.action}</Link>
              </Button>
            </div>
          </>
        ) : null}
      </SheetSection>
    </div>
  );
}
