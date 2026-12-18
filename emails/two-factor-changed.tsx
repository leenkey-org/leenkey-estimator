import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frTwoFactor } from "@/lib/i18n/sections/twoFactor";
import { EmailContest, EmailLayout, emailText } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, twoFactor: frTwoFactor } as const;

// The two-factor authentication of an account switched on, switched off by
// its holder, or removed by the team (DECISIONS.md 2026-12-18): a security
// notice, sent whatever the email preferences, that says what to do when the
// holder did not ask for it. Rendered by leenkey/account/two-factor-emails.ts.

const t = fr.twoFactor.emails;

export type TwoFactorChange = "enabled" | "disabled" | "removed";

export type TwoFactorChangedEmailProps = {
  firstName: string | null;
  change: TwoFactorChange;
  contactEmail: string;
  siteUrl: string;
};

export const twoFactorChangedSubject = (change: TwoFactorChange): string => t[change].subject;

export function TwoFactorChangedEmail({
  firstName,
  change,
  contactEmail,
  siteUrl,
}: TwoFactorChangedEmailProps) {
  const copy = t[change];
  return (
    <EmailLayout
      preview={copy.text}
      title={copy.title}
      siteUrl={siteUrl}
      action={{ href: `${siteUrl}/compte`, label: t.action }}
      why={fr.emails.footer.whyAccount}
      preferences={false}
      more={<EmailContest contest={t.notYou} email={contactEmail} />}
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{copy.text}</Text>
    </EmailLayout>
  );
}
