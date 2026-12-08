import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FacadeRoot } from "@/components/shared/facade-root";
import { SiteFooter } from "@/components/shared/site-footer";
import { getUser, requireProfile } from "@/core/auth/session";
import { estimatorAnswersFromProperty } from "@/leenkey/estimator/from-property";
import { LeenkeyWizard } from "@/leenkey/estimator/Wizard";
import { SiteMobileHeader } from "@/leenkey/navigation/components/site-mobile-header";
import { SiteTopNav } from "@/leenkey/navigation/components/site-top-nav";
import { propertyForSheet } from "@/leenkey/properties/load";
import { propertyName, sheetHref } from "@/leenkey/properties/sheet";
import { canValue, valuationBackHref } from "@/leenkey/properties/valuation";
import { frProperties } from "@/lib/i18n/sections/properties";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { properties: frProperties } as const;

const t = fr.properties.sheet.valuation;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const property = await propertyForSheet((await params).id);
  return {
    title: t.metaTitle(property ? propertyName(property) : fr.properties.creation.title),
    robots: { index: false },
  };
}

// « Valoriser ce bien » (DECISIONS.md 2026-12-02, avenant n° 2): the wizard
// of the estimator (/estimer, same header, same engine, same figures),
// started from what the seller already entered for the property and from
// their contact, nothing typed twice; its analysis is attached to the
// property and its result leads back to its page. The seller's own property
// only (a 404 otherwise); a suspended or sold one goes back to its page.
export default async function PropertyValuationPage({ params }: Props) {
  const [{ id }, profile] = await Promise.all([params, requireProfile()]);
  const property = await propertyForSheet(id);
  if (!property || !canValue(property.listingStatus)) redirect(sheetHref(id, "infos"));
  const user = await getUser();
  const answers = estimatorAnswersFromProperty(property, {
    firstName: profile.firstName,
    lastName: profile.lastName ?? null,
    email: user?.email ?? null,
    phone: null,
  });
  return (
    <FacadeRoot className="flex min-h-dvh flex-col bg-lk-surface">
      <div className="sticky top-0 z-40">
        <SiteTopNav />
        <SiteMobileHeader />
      </div>
      <LeenkeyWizard
        property={{
          id: property.id,
          href: valuationBackHref(property.id),
          answers,
          texts: t.result,
        }}
      />
      <SiteFooter className="mt-auto" />
    </FacadeRoot>
  );
}
