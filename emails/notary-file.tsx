import { Text } from "@react-email/components";
import type { SummarySection } from "@/leenkey/sale-file/notary-summary";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import {
  EmailFacts,
  EmailLayout,
  EmailList,
  EmailSubheading,
  emailSmallText,
  emailText,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, notaryTransmission: frNotaryTransmission } as const;

// The sale file a seller sends to their notary (DECISIONS.md 2026-12-10 and
// 2026-12-13): who sends it, the property, the button to the secure page of
// the link, its validity of 30 days, the summary of the sale (the model of
// Cédric) and the names of the pieces (« 01-Offre-d-achat-acceptee-… »,
// never a title typed by the seller), where to write when a piece is
// missing. Never a file attached. Completed later (« Ajouter des pièces »):
// « Votre dossier a été complété », the pieces added, the same link: the
// token is never stored, so the email sends back to the first one. The
// notary has no account: no link to notification settings. Sent from
// Leenkey, answers to contact@leenkey.fr.

const t = fr.notaryTransmission.email;

export type NotaryFileEmailProps = {
  /** « Maître Claire Durand », as the seller entered it. */
  notaryName: string | null;
  /** « Alice Martin ». */
  sellerName: string;
  /** « 18 rue de la Gare, 91600 Savigny-sur-Orge ». */
  address: string;
  count: number;
  /** « 9 janvier 2027 ». */
  validUntil: string;
  /** The page of the link; null for a file completed (the link of the first email). */
  url: string | null;
  siteUrl: string;
  /** The summary of the sale, already safe for an email. */
  summary?: readonly SummarySection[];
  /** The names of the pieces, in the order of the file. */
  pieces?: readonly string[];
  /** The file completed: the names of the pieces added, the day of the first email. */
  completed?: { added: readonly string[]; sentOn: string } | null;
};

/** « Dossier de vente — 18 rue de la Gare, Savigny-sur-Orge ». */
export const notaryFileSubject = (shortAddress: string) => t.subject(shortAddress);
/** « Votre dossier a été complété — 18 rue de la Gare, Savigny-sur-Orge ». */
export const notaryFileCompletedSubject = (shortAddress: string) =>
  t.completed.subject(shortAddress);

function Summary({ sections }: { sections: readonly SummarySection[] }) {
  if (sections.length === 0) return null;
  return (
    <>
      <EmailSubheading>{t.summary}</EmailSubheading>
      {sections.map((section) => (
        <div key={section.id}>
          <Text style={{ ...emailText, margin: "0 0 8px", fontWeight: 700 }}>{section.title}</Text>
          {section.blocks.map((block, index) =>
            block.kind === "rows" ? (
              <EmailFacts key={index} items={block.rows} />
            ) : block.kind === "list" ? (
              <EmailList key={index} items={block.items} />
            ) : block.kind === "subtitle" ? (
              <Text key={index} style={{ ...emailText, margin: "0 0 8px", fontWeight: 600 }}>
                {block.text}
              </Text>
            ) : (
              <Text key={index} style={emailSmallText}>
                {block.text}
              </Text>
            ),
          )}
        </div>
      ))}
    </>
  );
}

export function NotaryFileEmail({
  notaryName,
  sellerName,
  address,
  count,
  validUntil,
  url,
  siteUrl,
  summary = [],
  pieces = [],
  completed = null,
}: NotaryFileEmailProps) {
  const text = completed
    ? t.completed.text(sellerName, address, completed.added.length)
    : t.text(sellerName, address, count);
  return (
    <EmailLayout
      preview={text}
      title={completed ? t.completed.title : t.title}
      siteUrl={siteUrl}
      action={url ? { href: url, label: t.action } : undefined}
      why={t.why(sellerName)}
      preferences={false}
      more={
        <>
          <Text style={emailText}>
            {completed
              ? t.completed.sameLink(completed.sentOn, validUntil)
              : t.validity(validUntil)}
          </Text>
          <Summary sections={summary} />
          <EmailList title={t.piecesTitle} items={pieces} />
        </>
      }
      details={{
        title: fr.emails.details.more,
        content: <Text style={emailSmallText}>{t.missing}</Text>,
      }}
    >
      <Text style={emailText}>{t.greeting(notaryName)}</Text>
      <Text style={emailText}>{text}</Text>
      {completed ? <EmailList title={t.completed.added} items={completed.added} /> : null}
      <EmailFacts
        items={[
          { label: t.facts.property, value: address },
          { label: t.facts.seller, value: sellerName },
          { label: t.facts.documents, value: String(count), strong: true },
          { label: t.facts.validUntil, value: validUntil },
        ]}
      />
    </EmailLayout>
  );
}
