import { Fragment, type CSSProperties, type ReactNode } from "react";
import { Button, Link, Text } from "@react-email/components";
import type {
  NotaryEmailColumn,
  NotaryEmailParties,
  NotaryEmailPerson,
  NotaryEmailPiece,
  NotaryEmailView,
} from "@/leenkey/sale-file/notary-email";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import {
  EmailLayout,
  EmailSubheading,
  MsoCell,
  MsoEnd,
  MsoTable,
  emailLink,
  emailSmallText,
  emailText,
} from "./components/email-layout";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { notaryTransmission: frNotaryTransmission } as const;

// The sale file a seller sends to their notary (DECISIONS.md 2026-12-10 and
// 2026-12-13): who sends it, the property, the button to the secure page of
// the link, its validity of 30 days, the sale and its pieces, where to write
// when a piece is missing. Never a file attached. Completed later (« Ajouter
// des pièces »): « Votre dossier a été complété », the pieces added, the same
// link: the token is never stored, so the email sends back to the first one.
// The notary has no account: no link to notification settings. Sent from
// Leenkey, answers to contact@leenkey.fr.
//
// The layout of Cédric (2026-12-18), one block per category, nothing said
// twice (leenkey/sale-file/notary-email.ts builds what each one says): the
// reference in the header; the card of the property (its address, its key
// facts, the accepted price, the button and the validity of the link); the
// accepted offer and its financing; the parties; the pieces, by their number
// and the label of their type. Blocks separated by a thin line, each under a
// title of the same size. 680 px wide on a computer.
// Hybrid columns: blocks side by side (inline-block, max-width) that wrap
// one under the other when the screen is narrow, without media query; a
// media query only lets them take the whole width once stacked, where a
// client reads it. Outlook on Windows, which reads neither, gets fixed
// tables in comments (MsoTable, written by withOutlookTables): the same
// columns. No image but the logo.

const t = fr.notaryTransmission.email;

/** The width of the card on a computer, and its inner widths (the gutter of the layout is 28 px). */
const WIDTH = 680;
const INNER = WIDTH - 2 * 28;
/** The card of the property: 1 px of border and 20 px of padding on each side. */
const CARD_INNER = INNER - 2 * 21;
const INK = "#0F172A";
const MUTED = "#5B6880";
const LINE = "#E2E8F0";
const PANEL = "#F8FAFC";
const SUCCESS = "#047857";
const BUTTON_BLUE = "#2563EB";
const BUTTON_GRADIENT = "linear-gradient(90deg, #2563EB, #7C3AED)";
const FONT = "Sora, Arial, Helvetica, sans-serif";

/**
 * Once stacked (under 695 px: the card of 680 px and the margins of the
 * page, 2 × 8 px), the columns take the whole width, lose their gutters and
 * read from the left, where a client reads media queries. Written without
 * spaces after the colons: CSS, not French.
 */
const HEAD_STYLE = [
  "@media only screen and (max-width:695px){",
  ".lk-col{max-width:100%!important}",
  ".lk-cell{padding-left:0!important;padding-right:0!important;border-left:0!important;text-align:left!important}",
  ".lk-btn{display:block!important}",
  "}",
].join("");

/** A piece of the list; `replaces` for one added in place of an earlier version. */
export type NotaryFileEmailPiece = Omit<NotaryEmailPiece, "id"> & { replaces?: boolean };

export type NotaryFileEmailProps = {
  /** « Maître Claire Durand », as the seller entered it. */
  notaryName: string | null;
  /** « Alice Martin ». */
  sellerName: string;
  /** « 18 rue de la Gare, 91600 Savigny-sur-Orge »: the line of the inbox, the card without a summary. */
  address: string;
  /** What the email says of the sale (notaryEmailView). */
  view: NotaryEmailView;
  count: number;
  /** « 9 janvier 2027 ». */
  validUntil: string;
  /** The page of the link; null for a file completed (the link of the first email). */
  url: string | null;
  siteUrl: string;
  /** The pieces, in the order of the file. */
  pieces?: readonly NotaryFileEmailPiece[];
  /** The file completed: the pieces added, the day of the first email. */
  completed?: { added: readonly NotaryFileEmailPiece[]; sentOn: string } | null;
};

/** « Dossier de vente — 18 rue de la Gare, Savigny-sur-Orge ». */
export const notaryFileSubject = (shortAddress: string) => t.subject(shortAddress);
/** « Votre dossier a été complété — 18 rue de la Gare, Savigny-sur-Orge ». */
export const notaryFileCompletedSubject = (shortAddress: string) =>
  t.completed.subject(shortAddress);

type Cell = { content: ReactNode; align?: "right" };

/**
 * Columns side by side on a computer, one under the other on a phone
 * (hybrid: inline-block blocks of a max-width), in fixed tables for Outlook.
 * `widths` are those of the columns on a computer; `divider` draws a thin
 * line between them.
 */
function Columns({
  widths,
  cells,
  block,
  divider = false,
  valign = "top",
}: {
  widths: readonly number[];
  cells: readonly Cell[];
  block: string;
  divider?: boolean;
  valign?: "top" | "middle";
}) {
  const gutter = divider ? 20 : 16;
  const total = widths.reduce((sum, width) => sum + width, 0);
  return (
    <div data-block={block} style={{ fontSize: 0, lineHeight: 0, textAlign: "left" }}>
      <MsoTable width={total} first={widths[0] ?? total} />
      {cells.map((cell, index) => {
        const width = widths[index] ?? 0;
        const last = index === cells.length - 1;
        const style: CSSProperties = {
          padding: `0 ${last ? 0 : gutter}px 0 ${divider && index > 0 ? gutter : 0}px`,
          borderLeft: divider && index > 0 ? `1px solid ${LINE}` : undefined,
          fontFamily: FONT,
          textAlign: cell.align ?? "left",
          // A long name or address breaks rather than widen its column.
          overflowWrap: "anywhere",
          wordBreak: "break-word",
        };
        return (
          <Fragment key={index}>
            {index > 0 ? <MsoCell width={width} /> : null}
            <div
              className="lk-col"
              style={{
                display: "inline-block",
                width: "100%",
                maxWidth: `${width}px`,
                verticalAlign: valign,
                fontSize: "15px",
                textAlign: "left",
              }}
            >
              <table
                role="presentation"
                width="100%"
                cellPadding={0}
                cellSpacing={0}
                style={{ width: "100%" }}
              >
                <tbody>
                  <tr>
                    <td className="lk-cell" align={cell.align ?? "left"} style={style}>
                      {cell.content}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Fragment>
        );
      })}
      <MsoEnd />
    </div>
  );
}

const line = (size: number, height: number, more: CSSProperties = {}): CSSProperties => ({
  margin: 0,
  fontSize: `${size}px`,
  lineHeight: `${height}px`,
  color: INK,
  ...more,
});

/** A label over its value; « Libellé : valeur » in the plain text. */
function Pair({
  label,
  value,
  size = 16,
  color = INK,
}: {
  label: string;
  value: string;
  size?: number;
  color?: string;
}) {
  return (
    <p style={{ margin: "0 0 14px" }}>
      <span data-fact="label" style={{ display: "block", ...line(13, 18, { color: MUTED }) }}>
        {label}
      </span>
      <span
        data-fact="value"
        style={{
          display: "block",
          ...line(size, Math.round(size * 1.35), { marginTop: "2px", fontWeight: 700, color }),
        }}
      >
        {value}
      </span>
    </p>
  );
}

/** A block of the email: a thin line, its title, what it says. */
function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div data-section={id} style={{ padding: "0 0 16px" }}>
      <div style={{ borderTop: `1px solid ${LINE}`, margin: "0 0 16px" }} />
      <EmailSubheading>{title}</EmailSubheading>
      {children}
    </div>
  );
}

/** The button of the card: a compact pill; the whole width once stacked. */
function CardButton({ href, label }: { href: string; label: string }) {
  return (
    <Button
      href={href}
      className="lk-btn"
      style={{
        display: "inline-block",
        margin: "0 0 12px",
        padding: "13px 24px",
        borderRadius: "999px",
        backgroundColor: BUTTON_BLUE,
        backgroundImage: BUTTON_GRADIENT,
        color: "#FFFFFF",
        fontFamily: FONT,
        fontSize: "15px",
        fontWeight: 700,
        lineHeight: "20px",
        textAlign: "center",
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </Button>
  );
}

/** The card of the property: its address and facts, the accepted price, the button, the link. */
function Card({
  view,
  address,
  url,
  access,
  note,
}: {
  view: NotaryEmailView;
  address: string;
  url: string | null;
  access: string;
  note: string;
}) {
  const place = (
    <div data-block="card-address" style={{ margin: "0 0 16px" }}>
      <p style={line(20, 28, { fontWeight: 700 })}>{view.street ?? address}</p>
      {view.street && view.place ? (
        <p style={line(15, 22, { color: MUTED })}>{view.place}</p>
      ) : null}
      {view.facts ? (
        <p style={line(14, 20, { marginTop: "6px", color: MUTED })}>{view.facts}</p>
      ) : null}
    </div>
  );
  const price = view.price ? (
    <div data-block="card-price" style={{ margin: "0 0 16px" }}>
      <p style={{ margin: 0 }}>
        <span data-fact="label" style={{ display: "block", ...line(13, 18, { color: MUTED }) }}>
          {t.acceptedPrice}
        </span>
        <span
          data-fact="value"
          style={{
            display: "block",
            ...line(26, 34, { fontWeight: 700, color: BUTTON_BLUE, whiteSpace: "nowrap" }),
          }}
        >
          {view.price}
        </span>
      </p>
    </div>
  ) : null;
  const validity = (
    <div data-block="validity" style={{ margin: "0 0 4px" }}>
      <p style={line(15, 22, { fontWeight: 700 })}>{access}</p>
      <p style={line(13, 19, { marginTop: "2px", color: MUTED })}>{note}</p>
    </div>
  );
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="card"
      style={{
        width: "100%",
        margin: "4px 0 12px",
        borderCollapse: "separate",
        backgroundColor: PANEL,
        border: `1px solid ${LINE}`,
        borderRadius: "16px",
      }}
    >
      <tbody>
        <tr>
          <td
            style={{
              padding: "20px 20px 16px",
              backgroundColor: PANEL,
              borderRadius: "16px",
              fontFamily: FONT,
            }}
          >
            {price ? (
              <Columns
                widths={[CARD_INNER - 200, 200]}
                block="card-columns"
                cells={[{ content: place }, { content: price, align: "right" }]}
              />
            ) : (
              place
            )}
            {url ? (
              <Columns
                widths={[236, CARD_INNER - 236]}
                block="card-action"
                valign="middle"
                cells={[
                  { content: <CardButton href={url} label={t.action} /> },
                  { content: validity },
                ]}
              />
            ) : (
              validity
            )}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** The accepted offer: when, how it is financed, its conditions, what these words are worth. */
function Offer({ offer }: { offer: NonNullable<NotaryEmailView["offer"]> }) {
  const tone = (column: NotaryEmailColumn) => (column.tone === "success" ? SUCCESS : INK);
  const third = INNER / 3;
  return (
    <Block id="offer" title={t.offer.title}>
      <Text style={emailText}>{offer.sentence}</Text>
      {offer.columns.length > 0 ? (
        <Columns
          widths={offer.columns.map(() => third)}
          block="financing"
          cells={offer.columns.map((column) => ({
            content: <Pair label={column.label} value={column.value} color={tone(column)} />,
          }))}
        />
      ) : null}
      <Columns
        widths={[third, INNER - third]}
        block="conditions"
        cells={[
          {
            content: (
              <p style={line(13, 22, { margin: "0 0 2px", color: MUTED })}>
                {offer.conditionsLabel}
              </p>
            ),
          },
          { content: <p style={line(15, 22, { margin: "0 0 14px" })}>{offer.conditions}</p> },
        ]}
      />
      <Text style={{ ...emailSmallText, margin: "0 0 4px", color: MUTED }}>{t.offer.note}</Text>
    </Block>
  );
}

function Person({ person }: { person: NotaryEmailPerson }) {
  return (
    <div style={{ margin: "0 0 8px" }}>
      {person.name ? <p style={line(16, 22, { fontWeight: 700 })}>{person.name}</p> : null}
      {person.email ? (
        <p style={line(14, 21)}>
          <Link href={`mailto:${person.email}`} style={{ ...emailLink, fontSize: "14px" }}>
            {person.email}
          </Link>
        </p>
      ) : null}
      {person.phone ? <p style={line(14, 21, { color: MUTED })}>{person.phone}</p> : null}
    </div>
  );
}

/** The seller on the left, the buyers on the right, a thin line between them. */
function Parties({ parties }: { parties: NotaryEmailParties }) {
  const heading = (text: string) => (
    <p style={line(13, 18, { margin: "0 0 6px", color: MUTED })}>{text}</p>
  );
  const sellers = parties.sellers ? (
    <div data-party="sellers">
      {heading(parties.sellers.heading)}
      {parties.sellers.people.map((person, index) => (
        <Person key={index} person={person} />
      ))}
    </div>
  ) : null;
  const buyers = parties.buyers ? (
    <div data-party="buyers">
      {heading(parties.buyers.heading)}
      {parties.buyers.mode ? (
        <p style={line(14, 21, { margin: "0 0 8px" })}>{parties.buyers.mode}</p>
      ) : null}
      {parties.buyers.sci ? (
        <div style={{ margin: "0 0 12px" }}>
          {parties.buyers.sci.name ? (
            <p style={line(16, 22, { fontWeight: 700 })}>{parties.buyers.sci.name}</p>
          ) : null}
          {parties.buyers.sci.lines.map((text) => (
            <p key={text} style={line(14, 21, { color: MUTED })}>
              {text}
            </p>
          ))}
        </div>
      ) : null}
      {parties.buyers.people.map((person, index) => (
        <Person key={index} person={person} />
      ))}
    </div>
  ) : null;
  return (
    <Block id="parties" title={t.parties.title}>
      {sellers && buyers ? (
        <Columns
          widths={[INNER / 2, INNER / 2]}
          block="parties"
          divider
          cells={[{ content: sellers }, { content: buyers }]}
        />
      ) : (
        (sellers ?? buyers)
      )}
    </Block>
  );
}

/** The pieces: their number, the label of their type, their date on the right when known. */
function Pieces({ pieces }: { pieces: readonly NotaryFileEmailPiece[] }) {
  const cell: CSSProperties = { padding: "10px 0", fontFamily: FONT, verticalAlign: "top" };
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="pieces"
      style={{ width: "100%", margin: "0 0 8px", borderCollapse: "collapse" }}
    >
      <tbody>
        {pieces.map((piece, index) => {
          const border = index > 0 ? `1px solid ${LINE}` : undefined;
          return (
            <tr key={`${piece.number}-${index}`} data-fact="line">
              <td width={36} data-fact="cell" style={{ ...cell, width: "36px", borderTop: border }}>
                <span style={line(14, 22, { fontWeight: 700, color: MUTED })}>{piece.number}</span>
              </td>
              <td
                data-fact="cell"
                style={{
                  ...cell,
                  borderTop: border,
                  overflowWrap: "anywhere",
                  wordBreak: "break-word",
                }}
              >
                <span style={line(15, 22, { fontWeight: 600 })}>{piece.label}</span>
                {piece.replaces ? (
                  <span style={line(13, 22, { color: MUTED })}>
                    {" · "}
                    {t.replaced}
                  </span>
                ) : null}
              </td>
              <td
                align="right"
                style={{ ...cell, paddingLeft: "12px", borderTop: border, textAlign: "right" }}
              >
                {piece.date ? (
                  <span style={line(14, 22, { color: MUTED, whiteSpace: "nowrap" })}>
                    {piece.date}
                  </span>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function NotaryFileEmail({
  notaryName,
  sellerName,
  address,
  view,
  count,
  validUntil,
  url,
  siteUrl,
  pieces = [],
  completed = null,
}: NotaryFileEmailProps) {
  const preview = completed
    ? t.completed.text(sellerName, address, completed.added.length)
    : t.text(sellerName, address, count);
  return (
    <EmailLayout
      preview={preview}
      title={completed ? t.completed.title : null}
      siteUrl={siteUrl}
      width={WIDTH}
      headerAside={t.header(view.reference)}
      headStyle={HEAD_STYLE}
      why={t.why(sellerName)}
      preferences={false}
      signatureStrong
      more={
        <>
          {view.offer ? <Offer offer={view.offer} /> : null}
          {view.parties ? <Parties parties={view.parties} /> : null}
          {pieces.length > 0 ? (
            <Block id="pieces" title={t.piecesTitle}>
              <Pieces pieces={pieces} />
            </Block>
          ) : null}
          <div style={{ borderTop: `1px solid ${LINE}`, margin: "0 0 16px" }} />
          <Text style={{ ...emailText, margin: "0 0 8px" }}>{t.missing}</Text>
        </>
      }
    >
      <Text style={emailText}>{t.greeting(notaryName)}</Text>
      <Text style={emailText}>
        {completed
          ? t.completed.intro(sellerName, completed.added.length)
          : t.intro(sellerName, view.noun)}
      </Text>
      {completed && completed.added.length > 0 ? (
        <div data-section="added">
          <EmailSubheading>{t.completed.added}</EmailSubheading>
          <Pieces pieces={completed.added} />
        </div>
      ) : null}
      <Card
        view={view}
        address={address}
        url={url}
        access={t.access(count, validUntil)}
        note={
          completed ? `${t.completed.sameLink(completed.sentOn)} ${t.doNotForward}` : t.personal
        }
      />
    </EmailLayout>
  );
}
