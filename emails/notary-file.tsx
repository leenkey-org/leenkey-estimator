import { Text } from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { EmailFacts, EmailLayout, emailSmallText, emailText } from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, notaryTransmission: frNotaryTransmission } as const;

// The sale file a seller sends to their notary (DECISIONS.md 2026-12-10):
// who sends it, the property, how many pieces, the button to the secure page
// of the link, its validity of 30 days, where to write when a piece is
// missing. Never a file attached, never the name of a piece. The notary has
// no account: no link to notification settings. Sent from Leenkey, answers
// to contact@leenkey.fr.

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
  url: string;
  siteUrl: string;
};

/** « Dossier de vente — 18 rue de la Gare, Savigny-sur-Orge ». */
export const notaryFileSubject = (shortAddress: string) => t.subject(shortAddress);

export function NotaryFileEmail({
  notaryName,
  sellerName,
  address,
  count,
  validUntil,
  url,
  siteUrl,
}: NotaryFileEmailProps) {
  const text = t.text(sellerName, address, count);
  return (
    <EmailLayout
      preview={text}
      title={t.title}
      siteUrl={siteUrl}
      action={{ href: url, label: t.action }}
      why={t.why(sellerName)}
      preferences={false}
      more={<Text style={emailText}>{t.validity(validUntil)}</Text>}
      details={{
        title: fr.emails.details.more,
        content: <Text style={emailSmallText}>{t.missing}</Text>,
      }}
    >
      <Text style={emailText}>{t.greeting(notaryName)}</Text>
      <Text style={emailText}>{text}</Text>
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
