import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import {
  EmailFacts,
  EmailLayout,
  EmailList,
  emailText,
  propertyFact,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// For the team (SPEC-V2 section 18, case.created, L1-26): a plan was paid,
// its case waits in the back office, with what is to check; a payment held
// (the plan not activated) says so first. To ADMIN_NOTIFICATION_EMAIL.

const t = fr.emails.planPurchased;
const facts = fr.emails.facts;

export type PlanPurchasedEmailProps = {
  planName: string;
  upgrade: boolean;
  property: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  seller: string;
  amount: string;
  earlyStart: boolean;
  /** Paid, the plan not activated. */
  held?: boolean;
  /** What the team has to check (stripe_checkout_complete). */
  check?: readonly string[];
  casesUrl: string;
  siteUrl: string;
};

export const planPurchasedSubject = (
  planName: string,
  property: string,
  upgrade: boolean,
  held = false,
) => (held ? t.heldSubject(planName, property) : t.subject(planName, property, upgrade));

export function PlanPurchasedEmail({
  planName,
  upgrade,
  property,
  propertyLine,
  seller,
  amount,
  earlyStart,
  held = false,
  check = [],
  casesUrl,
  siteUrl,
}: PlanPurchasedEmailProps) {
  const text = held ? t.heldText(planName, property) : t.text(planName, property, upgrade);
  return (
    <EmailLayout
      preview={text}
      title={held ? t.heldTitle : t.title(upgrade)}
      siteUrl={siteUrl}
      internal
      action={{ href: casesUrl, label: t.action }}
    >
      <Text style={emailText}>{text}</Text>
      <EmailFacts
        items={[
          { label: facts.seller, value: seller },
          propertyFact(propertyLine, property),
          { label: facts.plan, value: planName },
          { label: facts.amountPaid, value: amount, strong: true },
        ]}
      />
      <EmailList title={t.check} items={check} />
      {held ? null : <Text style={emailText}>{earlyStart ? t.earlyStart : t.lateStart}</Text>}
    </EmailLayout>
  );
}
