import { Fragment, type ReactNode } from "react";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frLegal } from "@/lib/i18n/sections/legal";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { emails: frEmails, legal: frLegal } as const;

// Common template of the emails (docs/DESIGN.md 14, SPEC-V2 section 18), in
// the brand of the site since 2026-11-23 (charte D, DECISIONS.md), in blocks
// since the « Refonte des e-mails » (avenant n° 2, DECISIONS.md 2026-12-08):
// the band in the gradient of the brand with the white logo of Leenkey (a
// PNG: mail clients show no SVG; the gradient since 2026-12-09, Cédric),
// then the essential (the title, what happened, the key facts, the button),
// then what complements it, then the details and the contractual mentions,
// smaller, on their own tinted block, at the bottom of the card. Then the
// footer: the notification settings and the legal identity.
//
// For every mail client: tables and inline styles only (no flex, no grid, no
// style sheet), 600 px at most, one column that reads at 390 px, an explicit
// background behind every text (a client in dark mode that recolours a
// transparent zone leaves no white text on white), Sora with an Arial
// fallback (mail clients rarely load a web font). Colours of the palette
// (DESIGN.md 2.1).

const t = fr.emails;

const FONT = "Sora, Arial, Helvetica, sans-serif";
const INK = "#0F172A";
const INK_2 = "#334155";
const MUTED = "#5B6880";
// The band of the header (Cédric, DECISIONS.md 2026-12-09): the gradient of
// the brand under white, as the V1 emails had it, the white logo on it.
export const HEADER_BLUE = "#2563EB";
export const HEADER_GRADIENT = "linear-gradient(135deg, #2563EB, #7C3AED)";
// Under white text: the AA tones of the gradient (DESIGN.md 2.1).
const BUTTON_BLUE = "#2563EB";
const BUTTON_GRADIENT = "linear-gradient(90deg, #2563EB, #7C3AED)";
// Small coloured texts and marks: the indigo of the brand.
const BLUE = "#4338CA";
const BLUE_TINT = "#EEF2FF";
const LINE = "#E2E8F0";
const PANEL = "#F8FAFC";
const BACKGROUND = "#F1F5F9";
const WHITE = "#FFFFFF";

/** Horizontal padding of the card: 318 px of text are left on a phone of 390 px. */
const GUTTER = "28px";

/** The logo of the header (public/brand/logo-email.png, drawn at twice this size). */
export const EMAIL_LOGO = { path: "/brand/logo-email.png", width: 124, height: 32 } as const;

export const emailText = { margin: "0 0 16px", fontSize: "15px", lineHeight: "1.6", color: INK };
/** A text of the details block: smaller, and a step back from the essential. */
export const emailSmallText = {
  margin: "0 0 12px",
  fontSize: "13px",
  lineHeight: "1.55",
  color: INK_2,
};

/**
 * Options of render() for the plain text version: the titles keep their case
 * (html-to-text writes them in capitals by default, DESIGN.md 16), and a key
 * fact reads « Libellé : valeur » on one line.
 */
export const EMAIL_PLAIN_TEXT = {
  plainText: true,
  htmlToTextOptions: {
    formatters: {
      lkFactLabel: (
        elem: { children: unknown[] },
        walk: (nodes: unknown[], builder: unknown) => void,
        builder: { addInline: (text: string, options?: { noWordTransform?: boolean }) => void },
      ) => {
        walk(elem.children, builder);
        builder.addInline("\u00A0: ", { noWordTransform: true });
      },
      // A cell of a row read on one line: a space after it.
      lkFactCell: (
        elem: { children: unknown[] },
        walk: (nodes: unknown[], builder: unknown) => void,
        builder: { addInline: (text: string, options?: { noWordTransform?: boolean }) => void },
      ) => {
        walk(elem.children, builder);
        builder.addInline(" ", { noWordTransform: true });
      },
    },
    selectors: [
      ...["h1", "h2", "h3"].map((selector) => ({ selector, options: { uppercase: false } })),
      { selector: "[data-fact=label]", format: "lkFactLabel" },
      { selector: "[data-fact=value]", format: "inline" },
      { selector: "[data-fact=note]", format: "block" },
      // A fact on a row of cells (the card of the email to the notary): one line.
      { selector: "[data-fact=line]", format: "block" },
      { selector: "[data-fact=cell]", format: "lkFactCell" },
    ],
  },
} as const;
export const emailLink = { color: BLUE, textDecoration: "underline" };
/** The words of another person (the excerpt of a message), set apart on the blue tint. */
export const emailQuote = {
  ...emailText,
  padding: "12px 16px",
  borderLeft: `3px solid ${BLUE}`,
  backgroundColor: BLUE_TINT,
};

export type EmailLayoutProps = {
  /** Line shown by the inbox after the subject. */
  preview: string;
  /** The title of the email; null when the band of the header says it (`headerAside`). */
  title: string | null;
  /** Address of the site, for the logo and the links of the footer. */
  siteUrl: string;
  action?: { href: string; label: string };
  /** A notification for the team of Leenkey: its own footer, no preferences. */
  internal?: boolean;
  /** Why the recipient gets it, when they do not sell (a buyer, L1-22). */
  why?: string;
  /**
   * The link to the notification settings, under `why`; none for a person
   * without an account (the notary of a seller, DECISIONS.md 2026-12-10).
   */
  preferences?: boolean;
  /** The essential: what happened and its key facts, before the button. */
  children: ReactNode;
  /** What complements it, after the button. */
  more?: ReactNode;
  /** The details and the contractual mentions, last, on their own block. */
  details?: { title: string; content: ReactNode };
  /**
   * The width of the card on a computer, 600 px by default. Wider (the email
   * to the notary, 680 px), the card is also held at that width in Outlook on
   * Windows, which ignores max-width, by a table only it reads (MsoTable,
   * written by withOutlookTables).
   */
  width?: number;
  /** The signature in bold (the email to the notary). */
  signatureStrong?: boolean;
  /** A short text on the right of the band of the header (« Dossier de vente · LK-0015 »). */
  headerAside?: string;
  /** Styles for the clients that read them (media queries); none by default. */
  headStyle?: string;
};

export function EmailLayout({
  preview,
  title,
  siteUrl,
  action,
  internal = false,
  why = t.footer.why,
  preferences = true,
  children,
  more,
  details,
  width = 600,
  signatureStrong = false,
  headerAside,
  headStyle,
}: EmailLayoutProps) {
  const outlookWidth = width !== 600;
  return (
    <Html lang="fr">
      <Head>
        {/* Light only: the colours are chosen for it (dark mode keeps them). */}
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        {headStyle ? <style>{headStyle}</style> : null}
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{ margin: 0, padding: "24px 8px", backgroundColor: BACKGROUND, fontFamily: FONT }}
      >
        {outlookWidth ? <MsoTable width={width} align="center" /> : null}
        <Container
          style={{
            maxWidth: `${width}px`,
            backgroundColor: WHITE,
            borderRadius: "16px",
            overflow: "hidden",
          }}
        >
          {/* The band of the brand: the gradient, over its solid blue for the
              clients that drop gradients (Outlook on Windows reads the
              bgcolor attribute and ignores background-image). */}
          <table
            role="presentation"
            width="100%"
            cellPadding={0}
            cellSpacing={0}
            bgcolor={HEADER_BLUE}
            data-block="header"
            style={{
              width: "100%",
              borderCollapse: "collapse",
              backgroundColor: HEADER_BLUE,
              backgroundImage: HEADER_GRADIENT,
            }}
          >
            <tbody>
              <tr>
                <td
                  style={
                    headerAside
                      ? // Two cells: the gradient of the table runs under both, without a seam.
                        { padding: `20px 0 20px ${GUTTER}` }
                      : {
                          padding: `20px ${GUTTER}`,
                          backgroundColor: HEADER_BLUE,
                          backgroundImage: HEADER_GRADIENT,
                        }
                  }
                >
                  <Img
                    src={`${siteUrl}${EMAIL_LOGO.path}`}
                    width={EMAIL_LOGO.width}
                    height={EMAIL_LOGO.height}
                    alt={t.logoAlt}
                    style={{
                      display: "block",
                      border: 0,
                      color: WHITE,
                      fontFamily: FONT,
                      fontSize: "20px",
                      fontWeight: 700,
                    }}
                  />
                </td>
                {headerAside ? (
                  <td
                    align="right"
                    style={{
                      padding: `20px ${GUTTER} 20px 12px`,
                      color: WHITE,
                      fontFamily: FONT,
                      fontSize: "14px",
                      lineHeight: "20px",
                      fontWeight: 700,
                      textAlign: "right",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {headerAside}
                  </td>
                ) : null}
              </tr>
            </tbody>
          </table>
          <Section
            data-block="essential"
            style={{ padding: `28px ${GUTTER} 8px`, backgroundColor: WHITE }}
          >
            {title !== null ? (
              <Heading
                as="h1"
                style={{
                  margin: "0 0 16px",
                  fontSize: "24px",
                  lineHeight: "1.25",
                  fontWeight: 700,
                  color: INK,
                }}
              >
                {title}
              </Heading>
            ) : null}
            {children}
            {action ? <EmailButton href={action.href} label={action.label} /> : null}
          </Section>
          {more ? (
            <Section
              data-block="more"
              style={{ padding: `8px ${GUTTER} 0`, backgroundColor: WHITE }}
            >
              {more}
            </Section>
          ) : null}
          <Section style={{ padding: `8px ${GUTTER} 28px`, backgroundColor: WHITE }}>
            <Text
              style={
                signatureStrong
                  ? { ...emailText, margin: 0, fontWeight: 700 }
                  : { ...emailText, margin: 0 }
              }
            >
              {t.signature}
            </Text>
          </Section>
          {details ? (
            <Section
              data-block="details"
              style={{
                padding: `20px ${GUTTER} 12px`,
                backgroundColor: PANEL,
                borderTop: `1px solid ${LINE}`,
              }}
            >
              <Heading
                as="h2"
                style={{
                  margin: "0 0 12px",
                  fontSize: "14px",
                  lineHeight: "1.4",
                  fontWeight: 700,
                  color: INK,
                }}
              >
                {details.title}
              </Heading>
              {details.content}
            </Section>
          ) : null}
        </Container>
        <Container style={{ maxWidth: `${width}px`, padding: `16px ${GUTTER} 0` }}>
          <Text style={{ margin: "0 0 8px", fontSize: "12px", lineHeight: "1.5", color: MUTED }}>
            {internal ? (
              t.footer.internal
            ) : (
              <>
                {why}
                {preferences ? (
                  <>
                    {" "}
                    <Link
                      href={`${siteUrl}/compte/notifications`}
                      style={{ color: MUTED, textDecoration: "underline" }}
                    >
                      {t.footer.preferences}
                    </Link>
                  </>
                ) : null}
              </>
            )}
          </Text>
          <Text
            style={{
              margin: 0,
              paddingTop: "8px",
              borderTop: `1px solid ${LINE}`,
              fontSize: "12px",
              lineHeight: "1.5",
              color: MUTED,
            }}
          >
            {fr.legal.company} · {fr.legal.address}
          </Text>
        </Container>
        {outlookWidth ? <MsoEnd /> : null}
      </Body>
    </Html>
  );
}

/** The primary button: a pill in the gradient of the brand, over a solid blue. */
export function EmailButton({ href, label }: { href: string; label: string }) {
  return (
    <Button
      href={href}
      style={{
        display: "inline-block",
        margin: "4px 0 20px",
        padding: "14px 28px",
        borderRadius: "999px",
        backgroundColor: BUTTON_BLUE,
        backgroundImage: BUTTON_GRADIENT,
        color: WHITE,
        fontSize: "15px",
        fontWeight: 600,
        lineHeight: "20px",
        textDecoration: "none",
      }}
    >
      {label}
    </Button>
  );
}

export type EmailFact = {
  label: string;
  value: ReactNode;
  /** An amount or a date that matters: large and bold. */
  strong?: boolean;
  /** A short line under the value (« jusqu'au 2 novembre 2027 »). */
  note?: string | null;
};

/**
 * The property of an email (DECISIONS.md 2026-12-09): its line (« Appartement
 * · 3 pièces · Épinay-sur-Orge ») with what the email said of it until then
 * (the title of its listing, its reference) under it; without a line, what
 * the email said of it, as before. Null when there is nothing to say.
 */
export function propertyFact(
  line: string | null | undefined,
  said: string | null | undefined,
): EmailFact | null {
  const shown = line?.trim() || null;
  const before = said?.trim() || null;
  if (!shown) return before ? { label: t.facts.property, value: before } : null;
  return {
    label: t.facts.property,
    value: shown,
    note: before && before !== shown ? before : null,
  };
}

/**
 * The key facts of an email (the amount, the date, the property, the plan),
 * one per row, the label above its value: one column, read at a glance on a
 * phone. In the plain text, « Libellé : valeur ».
 */
export function EmailFacts({ items }: { items: readonly (EmailFact | null | false)[] }) {
  const facts = items.filter((item): item is EmailFact => Boolean(item));
  if (facts.length === 0) return null;
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      data-block="facts"
      style={{
        width: "100%",
        margin: "0 0 20px",
        borderCollapse: "separate",
        backgroundColor: PANEL,
        border: `1px solid ${LINE}`,
        borderRadius: "12px",
      }}
    >
      <tbody>
        {facts.map((fact, index) => (
          <tr key={`${fact.label}-${index}`}>
            <td
              data-fact="row"
              style={{
                padding: "12px 16px",
                borderTop: index > 0 ? `1px solid ${LINE}` : undefined,
                fontFamily: FONT,
              }}
            >
              <p style={{ margin: 0 }}>
                <span
                  data-fact="label"
                  style={{
                    display: "block",
                    fontSize: "12px",
                    lineHeight: "1.4",
                    fontWeight: 600,
                    color: MUTED,
                  }}
                >
                  {fact.label}
                </span>
                <span
                  data-fact="value"
                  style={{
                    display: "block",
                    marginTop: "2px",
                    fontSize: fact.strong ? "20px" : "16px",
                    lineHeight: "1.35",
                    fontWeight: fact.strong ? 700 : 600,
                    color: INK,
                  }}
                >
                  {fact.value}
                </span>
                {fact.note ? (
                  <span
                    data-fact="note"
                    style={{
                      display: "block",
                      marginTop: "2px",
                      fontSize: "13px",
                      lineHeight: "1.45",
                      color: INK_2,
                    }}
                  >
                    {fact.note}
                  </span>
                ) : null}
              </p>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * A list of short items (the services a plan includes, keeps or stops, the
 * documents to check): a title, then a bullet list. Real list items: a screen
 * reader counts them, the plain text writes them one per line.
 */
export function EmailList({
  title,
  items,
  muted = false,
}: {
  title?: string | null;
  items: readonly ReactNode[];
  /** What stops: the items a step back, in the secondary ink. */
  muted?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <>
      {title ? <EmailSubheading>{title}</EmailSubheading> : null}
      <ul
        data-block="list"
        style={{ margin: "0 0 16px 22px", padding: 0, color: muted ? INK_2 : INK }}
      >
        {items.map((item, index) => (
          <li
            key={index}
            style={{
              margin: "0 0 6px",
              paddingLeft: "2px",
              fontSize: "15px",
              lineHeight: "1.5",
              color: muted ? INK_2 : INK,
            }}
          >
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The title of a block of the email (« Ce que comprend votre formule »). */
export function EmailSubheading({ children }: { children: ReactNode }) {
  return (
    <Heading
      as="h2"
      style={{
        margin: "8px 0 8px",
        fontSize: "17px",
        lineHeight: "1.4",
        fontWeight: 700,
        color: INK,
      }}
    >
      {children}
    </Heading>
  );
}

/** Where to contest a decision of the team: a sentence around a mailto link. */
export function EmailContest({
  contest,
  email,
}: {
  contest: { before: string; after: string };
  email: string;
}) {
  return (
    <Text style={emailText}>
      {contest.before}
      <Link href={`mailto:${email}`} style={emailLink}>
        {email}
      </Link>
      {contest.after}
    </Text>
  );
}

/**
 * The motive of a decision, set apart in the email. Its line breaks become
 * <br />: every mail client shows them, and the plain text keeps them.
 */
export function EmailQuote({ label, text }: { label: string; text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <Section
      style={{
        margin: "0 0 16px",
        padding: "12px 16px",
        borderLeft: `4px solid ${BLUE}`,
        backgroundColor: BLUE_TINT,
        borderRadius: "8px",
      }}
    >
      <Text style={{ margin: "0 0 4px", fontSize: "13px", fontWeight: 600, color: INK }}>
        {label}
      </Text>
      <Text style={{ margin: 0, fontSize: "15px", lineHeight: "1.6", color: INK }}>
        {lines.map((line, index) => (
          <Fragment key={index}>
            {index > 0 ? <br /> : null}
            {line}
          </Fragment>
        ))}
      </Text>
    </Section>
  );
}

// Outlook on Windows (the Word engine) ignores max-width and inline-block:
// the hybrid layouts give it tables of fixed widths in conditional comments
// that only it reads (« ghost tables »). React writes no comment, so a
// component marks their place with an empty <i data-mso> and
// withOutlookTables() writes them into the HTML once rendered. Without that
// step the marks are empty elements that show nothing: the email reads as on
// every other client.

const MSO_MARK = /<i data-mso="(table|cell|end)(?:-(\d+))?(?:-(\d+))?(?:-(center))?"><\/i>/g;

/** Opens an Outlook table `width` wide, with a first cell `first` wide (all of it by default). */
export function MsoTable({
  width,
  first = width,
  align,
}: {
  width: number;
  first?: number;
  align?: "center";
}) {
  return <i data-mso={`table-${width}-${first}${align ? `-${align}` : ""}`} />;
}

/** The next cell of an Outlook table, `width` wide. */
export function MsoCell({ width }: { width: number }) {
  return <i data-mso={`cell-${width}`} />;
}

/** Closes an Outlook table. */
export function MsoEnd() {
  return <i data-mso="end" />;
}

/** The HTML of an email with the tables for Outlook written where MsoTable, MsoCell and MsoEnd stand. */
export function withOutlookTables(html: string): string {
  return html.replace(
    MSO_MARK,
    (_mark, kind: string, width?: string, first?: string, align?: string) => {
      if (kind === "table") {
        return `<!--[if mso]><table role="presentation" width="${width}"${align ? ` align="${align}"` : ""} cellpadding="0" cellspacing="0" border="0"><tr><td width="${first ?? width}" valign="top"><![endif]-->`;
      }
      if (kind === "cell")
        return `<!--[if mso]></td><td width="${width}" valign="top"><![endif]-->`;
      return "<!--[if mso]></td></tr></table><![endif]-->";
    },
  );
}
