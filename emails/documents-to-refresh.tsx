import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import {
  EmailFacts,
  EmailLayout,
  EmailList,
  emailSmallText,
  emailText,
  propertyFact,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails } as const;

// Documents of a sale file to bring up to date or to complete (avenant n° 2,
// DECISIONS.md 2026-12-08, SPEC-V2 15 and 18), to their seller: each by its
// type and the name its seller gave it (when it can go in an email), what is
// to do, why, and the piece to provide, in our words; a link to the tab.
// Never a word on the legal validity of a document.

const t = fr.emails.documents.toRefresh;

export type DocumentsToRefreshEmailProps = {
  firstName: string | null;
  /** The title of the listing; null when it cannot go in an email. */
  property: string | null;
  /** « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09), when known. */
  propertyLine?: string | null;
  documents: {
    /** Its type (« DPE »). */
    label: string;
    /** The name its seller gave it; null when it cannot go in an email. */
    title: string | null;
    /** « À actualiser », « À actualiser bientôt », « Incomplet ». */
    state: string;
    why: string | null;
    piece: string;
  }[];
  documentsUrl: string;
  siteUrl: string;
};

export const documentsToRefreshSubject = (
  count: number,
  event: "expired" | "expiring" | "incomplete" | null,
) => t.subject(count, event);

export function DocumentsToRefreshEmail({
  firstName,
  property,
  propertyLine,
  documents,
  documentsUrl,
  siteUrl,
}: DocumentsToRefreshEmailProps) {
  const text = t.text(property);
  return (
    <EmailLayout
      preview={text}
      title={t.title}
      siteUrl={siteUrl}
      action={{ href: documentsUrl, label: t.action }}
      more={<Text style={emailText}>{t.help}</Text>}
      details={{
        title: fr.emails.details.more,
        content: <Text style={emailSmallText}>{t.mention}</Text>,
      }}
    >
      <Text style={emailText}>{fr.emails.greeting(firstName)}</Text>
      <Text style={emailText}>{text}</Text>
      {propertyLine ? <EmailFacts items={[propertyFact(propertyLine, property)]} /> : null}
      <EmailList
        items={documents.map((document, index) => (
          <span key={index}>
            <strong>{t.line(document.label, document.title, document.state)}</strong>
            {document.why ? ` ${document.why}` : ""} {document.piece}
          </span>
        ))}
      />
    </EmailLayout>
  );
}
