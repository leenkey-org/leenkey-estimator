import type { CSSProperties, ReactNode } from "react";
import { Button, Img, Text } from "@react-email/components";
import type { SummarySection } from "@/leenkey/sale-file/notary-summary";
import { formatSurface } from "@/lib/format";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import {
  EmailFacts,
  EmailLayout,
  EmailList,
  EmailSubheading,
  MsoCell,
  MsoEnd,
  MsoTable,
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
//
// The layout of Cédric (2026-12-17): the reference of the property in the
// header, a card with its address, the button and its key facts, the
// validity of the link under it; wider on a computer (680 px), in columns.
// Hybrid columns: blocks side by side (inline-block, max-width) that wrap
// one under the other when the screen is narrow, without media query; a
// media query only lets them take the whole width once stacked, where a
// client reads it. Outlook on Windows, which reads neither, gets fixed
// tables in comments (MsoTable, written by withOutlookTables): the same two
// columns. The icons are hosted PNG (public/emails, npm run email:icons),
// decorative (alt=""): the email reads the same with images blocked.

const t = fr.notaryTransmission.email;

/** The width of the card on a computer, and its inner widths (the gutter of the layout is 28 px). */
const WIDTH = 680;
const INNER = WIDTH - 2 * 28;
/** The card of the property: 1 px of border and 20 px of padding on each side. */
const CARD_COLUMN = (INNER - 2 * 21) / 2;
const SUMMARY_COLUMN = INNER / 2;
const INK = "#0F172A";
const MUTED = "#5B6880";
const LINE = "#E2E8F0";
const PANEL = "#F8FAFC";
const BUTTON_BLUE = "#2563EB";
const BUTTON_GRADIENT = "linear-gradient(90deg, #2563EB, #7C3AED)";
const FONT = "Sora, Arial, Helvetica, sans-serif";

/** The icons of the email (public/emails, drawn at twice this size by npm run email:icons). */
export const EMAIL_ICONS = {
  pin: "/emails/icon-pin.png",
  home: "/emails/icon-home.png",
  surface: "/emails/icon-surface.png",
  rooms: "/emails/icon-rooms.png",
  documents: "/emails/icon-documents.png",
  lock: "/emails/icon-lock.png",
} as const;
export const EMAIL_ICON_SIZE = 20;

/**
 * Once stacked (under 695 px: the card of 680 px and the margins of the
 * page, 2 × 8 px), the columns take the whole width, where a client reads
 * media queries. Written without spaces after the colons: CSS, not French.
 */
const HEAD_STYLE = [
  "@media only screen and (max-width:695px){",
  ".lk-col{max-width:100%!important}",
  ".lk-col-start,.lk-col-end{padding-left:0!important;padding-right:0!important}",
  "}",
].join("");
export type NotaryFileProperty = {
  /** « 63 rue du Mauregard ». */
  street: string | null;
  /** « 91360 Épinay-sur-Orge ». */
  place: string | null;
  /** « Maison »; null when unknown. */
  type: string | null;
  surfaceM2: number | null;
  rooms: number | null;
  /** « LK-0015 », the reference of the listing. */
  reference: string | null;
};

export type NotaryFileEmailProps = {
  /** « Maître Claire Durand », as the seller entered it. */
  notaryName: string | null;
  /** « Alice Martin ». */
  sellerName: string;
  /** « 18 rue de la Gare, 91600 Savigny-sur-Orge »: the line of the inbox. */
  address: string;
  /** The property of the card; without it, the address alone. */
  property?: NotaryFileProperty | null;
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

/**
 * The sections of the summary on the left on a computer (the property, the
 * price, the financing, the offer); the others (the parties, the notary) on
 * the right: two columns of about the same height.
 */
const LEFT_SECTIONS = new Set(["property", "price", "financing", "conditions", "offer"]);

function Icon({
  siteUrl,
  path,
  size = EMAIL_ICON_SIZE,
}: {
  siteUrl: string;
  path: string;
  size?: number;
}) {
  return (
    <Img
      src={`${siteUrl}${path}`}
      width={size}
      height={size}
      alt=""
      style={{ display: "block", border: 0 }}
    />
  );
}

/**
 * Two columns side by side on a computer, one under the other on a phone
 * (hybrid: inline-block blocks of a max-width), in fixed tables for Outlook.
 * `column` is the width of each column on a computer.
 */
function Columns({
  column,
  start,
  end,
  block,
}: {
  column: number;
  start: ReactNode;
  end: ReactNode;
  block: string;
}) {
  const box: CSSProperties = {
    display: "inline-block",
    width: "100%",
    maxWidth: `${column}px`,
    verticalAlign: "top",
    fontSize: "15px",
    textAlign: "left",
  };
  const cell = (side: "start" | "end", content: ReactNode) => (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      style={{ width: "100%" }}
    >
      <tbody>
        <tr>
          <td
            className={`lk-col-${side}`}
            style={{
              padding: side === "start" ? "0 12px 0 0" : "0 0 0 12px",
              fontFamily: FONT,
              // A long name or address breaks rather than widen its column.
              overflowWrap: "anywhere",
              wordBreak: "break-word",
            }}
          >
            {content}
          </td>
        </tr>
      </tbody>
    </table>
  );
  return (
    <div data-block={block} style={{ fontSize: 0, lineHeight: 0, textAlign: "left" }}>
      <MsoTable width={column * 2} first={column} />
      <div className="lk-col" style={box}>
        {cell("start", start)}
      </div>
      <MsoCell width={column} />
      <div className="lk-col" style={box}>
        {cell("end", end)}
      </div>
      <MsoEnd />
    </div>
  );
}

type CardFact = { icon: string; label: string; value: string };

/** The key facts of the card: an icon, the label, the value on the right. */
function CardFacts({ siteUrl, facts }: { siteUrl: string; facts: readonly CardFact[] }) {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="card-facts"
      style={{ width: "100%", borderCollapse: "collapse" }}
    >
      <tbody>
        {facts.map((fact, index) => {
          const border = index > 0 ? `1px solid ${LINE}` : undefined;
          const cell: CSSProperties = {
            padding: "11px 0",
            borderTop: border,
            fontFamily: FONT,
            verticalAlign: "middle",
          };
          return (
            <tr key={fact.label} data-fact="line">
              <td width={32} style={{ ...cell, width: "32px" }}>
                <Icon siteUrl={siteUrl} path={fact.icon} />
              </td>
              <td style={cell}>
                <span
                  data-fact="label"
                  style={{ fontSize: "14px", lineHeight: "20px", color: MUTED }}
                >
                  {fact.label}
                </span>
              </td>
              <td align="right" style={{ ...cell, paddingLeft: "12px", textAlign: "right" }}>
                <span
                  data-fact="value"
                  style={{
                    fontSize: "15px",
                    lineHeight: "20px",
                    fontWeight: 700,
                    color: INK,
                    whiteSpace: "nowrap",
                  }}
                >
                  {fact.value}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The address of the card: the street in bold, the postcode and the town under it. */
function CardAddress({ siteUrl, lines }: { siteUrl: string; lines: readonly string[] }) {
  const [first, ...rest] = lines;
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="card-address"
      style={{ width: "100%", margin: "0 0 16px" }}
    >
      <tbody>
        <tr>
          <td width={32} valign="top" style={{ width: "32px", paddingTop: "3px" }}>
            <Icon siteUrl={siteUrl} path={EMAIL_ICONS.pin} />
          </td>
          <td style={{ fontFamily: FONT }}>
            <p
              style={{
                margin: 0,
                fontSize: "18px",
                lineHeight: "26px",
                fontWeight: 700,
                color: INK,
              }}
            >
              {first}
            </p>
            {rest.map((line) => (
              <p
                key={line}
                style={{ margin: 0, fontSize: "15px", lineHeight: "22px", color: MUTED }}
              >
                {line}
              </p>
            ))}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** The button of the card: a pill of the whole width of its column, 48 px high. */
function CardButton({ href, label }: { href: string; label: string }) {
  return (
    <Button
      href={href}
      style={{
        display: "block",
        margin: "0 0 16px",
        padding: "14px 20px",
        borderRadius: "999px",
        backgroundColor: BUTTON_BLUE,
        backgroundImage: BUTTON_GRADIENT,
        color: "#FFFFFF",
        fontSize: "16px",
        fontWeight: 700,
        lineHeight: "20px",
        textAlign: "center",
        textDecoration: "none",
      }}
    >
      {label}
    </Button>
  );
}

/** The validity of the link: a lock, the date in bold, « Merci de ne pas le transférer. ». */
function Validity({ siteUrl, line }: { siteUrl: string; line: string }) {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="validity"
      style={{ width: "100%", margin: "0 0 20px" }}
    >
      <tbody>
        <tr>
          <td width={32} valign="top" style={{ width: "32px", paddingTop: "2px" }}>
            <Icon siteUrl={siteUrl} path={EMAIL_ICONS.lock} />
          </td>
          <td style={{ fontFamily: FONT }}>
            <p
              style={{
                margin: 0,
                fontSize: "15px",
                lineHeight: "22px",
                fontWeight: 700,
                color: INK,
              }}
            >
              {line}
            </p>
            <p style={{ margin: "2px 0 0", fontSize: "14px", lineHeight: "20px", color: MUTED }}>
              {t.personal}
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function SummarySectionBlock({ section }: { section: SummarySection }) {
  return (
    <div data-section={section.id}>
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
  );
}

/** The summary in two columns on a computer (LEFT_SECTIONS), one under the other on a phone. */
function Summary({ sections }: { sections: readonly SummarySection[] }) {
  if (sections.length === 0) return null;
  const left = sections.filter((section) => LEFT_SECTIONS.has(section.id));
  const right = sections.filter((section) => !LEFT_SECTIONS.has(section.id));
  const list = (items: readonly SummarySection[]) =>
    items.map((section) => <SummarySectionBlock key={section.id} section={section} />);
  return (
    <>
      <div style={{ borderTop: `1px solid ${LINE}`, margin: "4px 0 16px" }} />
      <EmailSubheading>{t.summary}</EmailSubheading>
      {left.length > 0 && right.length > 0 ? (
        <Columns column={SUMMARY_COLUMN} block="summary" start={list(left)} end={list(right)} />
      ) : (
        list(sections)
      )}
    </>
  );
}

/** The facts the card shows, those known only (no surface nor rooms for a plot of land). */
function cardFacts(property: NotaryFileProperty | null, count: number): CardFact[] {
  const facts: (CardFact | null)[] = [
    property?.type ? { icon: EMAIL_ICONS.home, label: t.facts.type, value: property.type } : null,
    property?.surfaceM2
      ? {
          icon: EMAIL_ICONS.surface,
          label: t.facts.surface,
          value: formatSurface(property.surfaceM2),
        }
      : null,
    property?.rooms
      ? { icon: EMAIL_ICONS.rooms, label: t.facts.rooms, value: String(property.rooms) }
      : null,
    { icon: EMAIL_ICONS.documents, label: t.facts.documents, value: String(count) },
  ];
  return facts.filter((fact): fact is CardFact => fact !== null);
}

export function NotaryFileEmail({
  notaryName,
  sellerName,
  address,
  property = null,
  count,
  validUntil,
  url,
  siteUrl,
  summary = [],
  pieces = [],
  completed = null,
}: NotaryFileEmailProps) {
  const preview = completed
    ? t.completed.text(sellerName, address, completed.added.length)
    : t.text(sellerName, address, count);
  const lines = [property?.street, property?.place].filter((line): line is string => Boolean(line));
  const reference = property?.reference?.trim();
  const card = (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="card"
      style={{
        width: "100%",
        margin: "4px 0 20px",
        borderCollapse: "separate",
        backgroundColor: PANEL,
        border: `1px solid ${LINE}`,
        borderRadius: "16px",
      }}
    >
      <tbody>
        <tr>
          <td style={{ padding: "20px", backgroundColor: PANEL, borderRadius: "16px" }}>
            <Columns
              column={CARD_COLUMN}
              block="card-columns"
              start={
                <>
                  <CardAddress siteUrl={siteUrl} lines={lines.length > 0 ? lines : [address]} />
                  {url ? <CardButton href={url} label={t.action} /> : null}
                </>
              }
              end={<CardFacts siteUrl={siteUrl} facts={cardFacts(property, count)} />}
            />
          </td>
        </tr>
      </tbody>
    </table>
  );
  return (
    <EmailLayout
      preview={preview}
      title={completed ? t.completed.title : t.title}
      siteUrl={siteUrl}
      width={WIDTH}
      headerAside={reference ? t.reference(reference) : undefined}
      headStyle={HEAD_STYLE}
      why={t.why(sellerName)}
      preferences={false}
      more={
        <>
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
      <Text style={emailText}>
        {completed ? t.completed.intro(sellerName, completed.added.length) : t.intro(sellerName)}
      </Text>
      {completed ? <EmailList title={t.completed.added} items={completed.added} /> : null}
      {card}
      <Validity
        siteUrl={siteUrl}
        line={
          completed ? t.completed.sameLink(completed.sentOn, validUntil) : t.validity(validUntil)
        }
      />
    </EmailLayout>
  );
}
