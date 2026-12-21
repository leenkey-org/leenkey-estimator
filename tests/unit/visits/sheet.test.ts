import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { NO_ENERGY } from "@/leenkey/listings/energy-mentions";
import {
  buildVisitSheet,
  sheetAvailable,
  sheetShowsAddress,
  sheetVisitDate,
  visitSheetFileName,
  visitSheetPath,
  type SheetListing,
  type SheetVisit,
} from "@/leenkey/visits/sheet";
import { frEmails } from "@/lib/i18n/sections/emails";
import { frVisits } from "@/lib/i18n/sections/visits";

// The technical sheet of the property of a booked visit (DECISIONS.md
// 2026-11-24): who has one, who reads the exact address on it, and what it
// says: the listing page, only what has a value, never the number nor the
// date of the DPE.

vi.mock("server-only", () => ({}));

const plain = (value: string) => value.replace(/[\u00a0\u202f]/g, " ");

const flat: SheetListing = {
  reference: "LK-0001",
  title: "Appartement 3 pièces lumineux",
  priceCents: 28_500_000,
  city: "Savigny-sur-Orge",
  postalCode: "91600",
  type: "appartement",
  surfaceM2: 68,
  carrezM2: 66.4,
  rooms: 3,
  bedrooms: 2,
  floor: 2,
  floorsTotal: 4,
  hasElevator: true,
  hasBalcony: true,
  hasTerrace: false,
  hasGarden: false,
  hasParking: null,
  hasCellar: true,
  orientation: null,
  buildYear: 1998,
  isNewBuild: false,
  dpe: "D",
  ges: "C",
  heating: "Gaz, chauffage individuel",
  chargesMonthlyCents: 18_000,
  propertyTaxYearlyCents: 110_000,
  coproLots: 42,
  energy: {
    ...NO_ENERGY,
    costMinCents: 110_000,
    costMaxCents: 150_000,
    priceYear: 2023,
    kwhM2Year: 215,
    gesKgM2Year: 28,
  },
};

/** Every characteristic filled, the class and costs that bring every mention. */
const richFlat: SheetListing = {
  ...flat,
  title: "Appartement familial de 4 pièces avec balcon, cave et parking en résidence",
  priceCents: 41_950_000,
  surfaceM2: 92,
  carrezM2: 89.6,
  rooms: 4,
  bedrooms: 3,
  floor: 5,
  floorsTotal: 6,
  hasTerrace: true,
  hasParking: true,
  orientation: "Sud-Ouest",
  dpe: "F",
  ges: "E",
  heating: "Gaz, chauffage collectif avec radiateurs à robinets thermostatiques",
  chargesMonthlyCents: 32_500,
  propertyTaxYearlyCents: 185_000,
  coproLots: 128,
  energy: {
    ...flat.energy,
    costMinCents: 215_000,
    costMaxCents: 291_000,
    kwhM2Year: 342,
    gesKgM2Year: 61,
    excessive: true,
  },
};

const richHouse: SheetListing = {
  ...richFlat,
  title: "Maison de 6 pièces avec jardin, terrasse et garage, proche des écoles et de la gare",
  type: "maison",
  priceCents: 58_900_000,
  surfaceM2: 148,
  carrezM2: null,
  rooms: 6,
  bedrooms: 4,
  floor: null,
  floorsTotal: 2,
  hasElevator: false,
  hasBalcony: false,
  hasGarden: true,
  buildYear: 1972,
  coproLots: null,
  chargesMonthlyCents: null,
};

/** Pages of a PDF: its « /Type /Page » objects (not « /Pages »). */
const pagesOf = (pdf: Buffer) =>
  pdf.toString("latin1").match(/\/Type\s*\/Page(?![a-z])/g)?.length ?? 0;
/** Images drawn by a PDF: its image objects. */
const imagesOf = (pdf: Buffer) => pdf.toString("latin1").match(/\/Subtype\s*\/Image/g)?.length ?? 0;

const visit: SheetVisit = {
  startsAt: "2026-11-28T09:30:00Z",
  endsAt: "2026-11-28T10:00:00Z",
  address: { line: "12 rue des Lilas", postalCode: "91600", city: "Savigny-sur-Orge" },
};

const NOW = new Date("2026-11-24T13:00:00Z");

/** Every row of the sheet, « label: value ». */
const rowsOf = (document: ReturnType<typeof buildVisitSheet>) =>
  document.sections.flatMap((section) =>
    section.blocks.flatMap((block) =>
      block.kind === "rows" ? block.rows.map((row) => plain(`${row.label}: ${row.value}`)) : [],
    ),
  );

describe("who has the technical sheet of a visit", () => {
  it("a visit booked and not cancelled: confirmed or done", () => {
    expect(sheetAvailable("confirmed")).toBe(true);
    expect(sheetAvailable("done")).toBe(true);
    expect(sheetAvailable("cancelled")).toBe(false);
    expect(sheetAvailable("requested")).toBe(false);
  });

  it("the exact address as on the page of the visit: the seller, the buyer while it is confirmed", () => {
    expect(sheetShowsAddress("seller", "confirmed")).toBe(true);
    expect(sheetShowsAddress("seller", "done")).toBe(true);
    expect(sheetShowsAddress("buyer", "confirmed")).toBe(true);
    expect(sheetShowsAddress("buyer", "done")).toBe(false);
    expect(sheetShowsAddress("buyer", "cancelled")).toBe(false);
    expect(sheetShowsAddress("admin", "confirmed")).toBe(false);
  });

  it("its address on the site and the name of its file", () => {
    expect(visitSheetPath("v1")).toBe("/visites/v1/fiche-technique");
    expect(visitSheetFileName("LK-0001")).toBe("fiche-technique-LK-0001.pdf");
    // Nothing that would break the header of the response.
    expect(visitSheetFileName('LK"\r\n0002')).toBe("fiche-technique-LK0002.pdf");
  });
});

describe("what the technical sheet says", () => {
  it("the property, the visit with its year, then the characteristics of the listing page", () => {
    const document = buildVisitSheet(flat, visit, NOW);
    expect(document.title).toBe("FICHE TECHNIQUE DU BIEN");
    expect(document.meta.map(plain)).toEqual([
      "Référence de l'annonce : LK-0001",
      "Fiche établie le 24/11/2026 à 14:00",
    ]);
    expect(document.footer).toBe("LK-0001 · Fiche technique");
    expect(document.sections.map((section) => `${section.number}. ${section.title}`)).toEqual([
      "1. Le bien",
      "2. La visite",
      "3. Caractéristiques",
      "4. Énergie",
      "5. Coûts et copropriété",
    ]);
    const rows = rowsOf(document);
    expect(rows).toEqual(
      expect.arrayContaining([
        "Annonce: Appartement 3 pièces lumineux",
        "Prix: 285 000 €",
        "Commune: 91600 Savigny-sur-Orge",
        "Date et heure: Samedi 28 novembre 2026 à 10 h 30 (10 h 30 – 11 h)",
        "Adresse: 12 rue des Lilas, 91600 Savigny-sur-Orge",
        "Chauffage: Gaz, chauffage individuel",
      ]),
    );
    const text = rows.join("\n");
    expect(text).toMatch(/68 m²/);
    expect(text).toMatch(/1998/);
    expect(text).toMatch(/42/);
    // Per year, with the monthly equivalent (DECISIONS.md 2026-12-20).
    expect(text).toMatch(/2 160 € \/ an \(soit 180 € \/ mois\)/);
    // The figures of the DPE as the listing gives them, beside the classes.
    expect(text).toMatch(/D · 215 kWh/);
    expect(text).toMatch(/C · 28 kg/);
  });

  // Cédric, DECISIONS.md 2026-12-09: the reference is in the header already.
  it("no « Référence » row in « 1. Le bien »: the reference is in the header", () => {
    const document = buildVisitSheet(flat, visit, NOW);
    const property = document.sections[0];
    expect(property?.title).toBe("Le bien");
    expect(JSON.stringify(property)).not.toContain("Référence");
    expect(JSON.stringify(property)).not.toContain("LK-0001");
    expect(plain(document.meta[0] ?? "")).toBe("Référence de l'annonce : LK-0001");
    expect(document.footer).toContain("LK-0001");
    expect(document.layout).toBe("compact");
  });

  it("only what has a value: no « Non renseigné », no row waiting for a document", () => {
    const text = rowsOf(buildVisitSheet(flat, visit, NOW)).join("\n");
    expect(text).not.toContain("Non renseigné");
    expect(text).not.toMatch(/Orientation|Travaux votés|Procédures/);
    for (const section of buildVisitSheet(flat, visit, NOW).sections) {
      expect(section.blocks.every((block) => block.kind !== "rows" || block.rows.length > 0)).toBe(
        true,
      );
    }
  });

  // DECISIONS.md 2026-12-05: on the sheet, never on the listing.
  it("the dispute in the co-ownership said by the seller, in the costs and co-ownership", () => {
    const withDispute = buildVisitSheet(flat, { ...visit, coownershipDispute: true }, NOW);
    const costs = withDispute.sections.find((section) => section.title === "Coûts et copropriété");
    expect(JSON.stringify(costs)).toContain("Litige en cours dans la copropriété");
    expect(rowsOf(withDispute)).toContain("Litige en cours dans la copropriété: Oui");
    expect(rowsOf(buildVisitSheet(flat, { ...visit, coownershipDispute: false }, NOW))).toContain(
      "Litige en cours dans la copropriété: Non",
    );
    expect(
      rowsOf(buildVisitSheet(flat, { ...visit, coownershipDispute: null }, NOW)).join("\n"),
    ).not.toContain("Litige");
  });

  it("without the address for who does not read it on the page of the visit", () => {
    const document = buildVisitSheet(flat, { ...visit, address: null }, NOW);
    const text = JSON.stringify(document);
    expect(text).not.toContain("rue des Lilas");
    expect(rowsOf(document).some((row) => row.startsWith("Adresse"))).toBe(false);
    expect(rowsOf(document)).toContain("Commune: 91600 Savigny-sur-Orge");
  });

  it("the figures of the DPE only when the listing has them (dpe_rules.figures_public)", () => {
    const text = rowsOf(
      buildVisitSheet(
        { ...flat, energy: { ...flat.energy, kwhM2Year: null, gesKgM2Year: null } },
        visit,
        NOW,
      ),
    ).join("\n");
    expect(text).not.toMatch(/kWh|kg CO/);
    expect(text).toMatch(/: D$/m);
  });

  it("the regulatory mentions of the listing page as its notice, and where it comes from", () => {
    const { notice } = buildVisitSheet(
      { ...flat, dpe: "F", energy: { ...flat.energy, excessive: true } },
      visit,
      NOW,
    );
    expect(notice.title).toBe("Informations réglementaires");
    const text = notice.paragraphs.map(plain);
    expect(text[0]).toBe("Logement à consommation énergétique excessive.");
    expect(text[1]).toContain("entre 1 100 € et 1 500 € par an");
    expect(text[2]).toContain("www.georisques.gouv.fr");
    expect(text[3]).toContain("l'annonce en ligne sur Leenkey");
    // Land: the link to Géorisques and the source only.
    const land = buildVisitSheet({ ...flat, type: "terrain" }, visit, NOW);
    expect(land.notice.paragraphs).toHaveLength(2);
    expect(land.sections.map((section) => section.title)).toEqual([
      "Le bien",
      "La visite",
      "Caractéristiques",
      "Coûts",
    ]);
  });

  it("never the number nor the date of the DPE, never a contact detail", () => {
    // The sheet has no field for them: what the listing type does not carry cannot be written.
    const text = JSON.stringify(buildVisitSheet(flat, visit, NOW));
    expect(text).not.toMatch(/numéro|N° ADEME|établi le \d|@|téléphone/i);
  });

  it("writes the date of the visit in Paris, with its year", () => {
    expect(plain(sheetVisitDate("2027-01-02T13:00:00Z", "2027-01-02T13:45:00Z"))).toBe(
      "Samedi 2 janvier 2027 à 14 h (14 h – 14 h 45)",
    );
  });

  it("draws a PDF with the renderer of the offer, the logo of Leenkey at the top", async () => {
    const { renderOfferPdf, PDF_LOGO_FILE } = await import("@/leenkey/offers/pdf");
    const pdf = await renderOfferPdf(buildVisitSheet(flat, visit, NOW));
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
    // The logo (DECISIONS.md 2026-12-09): a PNG of the disk, drawn as an image of the page.
    expect(PDF_LOGO_FILE.endsWith(path.join("public", "brand", "logo-pdf.png"))).toBe(true);
    const png = readFileSync(PDF_LOGO_FILE);
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect(imagesOf(pdf)).toBe(1);
  }, 30_000);

  // Cédric, DECISIONS.md 2026-12-09: the sheet holds on one page of A4, with
  // every characteristic filled, its regulatory mentions and the address.
  it.each([
    ["a flat", richFlat],
    ["a house", richHouse],
  ])(
    "holds on one page for %s with every characteristic filled",
    async (_, listing) => {
      const { renderOfferPdf } = await import("@/leenkey/offers/pdf");
      const document = buildVisitSheet(listing, { ...visit, coownershipDispute: true }, NOW);
      // Rich indeed: the regulatory mentions, the dispute, the address, many characteristics.
      expect(rowsOf(document).length).toBeGreaterThanOrEqual(20);
      expect(document.notice.paragraphs.length).toBeGreaterThanOrEqual(4);
      const pdf = await renderOfferPdf(document);
      expect(pagesOf(pdf)).toBe(1);
      // The count is right: the same sheet in the regular layout of the offer takes two.
      expect(pagesOf(await renderOfferPdf({ ...document, layout: "regular" }))).toBeGreaterThan(1);
    },
    30_000,
  );

  it("its texts follow the editorial rules", () => {
    const texts = JSON.stringify([frVisits.sheet, frVisits.visit.sheet, frEmails.visit.booked]);
    expect(texts).not.toMatch(/\bon\b|estimation|Prix ferme|ouvrées/i);
    expect(frVisits.visit.sheet).toBe("Fiche technique du bien (PDF)");
    expect(frEmails.visit.booked.sheetLink).toBe("Fiche technique du bien (PDF)");
  });
});
