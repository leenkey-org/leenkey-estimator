import { frEmails } from "@/lib/i18n/sections/emails";
import { EmailFacts } from "./email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const facts = frEmails.facts;

// The key facts of a visit (« Refonte des e-mails », avenant n° 2): its date
// first, large, then the property, the exact address (the buyer of a
// confirmed visit only, SPEC-V2 14) or the first name of the buyer (the
// seller). Never a contact detail of the other party.

export function VisitFacts({
  date,
  dateLabel = facts.visitDate,
  property,
  address = null,
  buyer = null,
}: {
  /** « samedi 21 novembre à 10 h 30 » */
  date: string;
  dateLabel?: string;
  property: string | null;
  address?: string | null;
  buyer?: string | null;
}) {
  return (
    <EmailFacts
      items={[
        { label: dateLabel, value: date, strong: true },
        property ? { label: facts.property, value: property } : null,
        address ? { label: facts.address, value: address } : null,
        buyer ? { label: facts.buyer, value: buyer } : null,
      ]}
    />
  );
}
