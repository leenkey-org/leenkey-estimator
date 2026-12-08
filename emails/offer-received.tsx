import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { EmailFacts, EmailLayout, emailText, propertyFact } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// An offer received (L2-04a, SPEC-V2 13 and 18), to the seller of the
// listing: the amount, the gap to the asking price, the status of the
// financing in its exact words, a link. Never the PDF, never a contact
// detail of the buyer, never an advice to accept or decline.

const t = fr.emails.offerReceived;
const facts = fr.emails.facts;

export type OfferReceivedEmailProps = {
  firstName: string | null;
  buyerFirstName: string | null;
  property: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « 338 000 € » */
  price: string;
  asking: string | null;
  /** « −12 000 € · −3,4 % », null when the two prices are equal. */
  gap: string | null;
  /** « Justificatif vérifié » */
  financing: string;
  /** « 18/11/2026 à 14:00 » */
  validUntil: string | null;
  offerUrl: string;
  siteUrl: string;
};

export const offerReceivedSubject = (reference: string, price: string) =>
  t.subject(reference, price);

export function OfferReceivedEmail({
  firstName,
  buyerFirstName,
  property,
  propertyLine,
  price,
  asking,
  gap,
  financing,
  validUntil,
  offerUrl,
  siteUrl,
}: OfferReceivedEmailProps) {
  return (
    <EmailLayout
      preview={t.text(buyerFirstName, property)}
      title={t.title}
      siteUrl={siteUrl}
      action={{ href: offerUrl, label: t.action }}
      more={
        <>
          {validUntil ? <Text style={emailText}>{t.validity(validUntil)}</Text> : null}
          <Text style={emailText}>{t.read}</Text>
        </>
      }
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{t.text(buyerFirstName, property)}</Text>
      <EmailFacts
        items={[
          { label: t.offer, value: price, strong: true },
          asking ? { label: t.asking, value: asking } : null,
          asking ? { label: t.gap, value: gap ?? t.noGap } : null,
          propertyFact(propertyLine, property),
          { label: t.financing, value: financing },
          validUntil ? { label: facts.validUntil, value: validUntil, strong: true } : null,
        ]}
      />
    </EmailLayout>
  );
}
