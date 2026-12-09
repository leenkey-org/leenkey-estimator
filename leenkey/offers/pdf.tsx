import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { frOffer } from "@/lib/i18n/sections/offer";
import type { DocumentBlock, OfferDocument } from "./document";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { offer: frOffer } as const;

// The PDF of an offer (SPEC-V2 13, docs/DESIGN.md 14): A4, margins of 20 mm,
// the title « OFFRE D'ACHAT LEENKEY », the seven sections and the notice of
// the document (leenkey/offers/document.ts), the logo of Leenkey at the top
// (Cédric, DECISIONS.md 2026-12-09), a blue rule under the header, reference,
// version and page at the foot. The technical sheet of a visit is drawn by
// the same engine, in its compact layout: one page. Drawn from the frozen offer each
// time it is asked for (DECISIONS.md 2026-11-13, L2-03): no file a client
// could replace. Fonts embedded (leenkey/offers/fonts, OFL): Sora (Latin and
// Latin Extended), then Noto Sans for the letters Sora does not draw
// (Vietnamese, the rest of the Latin script): a name is never mangled. The
// form takes Latin letters only (lib/validations/offer.ts, `drawable`).

const FONTS = path.join(process.cwd(), "leenkey/offers/fonts");
Font.register({
  family: "Sora",
  fonts: [
    { src: path.join(FONTS, "Sora-400.ttf"), fontWeight: 400 },
    { src: path.join(FONTS, "Sora-600.ttf"), fontWeight: 600 },
    { src: path.join(FONTS, "Sora-700.ttf"), fontWeight: 700 },
  ],
});
Font.register({
  family: "Noto Sans",
  fonts: [
    { src: path.join(FONTS, "NotoSans-400.ttf"), fontWeight: 400 },
    { src: path.join(FONTS, "NotoSans-700.ttf"), fontWeight: 600 },
    { src: path.join(FONTS, "NotoSans-700.ttf"), fontWeight: 700 },
  ],
});
/** The files of the fonts, in the order they are tried (tests: what they draw). */
export const PDF_FONT_FILES = ["Sora-400.ttf", "NotoSans-400.ttf"].map((file) =>
  path.join(FONTS, file),
);
/**
 * The logo of the header (public/brand/logo-pdf.png, npm run pdf:logo): the
 * engine draws no SVG. Read from the disk like the fonts, so declared in
 * PDF_FILES (next.config.ts): without it the route fails on Vercel only.
 */
export const PDF_LOGO_FILE = path.join(process.cwd(), "public/brand/logo-pdf.png");
let logo: Buffer | null = null;
const logoData = () => (logo ??= readFileSync(PDF_LOGO_FILE));
/** 620 × 160 pixels, shown at 93 × 24 points. */
const LOGO = { width: 93, height: 24 } as const;

// A word is never cut: an amount, a name, a reference stay whole.
Font.registerHyphenationCallback((word) => [word]);

// The blue of the PDF until Cédric confirms the charte for it (CLAUDE.md 16, Q65).
const BLUE = "#1156FC";
const INK = "#0F1E35";
const INK_2 = "#5B6474";
const TINT = "#EEF3FF";
const MARGIN = 56.7; // 20 mm
const A4_HEIGHT = 841.89;
/**
 * The top of the line at the foot of each page, `fromBottom` points above the
 * edge. Placed from the top: a fixed block placed with « bottom » is never
 * drawn by this version of the engine (the reference and the page number were
 * missing from every PDF, found on 2026-12-09).
 */
const footerTop = (fromBottom: number) => A4_HEIGHT - fromBottom - 12;

const styles = StyleSheet.create({
  page: {
    paddingTop: MARGIN,
    paddingHorizontal: MARGIN,
    paddingBottom: MARGIN + 18,
    fontFamily: ["Sora", "Noto Sans"],
    fontSize: 10,
    lineHeight: 1.5,
    color: INK,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  logo: { width: LOGO.width, height: LOGO.height },
  metas: { alignItems: "flex-end", paddingLeft: 16, flexShrink: 1 },
  title: { fontSize: 18, fontWeight: 700, lineHeight: 1.25 },
  meta: { fontSize: 9, color: INK_2, textAlign: "right" },
  rule: { marginTop: 10, marginBottom: 6, height: 2, backgroundColor: BLUE },
  section: { marginTop: 14 },
  sectionTitle: { fontSize: 12, fontWeight: 700, marginBottom: 5 },
  subtitle: { fontWeight: 600, marginTop: 6, marginBottom: 2 },
  row: { flexDirection: "row", marginBottom: 2 },
  label: { width: "38%", color: INK_2, paddingRight: 8 },
  value: { width: "62%", fontWeight: 600 },
  text: { marginBottom: 3 },
  strong: { fontSize: 16, fontWeight: 700, marginVertical: 3 },
  check: { flexDirection: "row", marginBottom: 3 },
  box: {
    width: 8,
    height: 8,
    marginTop: 3.5,
    marginRight: 7,
    borderWidth: 1,
    borderColor: BLUE,
    backgroundColor: BLUE,
  },
  checkText: { flex: 1 },
  notice: {
    marginTop: 18,
    padding: 12,
    borderWidth: 1.5,
    borderColor: BLUE,
    backgroundColor: TINT,
    borderRadius: 4,
  },
  noticeTitle: { fontSize: 11, fontWeight: 700, marginBottom: 4 },
  footer: {
    position: "absolute",
    left: MARGIN,
    right: MARGIN,
    top: footerTop(MARGIN - 18),
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: INK_2,
  },
});

// The compact layout (technical sheet of a visit): the same document on one
// page of A4, smaller type and spacing, the rows in two columns. Each style
// here overrides the regular one of the same name.
const COMPACT_MARGIN = 36.85; // 13 mm
const compact = StyleSheet.create({
  page: {
    paddingTop: COMPACT_MARGIN,
    paddingHorizontal: COMPACT_MARGIN + 2.85, // 14 mm
    paddingBottom: COMPACT_MARGIN + 14,
    fontSize: 8.5,
    lineHeight: 1.35,
  },
  header: { marginBottom: 6 },
  title: { fontSize: 14 },
  meta: { fontSize: 8 },
  rule: { marginTop: 6, marginBottom: 2 },
  section: { marginTop: 8 },
  sectionTitle: { fontSize: 10, marginBottom: 3 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "50%", flexDirection: "row", marginBottom: 2, paddingRight: 12 },
  label: { width: "44%", color: INK_2, paddingRight: 6 },
  value: { width: "56%", fontWeight: 600 },
  notice: { marginTop: 10, padding: 8, borderWidth: 1 },
  noticeTitle: { fontSize: 9, marginBottom: 2 },
  text: { fontSize: 8, marginBottom: 2 },
  footer: {
    left: COMPACT_MARGIN + 2.85,
    right: COMPACT_MARGIN + 2.85,
    top: footerTop(COMPACT_MARGIN - 14),
  },
});

// Sora has no narrow no-break space (U+202F, lib/format.ts): a no-break space.
const clean = (text: string) => text.replace(/\u202F/g, "\u00A0");

function Block({ block, dense }: { block: DocumentBlock; dense: boolean }) {
  switch (block.kind) {
    case "rows":
      if (dense) {
        return (
          <View style={compact.grid}>
            {block.rows.map((row) => (
              <View key={row.label} style={compact.cell} wrap={false}>
                <Text style={compact.label}>{clean(row.label)}</Text>
                <Text style={compact.value}>{clean(row.value)}</Text>
              </View>
            ))}
          </View>
        );
      }
      return (
        <View>
          {block.rows.map((row) => (
            <View key={row.label} style={styles.row} wrap={false}>
              <Text style={styles.label}>{clean(row.label)}</Text>
              <Text style={styles.value}>{clean(row.value)}</Text>
            </View>
          ))}
        </View>
      );
    case "subtitle":
      return (
        <Text style={styles.subtitle} minPresenceAhead={30}>
          {clean(block.text)}
        </Text>
      );
    case "strong":
      return <Text style={styles.strong}>{clean(block.text)}</Text>;
    case "checks":
      return (
        <View>
          {block.items.map((item) => (
            <View key={item} style={styles.check} wrap={false}>
              <View style={styles.box} />
              <Text style={styles.checkText}>{clean(item)}</Text>
            </View>
          ))}
        </View>
      );
    case "text":
      return <Text style={styles.text}>{clean(block.text)}</Text>;
  }
}

function OfferPdf({ document }: { document: OfferDocument }) {
  const dense = document.layout === "compact";
  // The regular style, and the compact one over it.
  const style = <K extends keyof typeof styles & keyof typeof compact>(key: K) =>
    dense ? [styles[key], compact[key]] : styles[key];
  return (
    <Document title={`${document.title} ${document.footer}`} author="Leenkey" language="fr-FR">
      <Page size="A4" style={style("page")}>
        <View style={style("header")}>
          {/* A PDF image has no text alternative: the title says the document. */}
          <Image style={styles.logo} src={{ data: logoData(), format: "png" }} />
          <View style={styles.metas}>
            {document.meta.map((line) => (
              <Text key={line} style={style("meta")}>
                {clean(line)}
              </Text>
            ))}
          </View>
        </View>
        <Text style={style("title")}>{document.title}</Text>
        <View style={style("rule")} />
        {document.sections.map((section) => (
          <View key={section.number} style={style("section")}>
            <Text style={style("sectionTitle")} minPresenceAhead={40}>
              {section.number}. {clean(section.title)}
            </Text>
            {section.blocks.map((block, index) => (
              <Block key={index} block={block} dense={dense} />
            ))}
          </View>
        ))}
        <View style={style("notice")} wrap={false}>
          <Text style={style("noticeTitle")}>{clean(document.notice.title)}</Text>
          {document.notice.paragraphs.map((paragraph) => (
            <Text key={paragraph} style={style("text")}>
              {clean(paragraph)}
            </Text>
          ))}
        </View>
        <View style={style("footer")} fixed>
          <Text>{clean(document.footer)}</Text>
          <Text
            render={({ pageNumber, totalPages }) => fr.offer.document.page(pageNumber, totalPages)}
          />
        </View>
      </Page>
    </Document>
  );
}

/** The PDF of a document, as bytes. */
export function renderOfferPdf(document: OfferDocument): Promise<Buffer> {
  return renderToBuffer(<OfferPdf document={document} />);
}
