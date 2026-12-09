import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frLegal } from "@/lib/i18n/sections/legal";
import {
  EmailFacts,
  EmailLayout,
  EmailList,
  emailSmallText,
  emailText,
  propertyFact,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, legal: frLegal } as const;

// The acknowledgment of a withdrawal (L1-40, SPEC-V2 section 11, code de la
// consommation L221-21): sent at once, by the action of « Renoncer au
// contrat », on a durable medium: the request, its date and time, the plan,
// what stops at once and what stays (DECISIONS.md 2026-11-26), the refund to
// come.

const t = fr.emails.withdrawalReceived;

export type WithdrawalReceivedEmailProps = {
  firstName: string | null;
  planName: string;
  property: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « 10 novembre 2026 à 14:05 » */
  requestedAt: string;
  /** « 8 novembre 2026 » */
  orderedOn: string;
  /** « 990 € » */
  amount: string;
  earlyStart: boolean;
  /** The plan a passage replaced, renounced with it. */
  replaced: { planName: string; orderedOn: string } | null;
  /** The plan kept when a passage alone is renounced; null: nothing paid is kept. */
  keptPlanName: string | null;
  /** The paid services that stop with the request. */
  stops: readonly string[];
  planUrl: string;
  siteUrl: string;
};

export const withdrawalReceivedSubject = (planName: string) => t.subject(planName);

export function WithdrawalReceivedEmail({
  firstName,
  planName,
  property,
  propertyLine,
  requestedAt,
  orderedOn,
  amount,
  earlyStart,
  replaced,
  keptPlanName,
  stops,
  planUrl,
  siteUrl,
}: WithdrawalReceivedEmailProps) {
  const facts = fr.emails.facts;
  return (
    <EmailLayout
      preview={t.text(requestedAt, planName, property, orderedOn)}
      title={t.title}
      siteUrl={siteUrl}
      action={{ href: planUrl, label: t.action }}
      more={
        <>
          <Text style={emailText}>{t.refund(amount)}</Text>
          {replaced ? (
            <Text style={emailText}>{t.replaced(replaced.planName, replaced.orderedOn)}</Text>
          ) : null}
          {keptPlanName ? <Text style={emailText}>{t.kept(keptPlanName)}</Text> : null}
          {stops.length > 0 ? (
            <EmailList title={t.stopsTitle} items={stops} muted />
          ) : (
            <Text style={emailText}>{t.stopsAll}</Text>
          )}
          <EmailList title={t.keepsTitle} items={fr.emails.kept} />
          <Text style={emailText}>{t.keepsNote}</Text>
        </>
      }
      details={{
        title: fr.emails.details.more,
        content: (
          <>
            {earlyStart ? <Text style={emailSmallText}>{t.early}</Text> : null}
            <Text style={emailSmallText}>{t.contact(fr.legal.contactEmail)}</Text>
          </>
        ),
      }}
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{t.text(requestedAt, planName, property, orderedOn)}</Text>
      <EmailFacts
        items={[
          { label: facts.plan, value: planName },
          propertyFact(propertyLine, property),
          { label: facts.requestedAt, value: requestedAt, strong: true },
          { label: facts.toRefund, value: amount, strong: true },
        ]}
      />
    </EmailLayout>
  );
}
