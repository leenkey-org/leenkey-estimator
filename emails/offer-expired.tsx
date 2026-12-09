import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { EmailFacts, EmailLayout, emailText, propertyFact } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// An offer past its validity (L2-04b, SPEC-V2 13 and 18), to its buyer or to
// the seller of the listing. No legal conclusion.

const t = fr.emails.offerExpired;
const facts = fr.emails.facts;

export type OfferExpiredEmailProps = {
  firstName: string | null;
  /** The seller of the listing reads it; otherwise the buyer of the offer. */
  seller: boolean;
  property: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « 338 000 € » */
  price: string;
  /** « 18/11/2026 à 14:00 » */
  expiredAt: string | null;
  offerUrl: string;
  siteUrl: string;
};

export const offerExpiredSubject = (reference: string) => t.subject(reference);

export function OfferExpiredEmail({
  firstName,
  seller,
  property,
  propertyLine,
  price,
  expiredAt,
  offerUrl,
  siteUrl,
}: OfferExpiredEmailProps) {
  const text = seller
    ? t.sellerText(price, property, expiredAt)
    : t.buyerText(price, property, expiredAt);
  return (
    <EmailLayout
      preview={text}
      title={t.title}
      siteUrl={siteUrl}
      action={{ href: offerUrl, label: seller ? t.sellerAction : t.buyerAction }}
      why={seller ? t.sellerWhy : t.buyerWhy}
      more={<Text style={emailText}>{seller ? t.sellerNext : t.buyerNext}</Text>}
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{text}</Text>
      <EmailFacts
        items={[
          { label: seller ? facts.offer : facts.yourOffer, value: price, strong: true },
          propertyFact(propertyLine, property),
          expiredAt ? { label: facts.expiredAt, value: expiredAt } : null,
        ]}
      />
    </EmailLayout>
  );
}
