import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { EmailLayout, emailText } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// The monthly budget of the model reached a threshold (DECISIONS.md
// 2026-12-10: alerts at 50 $ and 80 $, the cap of 100 $): to the team (every
// admin account), once a month per threshold, from /api/cron/ai-budget.

const t = fr.emails.aiBudget;

export function aiBudgetAlertSubject(threshold: string, month: string): string {
  return t.subject(threshold, month);
}

export type AiBudgetAlertEmailProps = {
  /** « 50 $ ». */
  threshold: string;
  /** « 63,20 $ ». */
  estimate: string;
  /** « 100 $ ». */
  cap: string;
  /** « décembre 2026 ». */
  month: string;
  /** The threshold is the cap itself. */
  capReached: boolean;
  /** The consumption in the back office (/admin/assistant). */
  usageUrl: string;
  siteUrl: string;
};

export function AiBudgetAlertEmail({
  threshold,
  estimate,
  cap,
  month,
  capReached,
  usageUrl,
  siteUrl,
}: AiBudgetAlertEmailProps) {
  return (
    <EmailLayout
      internal
      preview={t.text(estimate, month)}
      title={t.title(threshold)}
      siteUrl={siteUrl}
      action={{ href: usageUrl, label: t.action }}
    >
      <Text style={emailText}>{t.text(estimate, month)}</Text>
      <Text style={emailText}>{capReached ? t.capReached : t.cap(cap)}</Text>
    </EmailLayout>
  );
}
