import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import {
  EmailFacts,
  EmailLayout,
  emailSmallText,
  emailText,
  type EmailFact,
} from "./components/email-layout";

// A short notice to an account about something the team did for it
// (DECISIONS.md 2026-11-21): its proof of financing checked, its report
// handled. A greeting, a few sentences, one link. Never a detail of what the
// team decided, never a contact detail.
//
// In blocks (« Refonte des e-mails », avenant n° 2): the sentences that say
// what happened and the key facts before the button, what complements them
// after it, a scope or a limit last, on the details block.

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

export type AccountNoticeEmailProps = {
  firstName: string | null;
  title: string;
  /** The sentences that say what happened, the first one also its preview. */
  paragraphs: readonly string[];
  /** The key facts: the listing, a deadline. */
  facts?: readonly EmailFact[];
  /** What complements it, after the button. */
  more?: readonly string[];
  /** A scope or a limit, on the details block (« À savoir »). */
  notes?: readonly string[];
  action: { href: string; label: string };
  why: string;
  siteUrl: string;
  /** A notification for the team of Leenkey: its own footer (DECISIONS.md 2026-12-10). */
  internal?: boolean;
};

export function AccountNoticeEmail({
  firstName,
  title,
  paragraphs,
  facts = [],
  more = [],
  notes = [],
  action,
  why,
  siteUrl,
  internal = false,
}: AccountNoticeEmailProps) {
  return (
    <EmailLayout
      preview={paragraphs[0] ?? title}
      title={title}
      siteUrl={siteUrl}
      action={action}
      why={why}
      internal={internal}
      more={
        more.length > 0 ? (
          <>
            {more.map((paragraph) => (
              <Text key={paragraph} style={emailText}>
                {paragraph}
              </Text>
            ))}
          </>
        ) : undefined
      }
      details={
        notes.length > 0
          ? {
              title: fr.emails.details.more,
              content: (
                <>
                  {notes.map((note) => (
                    <Text key={note} style={emailSmallText}>
                      {note}
                    </Text>
                  ))}
                </>
              ),
            }
          : undefined
      }
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} style={emailText}>
          {paragraph}
        </Text>
      ))}
      <EmailFacts items={facts} />
    </EmailLayout>
  );
}
