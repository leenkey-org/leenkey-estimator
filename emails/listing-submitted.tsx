import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { EmailFacts, EmailLayout, emailText, propertyFact } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// Emails of a listing sent for review (SPEC-V2 section 18, L1-13): « Annonce
// reçue » to the seller (leenkey/properties/listing-emails.ts), « Annonce à
// valider » to Leenkey (an internal notification, ADMIN_NOTIFICATION_EMAIL),
// sent by the cron of the notifications (leenkey/notifications/email-catalog.ts).

const t = fr.emails;
const facts = fr.emails.facts;

export function listingReceivedSubject(reference: string): string {
  return t.listingReceived.subject(reference);
}

export function listingToReviewSubject(reference: string): string {
  return t.listingToReview.subject(reference);
}

export type ListingReceivedEmailProps = {
  firstName: string | null;
  title: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « LK-0009 », under the line of the property. */
  reference?: string | null;
  /** Seller area, where the listing is followed. */
  sellerUrl: string;
  siteUrl: string;
};

export function ListingReceivedEmail({
  firstName,
  title,
  propertyLine,
  reference,
  sellerUrl,
  siteUrl,
}: ListingReceivedEmailProps) {
  const copy = t.listingReceived;
  return (
    <EmailLayout
      preview={copy.text(title)}
      title={copy.title}
      siteUrl={siteUrl}
      action={{ href: sellerUrl, label: copy.action }}
    >
      <Text style={emailText}>{t.greeting(firstName)}</Text>
      <Text style={emailText}>{copy.text(title)}</Text>
      {propertyLine ? <EmailFacts items={[propertyFact(propertyLine, reference)]} /> : null}
      <Text style={emailText}>{copy.next}</Text>
    </EmailLayout>
  );
}

export type ListingToReviewEmailProps = {
  title: string;
  reference: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « Savigny-sur-Orge (91600) ». */
  place: string;
  /** « 239 000 € ». */
  price: string;
  sellerName: string | null;
  /** Page of the listing in the back office. */
  adminUrl: string;
  siteUrl: string;
};

export function ListingToReviewEmail({
  title,
  reference,
  propertyLine,
  place,
  price,
  sellerName,
  adminUrl,
  siteUrl,
}: ListingToReviewEmailProps) {
  const copy = t.listingToReview;
  return (
    <EmailLayout
      internal
      preview={copy.text(title)}
      title={copy.title}
      siteUrl={siteUrl}
      action={{ href: adminUrl, label: copy.action }}
      more={<Text style={emailText}>{copy.deadline}</Text>}
    >
      <Text style={emailText}>{copy.text(title)}</Text>
      <EmailFacts
        items={[
          propertyLine
            ? propertyFact(propertyLine, reference)
            : { label: facts.listing, value: reference },
          place ? { label: facts.place, value: place } : null,
          price ? { label: facts.price, value: price, strong: true } : null,
          sellerName ? { label: facts.seller, value: sellerName } : null,
        ]}
      />
    </EmailLayout>
  );
}
