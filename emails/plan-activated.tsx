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

// A plan paid (SPEC-V2 sections 10, 11 and 18, plan.activated): the summary
// of the order on a durable medium (L1-40, decision of 2026-10-15, model of
// docs/juridique): the plan, its price, the property, the date, the duration,
// when the services start, what the plan includes as it was sold, the CGU and
// CGV accepted, the withdrawal and its model form; the invoice of the order
// attached, or a link to it when its PDF could not be fetched (Cédric,
// 2026-11-26). Sent by leenkey/billing/emails.ts once the webhook recorded
// the payment.
//
// In blocks (« Refonte des e-mails », avenant n° 2, DECISIONS.md 2026-12-08):
// first the plan active, its key facts and when the adviser calls; then what
// the plan includes, as a list, and the invoice; last, the whole order
// summary and its legal mentions, word for word as before.

const t = fr.emails.planActivated;
const facts = fr.emails.facts;

const small = emailSmallText;
const smallTitle = { ...emailSmallText, margin: "16px 0 6px", fontWeight: 700, color: "#0F172A" };

export type PlanActivatedEmailProps = {
  firstName: string | null;
  planName: string;
  /** A passage to a dearer plan: the difference was paid. */
  upgrade?: boolean;
  /** « LK-0001 », or the town of a property without a listing yet. */
  property: string;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** « 990 € » */
  amount: string;
  /** « 8 novembre 2026 » */
  orderedOn: string;
  /** « 8 novembre 2027 » */
  endsOn: string;
  /** « 18 novembre », null with an immediate start. */
  contactFrom: string | null;
  earlyStart: boolean;
  /** What the plan includes, as the plans table said when it was paid. */
  features: readonly string[];
  /** « 28 juin 2026 », the versions accepted. */
  cguVersion: string;
  cgvVersion: string;
  /** Last day of the withdrawal, « 23 novembre 2026 ». */
  withdrawalUntil: string;
  mediator: string | null;
  /**
   * The invoice of the order: attached to the email, or reached by
   * `invoicesUrl`; « none » for an order with nothing to pay (a code of
   * 100 %): no invoice is promised.
   */
  invoice?: "attached" | "link" | "none";
  /** « Mes factures et paiements » of the seller. */
  invoicesUrl: string;
  planUrl: string;
  siteUrl: string;
};

export const planActivatedSubject = (planName: string, property: string) =>
  t.subject(planName, property);

export function PlanActivatedEmail({
  firstName,
  planName,
  upgrade = false,
  property,
  propertyLine,
  amount,
  orderedOn,
  endsOn,
  contactFrom,
  earlyStart,
  features,
  cguVersion,
  cgvVersion,
  withdrawalUntil,
  mediator,
  invoice = "link",
  invoicesUrl,
  planUrl,
  siteUrl,
}: PlanActivatedEmailProps) {
  const legal = fr.legal;
  const ordered = (upgrade ? t.orderedUpgrade : t.ordered)(planName, amount, property, orderedOn);
  return (
    <EmailLayout
      preview={ordered}
      title={t.title(planName)}
      siteUrl={siteUrl}
      action={{ href: planUrl, label: t.action }}
      more={
        <>
          <EmailList title={t.includes} items={features} />
          {invoice === "none" ? null : invoice === "attached" ? (
            <Text style={emailText}>{t.invoiceAttached}</Text>
          ) : (
            <Text style={emailText}>
              {t.invoiceLink}{" "}
              <Link href={invoicesUrl} style={emailLink}>
                {t.invoiceLinkLabel}
              </Link>
              .
            </Text>
          )}
        </>
      }
      details={{
        title: fr.emails.details.contract,
        content: (
          <>
            <Text style={small}>
              {ordered} {t.vat}
            </Text>
            <Text style={small}>{t.duration(endsOn)}</Text>
            <Text style={small}>
              {t.terms(cguVersion, cgvVersion)}{" "}
              <Link href={`${siteUrl}/cgv`} style={emailLink}>
                {t.cgv}
              </Link>
              ,{" "}
              <Link href={`${siteUrl}/cgu`} style={emailLink}>
                {t.cgu}
              </Link>
              .
            </Text>

            <Text style={smallTitle}>{t.withdrawalTitle}</Text>
            <Text style={small}>{t.withdrawal(withdrawalUntil, legal.contactEmail)}</Text>
            {earlyStart ? <Text style={small}>{t.withdrawalEarly}</Text> : null}
            <Text style={smallTitle}>{t.formTitle}</Text>
            <Text
              style={{
                ...small,
                padding: "12px 14px",
                backgroundColor: "#FFFFFF",
                border: "1px dashed #CBD5E1",
                borderRadius: "8px",
              }}
            >
              {t
                .form(
                  `LEENKEY, ${legal.address}\u00A0; ${legal.contactEmail}`,
                  planName,
                  property,
                  orderedOn,
                )
                .map((line, index) => (
                  <span key={line}>
                    {index > 0 ? <br /> : null}
                    {line}
                  </span>
                ))}
            </Text>

            <Text style={small}>{mediator ? t.mediator(mediator) : t.mediatorPending}</Text>
          </>
        ),
      }}
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{t.text(planName, property)}</Text>
      <EmailFacts
        items={[
          { label: facts.plan, value: planName, strong: true, note: facts.planActiveUntil(endsOn) },
          propertyFact(propertyLine, property),
          { label: facts.amountPaid, value: amount, strong: true, note: t.vat },
          { label: facts.orderedOn, value: orderedOn },
        ]}
      />
      <Text style={emailText}>{contactFrom ? t.contactLater(contactFrom) : t.contactNow}</Text>
    </EmailLayout>
  );
}
