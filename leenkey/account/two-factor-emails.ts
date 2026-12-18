import "server-only";
import { render } from "@react-email/components";
import { sendEmail, type EmailDelivery } from "@/core/notifications/email";
import { EMAIL_PLAIN_TEXT } from "@/emails/components/email-layout";
import {
  TwoFactorChangedEmail,
  twoFactorChangedSubject,
  type TwoFactorChange,
} from "@/emails/two-factor-changed";
import { frLegal } from "@/lib/i18n/sections/legal";
import { siteUrl } from "@/lib/site";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { legal: frLegal } as const;

/**
 * The security notice of a change of the two-factor authentication of an
 * account (DECISIONS.md 2026-12-18), to its holder. Never blocks the change:
 * a failure is logged and told to the caller.
 */
export async function emailTwoFactorChanged({
  to,
  firstName,
  change,
  accountId,
}: {
  to: string;
  firstName: string | null;
  change: TwoFactorChange;
  accountId: string;
}): Promise<EmailDelivery> {
  try {
    const element = TwoFactorChangedEmail({
      firstName,
      change,
      contactEmail: fr.legal.contactEmail,
      siteUrl: siteUrl(),
    });
    const [html, text] = await Promise.all([render(element), render(element, EMAIL_PLAIN_TEXT)]);
    return await sendEmail({
      to,
      subject: twoFactorChangedSubject(change),
      html,
      text,
      replyTo: fr.legal.contactEmail,
    });
  } catch (error) {
    console.error("[account] two-factor email failed", {
      user_id: accountId,
      change,
      error: error instanceof Error ? error.message : String(error),
    });
    return "failed";
  }
}
