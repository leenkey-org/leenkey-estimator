import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { render } from "@react-email/components";
import {
  EMAIL_LOGO,
  EMAIL_PLAIN_TEXT,
  HEADER_BLUE,
  HEADER_GRADIENT,
} from "@/emails/components/email-layout";
import { PlanActivatedEmail } from "@/emails/plan-activated";
import { PlanEndingEmail } from "@/emails/plan-ending";
import { WithdrawalReceivedEmail } from "@/emails/withdrawal-received";
import {
  SITE,
  emailSamples,
  newMessagesSample,
  offerReceivedSample,
  planActivatedSample,
  planRefundedSample,
  visitBookedSample,
  withdrawalReceivedSample,
} from "./email-samples";
import { OfferReceivedEmail } from "@/emails/offer-received";
import { PlanRefundedEmail } from "@/emails/plan-refunded";
import { VisitBookedEmail } from "@/emails/visit-booked";
import { NewMessagesEmail } from "@/emails/new-messages";

// « Refonte des e-mails » (avenant n° 2, DECISIONS.md 2026-12-08): the real
// logo in the header, the key facts set apart, the services as lists, the
// essential first and the contractual mentions last.
//
// EMAIL_EXPORT_DIR=<folder> npx vitest run tests/unit/notifications/email-layout.test.ts
// also writes every template, as HTML, in that folder.

const html = (element: Parameters<typeof render>[0]) => render(element);
const text = (element: Parameters<typeof render>[0]) => render(element, EMAIL_PLAIN_TEXT);

/** The plain text with plain spaces (« 3 pièces » and « 990 € » carry non-breaking ones). */
const spaced = (value: string) => value.replace(/[\u00A0\u202F]/g, " ");

/** The line of the property of the samples (DECISIONS.md 2026-12-09). */
const LINE = "Bien : Appartement · 3 pièces · Épinay-sur-Orge";

/** The position of a marker in the HTML, -1 when it is missing. */
function at(page: string, marker: string): number {
  return page.indexOf(marker);
}

describe("the logo of the emails", () => {
  it("is a PNG twice the size it is shown at (npm run email:logo)", async () => {
    const file = join(process.cwd(), "public", EMAIL_LOGO.path);
    const meta = await sharp(await readFile(file)).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(EMAIL_LOGO.width * 2);
    expect(meta.height).toBe(EMAIL_LOGO.height * 2);
    // White on a transparent background (DECISIONS.md 2026-12-09): it sits on
    // the gradient of the header, no band of another colour around it.
    expect(meta.hasAlpha).toBe(true);
    const { data, info } = await sharp(await readFile(file))
      .raw()
      .toBuffer({ resolveWithObject: true });
    let transparent = 0;
    let darkOpaque = 0;
    for (let index = 0; index < data.length; index += info.channels) {
      const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(index, index + 4);
      if (alpha === 0) transparent += 1;
      else if (alpha > 200 && red + green + blue < 3 * 128) darkOpaque += 1;
    }
    // Its corners and most of it are transparent, nothing opaque is dark.
    expect(data[3]).toBe(0);
    expect(transparent).toBeGreaterThan((info.width * info.height) / 2);
    expect(darkOpaque).toBe(0);
  });

  it("heads every email with the gradient of the brand, over a solid blue for Outlook", async () => {
    expect(HEADER_BLUE).toBe("#2563EB");
    expect(HEADER_GRADIENT).toBe("linear-gradient(135deg, #2563EB, #7C3AED)");
    for (const sample of emailSamples()) {
      const page = await html(sample.element);
      // From the <table> of the band to the essential.
      const header = page.slice(
        page.lastIndexOf("<table", at(page, 'data-block="header"')),
        at(page, 'data-block="essential"'),
      );
      expect(header, sample.name).toContain('bgcolor="#2563EB"');
      // The solid colour first, the gradient over it, on the band and on its cell.
      expect(
        header.match(
          /background-color:#2563EB;background-image:linear-gradient\(135deg, #2563EB, #7C3AED\)/g,
        ),
        sample.name,
      ).toHaveLength(2);
      expect(header, sample.name).toContain("/brand/logo-email.png");
      // The night of the previous header is gone.
      expect(page, sample.name).not.toContain("#020D21");
    }
  });

  it("heads every email, from the address of the site, with its size and «\u00A0Leenkey\u00A0»", async () => {
    const samples = emailSamples();
    expect(samples.length).toBeGreaterThanOrEqual(31);
    for (const sample of samples) {
      const page = await html(sample.element);
      const logo = page.match(/<img[^>]*>/)?.[0] ?? "";
      expect(logo, sample.name).toContain('src="https://leenkey.fr/brand/logo-email.png"');
      expect(logo, sample.name).toContain('alt="Leenkey"');
      expect(logo, sample.name).toContain('width="124"');
      expect(logo, sample.name).toContain('height="32"');
      // Essential first: the header, then the essential, the details last.
      const header = at(page, 'data-block="header"');
      const essential = at(page, 'data-block="essential"');
      expect(header, sample.name).toBeGreaterThan(-1);
      expect(essential, sample.name).toBeGreaterThan(header);
      const details = at(page, 'data-block="details"');
      if (details > -1) expect(details, sample.name).toBeGreaterThan(essential);
      const more = at(page, 'data-block="more"');
      if (more > -1) expect(more, sample.name).toBeGreaterThan(essential);
      // Tables and inline styles: no layout a mail client drops.
      expect(page, sample.name).not.toMatch(/display:\s*(flex|grid)/);
      // Editorial rules (CLAUDE.md section 16).
      const plain = await text(sample.element);
      expect(plain, sample.name).not.toMatch(/\bon\b/i);
      expect(plain, sample.name).not.toContain("TTC");
      expect(plain, sample.name).not.toMatch(/prix ferme/i);
      expect(plain, sample.name).not.toMatch(/au succès/i);
    }
  });

  it("follows the address of the environment", async () => {
    const page = await html(
      PlanEndingEmail({
        firstName: null,
        planName: "Sérénité",
        property: "LK-0009",
        endsOn: "2 décembre 2026",
        planUrl: "https://leenkey-v2.vercel.app/vendeur/formule",
        siteUrl: "https://leenkey-v2.vercel.app",
      }),
    );
    expect(page).toContain('src="https://leenkey-v2.vercel.app/brand/logo-email.png"');
  });

  it("writes every template as HTML when asked (EMAIL_EXPORT_DIR)", async () => {
    const folder = process.env.EMAIL_EXPORT_DIR;
    if (!folder) return;
    await mkdir(folder, { recursive: true });
    for (const sample of emailSamples()) {
      await writeFile(join(folder, `${sample.name}.html`), await html(sample.element));
    }
    expect((await readdir(folder)).filter((name) => name.endsWith(".html")).length).toBe(
      emailSamples().length,
    );
  });
});

describe("the templates of Supabase Auth", () => {
  it("carry the same logo, from the address of the project, and keep their link first", async () => {
    const folder = join(process.cwd(), "supabase", "templates");
    const files = (await readdir(folder)).filter((name) => name.endsWith(".html"));
    expect(files.sort()).toEqual([
      "confirmation.html",
      "email-change.html",
      "password-changed.html",
      "recovery.html",
    ]);
    for (const name of files) {
      const page = await readFile(join(folder, name), "utf8");
      const logo = page.match(/<img[^>]*>/)?.[0] ?? "";
      expect(logo, name).toContain('src="{{ .SiteURL }}/brand/logo-email.png"');
      expect(logo, name).toContain('alt="Leenkey"');
      expect(logo, name).toContain('width="124"');
      expect(logo, name).toContain('height="32"');
      expect(page, name).toContain("max-width:600px");
      // The header of the emails of the site (DECISIONS.md 2026-12-09).
      expect(page, name).toContain(
        '<td bgcolor="#2563EB" style="padding:20px 28px;background-color:#2563EB;background-image:linear-gradient(135deg, #2563EB, #7C3AED);">',
      );
      expect(page, name).not.toMatch(/background:\s*#020D21/i);
      // The details block comes after the button.
      expect(page.indexOf("À savoir"), name).toBeGreaterThan(page.indexOf("border-radius:999px"));
      // The E2E specs read the first link to /auth/confirm: the button's.
      if (page.includes("/auth/confirm")) {
        const first = page.match(/href="([^"]*\/auth\/confirm\?[^"]*)"/)?.[1];
        expect(first, name).toMatch(/^\{\{ \.SiteURL \}\}\/auth\/confirm\?token_hash=/);
      }
    }
  });
});

describe("the key facts, before the button", () => {
  it("the order: the plan and its end, the property, the amount, the date", async () => {
    const plain = await text(PlanActivatedEmail(planActivatedSample));
    expect(plain).toContain("Formule\u00A0: Accompagné");
    expect(plain).toContain("Active jusqu'au 2 novembre 2027");
    // The property in one line, its reference under it (DECISIONS.md 2026-12-09).
    expect(spaced(plain)).toContain(`${LINE}\n\nLK-0009`);
    expect(plain).toMatch(/Montant payé\s: 990\s€/);
    expect(plain).toContain("Date de souscription\u00A0: 2 novembre 2026");
    const page = await html(PlanActivatedEmail(planActivatedSample));
    const facts = at(page, 'data-block="facts"');
    expect(facts).toBeGreaterThan(at(page, 'data-block="essential"'));
    expect(facts).toBeLessThan(at(page, "Voir ma formule"));
    // The amount and the plan large and bold.
    expect(page).toMatch(/font-size:20px;line-height:1\.35;font-weight:700[^>]*>990/);
  });

  it("the refund: the amount, the plan, the property, the credit note", async () => {
    const plain = await text(PlanRefundedEmail(planRefundedSample));
    expect(plain).toMatch(/Montant remboursé\s: 990\s€/);
    expect(plain).toContain("Formule\u00A0: Accompagné");
    expect(spaced(plain)).toContain(`${LINE}\n\nLK-0009`);
    expect(plain).toContain("Avoir\u00A0: LK-0001-CN-01");
    expect(plain).toContain("Émis le 9 novembre 2026");
  });

  it("the offer: its price first, the asking price, the gap, the property, the validity", async () => {
    const plain = await text(OfferReceivedEmail(offerReceivedSample));
    expect(plain).toMatch(/Offre reçue\s: 338\s000\s€/);
    expect(plain).toMatch(/Prix demandé\s: 350\s000\s€/);
    expect(plain).toContain("Écart\u00A0: −12 000 € · −3,4 %");
    // The line of the property, the title of the listing under it.
    expect(spaced(plain)).toContain(`${LINE}\n\nBel appartement lumineux avec balcon`);
    expect(plain).toContain("Financement\u00A0: Justificatif vérifié");
    expect(plain).toContain("Valable jusqu'au\u00A0: 18/11/2026 à 14:00");
    expect(plain.indexOf("Offre reçue\u00A0:")).toBeLessThan(plain.indexOf("Prix demandé\u00A0:"));
  });

  it("the visit: its date first, the property, the address for the buyer", async () => {
    const plain = await text(VisitBookedEmail(visitBookedSample));
    expect(plain).toContain("Date et heure\u00A0: samedi 21 novembre à 10 h 30");
    expect(spaced(plain)).toContain(`${LINE}\n\nBel appartement lumineux avec balcon`);
    expect(plain).toContain("Adresse\u00A0: 12 rue des Lilas, 91360 Épinay-sur-Orge");
    const seller = await text(
      VisitBookedEmail({ ...visitBookedSample, seller: true, address: null, sheetUrl: null }),
    );
    expect(seller).not.toContain("Adresse\u00A0:");
    expect(seller).toContain("Acquéreur\u00A0: Chloé");
  });

  it("the messages: the excerpt before the button, the reply hint after", async () => {
    const page = await html(NewMessagesEmail(newMessagesSample));
    const excerpt = at(page, "Je peux visiter samedi matin");
    const button = at(page, "Lire la conversation");
    const hint = at(page, "Pour répondre, écrivez sur Leenkey");
    expect(excerpt).toBeGreaterThan(-1);
    expect(excerpt).toBeLessThan(button);
    expect(hint).toBeGreaterThan(button);
    // The property in the key facts, before the button.
    expect(spaced(await text(NewMessagesEmail(newMessagesSample)))).toContain(LINE);
    expect(at(page, 'data-block="facts"')).toBeLessThan(button);
  });

  it("the property without its line: what the email said of it, as before", async () => {
    const plan = await text(PlanActivatedEmail({ ...planActivatedSample, propertyLine: null }));
    expect(plan).toContain("Bien\u00A0: LK-0009");
    expect(plan).not.toContain("Appartement ·");
    const offer = await text(OfferReceivedEmail({ ...offerReceivedSample, propertyLine: null }));
    expect(offer).toContain("Bien\u00A0: Bel appartement lumineux avec balcon");
    const visit = await text(VisitBookedEmail({ ...visitBookedSample, propertyLine: undefined }));
    expect(visit).toContain("Bien\u00A0: Bel appartement lumineux avec balcon");
    const messages = await html(NewMessagesEmail({ ...newMessagesSample, propertyLine: null }));
    expect(messages).not.toContain('data-block="facts"');
  });

  it("the property of a buyer: its town, never its address", async () => {
    const plain = spaced(await text(VisitBookedEmail(visitBookedSample)));
    const fact = plain.slice(plain.indexOf("Bien :"), plain.indexOf("Adresse :"));
    expect(fact).toContain("Épinay-sur-Orge");
    expect(fact).not.toContain("rue des Lilas");
  });
});

describe("the services, as lists", () => {
  it("what the plan includes", async () => {
    const page = await html(PlanActivatedEmail(planActivatedSample));
    for (const feature of planActivatedSample.features) {
      expect(page).toMatch(new RegExp(`<li[^>]*>${feature}</li>`));
    }
    const plain = await text(PlanActivatedEmail(planActivatedSample));
    expect(plain).toContain("Ce que comprend votre formule\n\n * Un conseiller Leenkey dédié");
  });

  it("what stops and what stays after a withdrawal", async () => {
    const page = await html(WithdrawalReceivedEmail(withdrawalReceivedSample));
    expect(page).toMatch(/<li[^>]*>Conseiller dédié<\/li>/);
    expect(page).toMatch(/<li[^>]*>Votre annonce<\/li>/);
    expect(page).toMatch(
      /<li[^>]*>L&#x27;avancement de votre vente<\/li>|<li[^>]*>L'avancement de votre vente<\/li>/,
    );
  });

  it("what stays and what stops at the end of a plan", async () => {
    const plain = await text(
      PlanEndingEmail({
        firstName: "Bruno",
        planName: "Sérénité",
        property: "LK-0009",
        endsOn: "2 décembre 2026",
        planUrl: `${SITE}/vendeur/formule`,
        siteUrl: SITE,
      }),
    );
    expect(plain).toContain("Fin de la formule\u00A0: 2 décembre 2026");
    expect(plain).toContain("Ce que vous conservez\n\n * Votre annonce, qui reste en ligne");
    expect(plain).toContain("Ce qui s'arrête\n\n * L'accompagnement de votre conseiller");
  });
});

describe("the contractual mentions, last", () => {
  it("the order summary, the withdrawal, its form and the mediator after the essential", async () => {
    const page = await html(PlanActivatedEmail(planActivatedSample));
    const essential = at(page, 'data-block="essential"');
    const button = at(page, "Voir ma formule");
    const details = at(page, 'data-block="details"');
    expect(essential).toBeGreaterThan(-1);
    expect(details).toBeGreaterThan(button);
    expect(page).toContain("Informations contractuelles");
    for (const legal of [
      "a été souscrite le 2 novembre 2026",
      "TVA non applicable, article 293 B du CGI.",
      "sans renouvellement automatique",
      `${SITE}/cgv`,
      `${SITE}/cgu`,
      "Votre droit de rétractation",
      "jusqu&#x27;au 16 novembre 2026 inclus",
      "Formulaire de rétractation",
      "Formule souscrite\u00A0: Accompagné",
      "Médiateur de la consommation\u00A0: en cours de désignation.",
    ]) {
      // The last one: the preview line (hidden, first in the HTML) may say it too.
      expect(page.lastIndexOf(legal), legal).toBeGreaterThan(details);
    }
    // The invoice is said before the contractual block, and the plain text keeps it all.
    expect(at(page, "Votre facture acquittée est jointe")).toBeLessThan(details);
    const plain = await text(PlanActivatedEmail(planActivatedSample));
    expect(plain.indexOf("Formule\u00A0: Accompagné")).toBeLessThan(
      plain.indexOf("Informations contractuelles"),
    );
    expect(plain.indexOf("Informations contractuelles")).toBeLessThan(
      plain.indexOf("Formulaire de rétractation"),
    );
  });
});
