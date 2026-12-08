import { Link, Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frLegal } from "@/lib/i18n/sections/legal";
import {
  EmailFacts,
  EmailLayout,
  EmailList,
  emailLink,
  emailSmallText,
  emailText,
  propertyFact,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, legal: frLegal } as const;

// The confirmation of a refund, to the seller (Cédric, 2026-11-26;
// DECISIONS.md): the amount refunded, the plan, what the seller keeps, and
// the credit note of the refund, attached, or a link to it when its PDF
// could not be fetched. Sent by leenkey/billing/refund-emails.ts once the
// credit note is recorded, once per credit note.

const t = fr.emails.planRefunded;

export type PlanRefundedEmailProps = {
  firstName: string | null;
  planName: string;
  /** « LK-0001 », or the town of a property without a listing yet; may be empty. */
  property: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « 990 € », the amount of this refund. */
  amount: string;
  /** « 26 novembre 2026 », when Stripe issued the credit note. */
  issuedOn: string;
  /** « 20 novembre 2026 », when the refund follows a withdrawal. */
  withdrawnOn: string | null;
  creditNoteNumber: string;
  /** The credit note is attached to the email; otherwise `documentsUrl` leads to it. */
  creditNoteAttached: boolean;
  /** « Mes factures et paiements » of the seller. */
  documentsUrl: string;
  siteUrl: string;
};

export const planRefundedSubject = (planName: string, property: string) =>
  t.subject(planName, property);

export function PlanRefundedEmail({
  firstName,
  planName,
  property,
  propertyLine,
  amount,
  issuedOn,
  withdrawnOn,
  creditNoteNumber,
  creditNoteAttached,
  documentsUrl,
  siteUrl,
}: PlanRefundedEmailProps) {
  const facts = fr.emails.facts;
  return (
    <EmailLayout
      preview={t.text(amount, planName, property)}
      title={t.title}
      siteUrl={siteUrl}
      action={{ href: documentsUrl, label: t.action }}
      more={
        <>
          {creditNoteAttached ? (
            <Text style={emailText}>{t.creditNoteAttached(creditNoteNumber, issuedOn)}</Text>
          ) : (
            <Text style={emailText}>
              {t.creditNoteLink(creditNoteNumber, issuedOn)}{" "}
              <Link href={documentsUrl} style={emailLink}>
                {t.creditNoteLinkLabel}
              </Link>
              .
            </Text>
          )}
          <EmailList title={t.keepsTitle} items={fr.emails.kept} />
          <Text style={emailText}>{t.keepsNote}</Text>
        </>
      }
      details={{
        title: fr.emails.details.more,
        content: (
          <>
            {withdrawnOn ? <Text style={emailSmallText}>{t.withdrawal(withdrawnOn)}</Text> : null}
            <Text style={emailSmallText}>{t.bank}</Text>
            <Text style={emailSmallText}>{fr.emails.planActivated.vat}</Text>
            <Text style={emailSmallText}>{t.contact(fr.legal.contactEmail)}</Text>
          </>
        ),
      }}
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{t.text(amount, planName, property)}</Text>
      <EmailFacts
        items={[
          { label: facts.refunded, value: amount, strong: true },
          { label: facts.plan, value: planName },
          propertyFact(propertyLine, property),
          {
            label: facts.creditNote,
            value: creditNoteNumber,
            note: facts.issuedOn(issuedOn),
          },
        ]}
      />
    </EmailLayout>
  );
}
