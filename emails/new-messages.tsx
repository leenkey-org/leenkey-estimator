import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import {
  EmailFacts,
  EmailLayout,
  emailQuote,
  emailText,
  propertyFact,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// « Nouveau message » (SPEC-V2 section 18, L1-22): the new messages of a
// conversation in one email, the excerpt of the last one (140 characters),
// at most one email per conversation every 15 minutes, none once read
// (leenkey/notifications/send-emails.ts).

const t = fr.emails;

export function newMessagesSubject(senderName: string | null, count: number): string {
  return t.newMessages.subject(senderName, count);
}

export type NewMessagesEmailProps = {
  firstName: string | null;
  senderName: string | null;
  listingTitle: string | null;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  /** The excerpt of the last message, its ellipsis included. */
  excerpt: string | null;
  /** The last message holds a link: its excerpt stays out of the email. */
  excerptHidden?: boolean;
  count: number;
  /**
   * The recipient sells (seller) or contacted a seller (buyer): the line of
   * the footer; the team (L1-34): an internal notification.
   */
  recipient: "seller" | "buyer" | "team";
  conversationUrl: string;
  siteUrl: string;
  /** In place of « Nouveau message de … » (the team's email, L1-34). */
  subject?: string;
  /** The team's email: the last message is a request for an intervention of the adviser. */
  intervention?: boolean;
};

export function NewMessagesEmail({
  firstName,
  senderName,
  listingTitle,
  propertyLine,
  excerpt,
  excerptHidden = false,
  count,
  recipient,
  conversationUrl,
  siteUrl,
  subject: subjectOverride,
  intervention = false,
}: NewMessagesEmailProps) {
  const copy = t.newMessages;
  const subject = subjectOverride ?? newMessagesSubject(senderName, count);

  return (
    <EmailLayout
      preview={excerpt ?? subject}
      title={subject}
      siteUrl={siteUrl}
      action={{
        href: conversationUrl,
        label: intervention ? copy.advisorTeamInterventionAction : copy.action,
      }}
      internal={recipient === "team"}
      why={recipient === "buyer" ? t.footer.whyBuyer : t.footer.why}
      more={
        <Text style={emailText}>
          {intervention
            ? copy.advisorTeamIntervention
            : recipient === "team"
              ? copy.advisorTeamReply
              : copy.replyHint}
        </Text>
      }
    >
      <Text style={emailText}>{t.greeting(firstName)}</Text>
      {listingTitle ? <Text style={emailText}>{copy.about(listingTitle)}</Text> : null}
      {excerpt ? <Text style={emailQuote}>{excerpt}</Text> : null}
      {excerptHidden ? <Text style={emailText}>{copy.hidden}</Text> : null}
      {count > 1 ? <Text style={emailText}>{copy.more(count - 1)}</Text> : null}
      {/* The property of the conversation (DECISIONS.md 2026-12-09), before the button. */}
      {propertyLine ? <EmailFacts items={[propertyFact(propertyLine, null)]} /> : null}
    </EmailLayout>
  );
}
