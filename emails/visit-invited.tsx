import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { EmailFacts, EmailLayout, propertyFact, emailText } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// An invitation to visit (L3-02, SPEC-V2 14 and 18), to the buyer the seller
// invites: the link to book a slot, and until when it is valid. Never the
// address, never a contact detail of the seller.

const t = fr.emails.visit;
const facts = fr.emails.facts;

export type VisitInvitedEmailProps = {
  firstName: string | null;
  sellerFirstName: string | null;
  /** The title of the listing; null when it cannot go in an email. */
  property: string | null;
  /** The town, when the title does not carry it already. */
  city: string | null;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « samedi 21 novembre à 10 h 30 » */
  validUntil: string | null;
  bookingUrl: string;
  siteUrl: string;
};

export const visitInvitedSubject = (city: string | null) => t.invited.subject(city);

export function VisitInvitedEmail({
  firstName,
  sellerFirstName,
  property,
  city,
  propertyLine,
  validUntil,
  bookingUrl,
  siteUrl,
}: VisitInvitedEmailProps) {
  const text = t.invited.text(sellerFirstName, t.property(property, false), city);
  return (
    <EmailLayout
      preview={text}
      title={t.invited.title}
      siteUrl={siteUrl}
      action={{ href: bookingUrl, label: t.invited.action }}
      why={t.buyerWhy}
      more={
        validUntil ? <Text style={emailText}>{t.invited.validity(validUntil)}</Text> : undefined
      }
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{text}</Text>
      <EmailFacts
        items={[
          // The line says the town: the title of the listing under it.
          propertyLine
            ? propertyFact(propertyLine, property)
            : property || city
              ? {
                  label: facts.property,
                  value: [property, city].filter(Boolean).join(" · "),
                }
              : null,
          validUntil ? { label: facts.validUntil, value: validUntil, strong: true } : null,
        ]}
      />
      <Text style={emailText}>{t.invited.next}</Text>
    </EmailLayout>
  );
}
