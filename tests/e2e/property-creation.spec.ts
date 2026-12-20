import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Page } from "@playwright/test";

// L1-11 and L1-13: creation of a property, steps 1 (address), 2
// (characteristics), 3 (price and description) and 4 (preview, sending), on
// the seed, with the address fixtures of core/geo (GEOCODER=fixtures for the
// server, exported by scripts/local-stack.sh env). Each run adds a draft and
// a listing waiting for review to seller_a for good: project
// « seed-mutations » (playwright.config.ts), local stack and E2E_MUTATE=1
// only, never on the preprod.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

test.skip(
  !seeded || !SEED_PASSWORD || !mutate || !localStack,
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1) : la spec ajoute un bien",
);

/** The smallest PDF a reader opens: the report of the DPE deposited before the sending. */
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "latin1",
);

/** Signs seller_a in and lands on `path` (terms gate as in navigation.spec.ts). */
async function signIn(page: Page, path: string) {
  await page.goto(`/connexion?next=${encodeURIComponent(path)}`);
  await page.getByLabel("Email").fill("seller_a@test.leenkey.fr");
  await page.getByLabel("Mot de passe").fill(SEED_PASSWORD ?? "");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(path);
  if (new URL(page.url()).pathname === "/conditions") {
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Continuer" }).click();
    await page
      .waitForURL((url) => url.pathname !== "/conditions", { timeout: 5_000 })
      .catch(() => {
        // Accepted by a parallel test in between: the page itself opens now.
      });
    if (new URL(page.url()).pathname === "/conditions") await page.goto(path);
  }
  await expect(page).toHaveURL(path);
}

async function expectNoSeriousViolation(page: Page) {
  // The title arrives with the streamed metadata: wait for it before axe.
  await page.waitForFunction(() => document.title.trim().length > 0);
  await page.evaluate(() => document.fonts.ready);
  // Nothing waits below the screen (DESIGN.md 9): axe reads the whole page.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
}

const phone = devices["Pixel 7"];
test.use({
  viewport: { width: 390, height: 844 },
  userAgent: phone.userAgent,
  deviceScaleFactor: phone.deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
});

test("créer un bien en mobile : adresse, caractéristiques, reprise depuis Ma vente", async ({
  page,
}) => {
  await signIn(page, "/vendeur/biens/nouveau");
  await expect(page.getByRole("heading", { level: 1, name: "Mon bien" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Étape 1 sur 4 · Adresse" })).toHaveAttribute(
    "aria-valuenow",
    "25",
  );

  // Step 1: an address chosen in the list, with the keyboard. The actions
  // stay at the bottom of the screen, under a short form too.
  const next = page.getByRole("button", { name: "Continuer" });
  const bar = await next.boundingBox();
  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeGreaterThan(844 - 60);
  await next.click();
  const field = page.getByRole("combobox", { name: "Adresse du bien" });
  await expect(field).toHaveAccessibleDescription(/Choisissez l'adresse dans la liste\./);
  await expect(field).toBeFocused();
  await field.fill("12 rue de la gare");
  await expect(page.getByRole("option", { name: /12 Rue de la Gare/ })).toBeVisible();
  await expect(field).toHaveAttribute("aria-expanded", "true");
  await expectNoSeriousViolation(page);
  await field.press("ArrowDown");
  await field.press("Enter");
  // The card: the street, then the postal code and the town.
  await expect(page.getByText("12 Rue de la Gare", { exact: true })).toBeVisible();
  await expect(page.getByText("91360 Épinay-sur-Orge", { exact: true })).toBeVisible();
  // The field gives way to the card: the focus goes on, the choice is said.
  await expect(next).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Adresse choisie" })).toHaveText(
    "Adresse choisie : 12 Rue de la Gare 91360 Épinay-sur-Orge.",
  );
  await next.press("Enter");
  await expect(page).toHaveURL(/\/vendeur\/biens\/[0-9a-f-]{36}\/caracteristiques$/);
  const id = new URL(page.url()).pathname.split("/")[3];

  // Step 2: type, surface and rooms needed to go on, values checked.
  await expect(
    page.getByRole("progressbar", { name: "Étape 2 sur 4 · Caractéristiques" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Caractéristiques · Mon bien · Leenkey");
  await expectNoSeriousViolation(page);
  // « Précédent » and « Continuer » side by side, flex 1 and 1.4 (DESIGN 10.1):
  // with their padding, about 1 to 1.3, as in Bien.png.
  const previousBox = await page
    .getByRole("button", { name: "Précédent", exact: true })
    .boundingBox();
  const nextBox = await next.boundingBox();
  const ratio = (nextBox?.width ?? 0) / (previousBox?.width ?? 1);
  expect(ratio).toBeGreaterThan(1.2);
  expect(ratio).toBeLessThan(1.4);
  await next.click();
  await expect(
    page.getByText("Le type, la surface et le nombre de pièces sont nécessaires pour continuer."),
  ).toBeVisible();
  await expect(page.getByLabel("Type de bien")).toBeFocused();
  await page.getByLabel("Type de bien").selectOption("appartement");
  await page.getByLabel("Surface habitable").fill("68,5");
  await page.getByLabel("Pièces", { exact: true }).fill("3");
  await page.getByLabel("Chambres").fill("4");
  await next.click();
  await expect(
    page.getByText("Il ne peut pas y avoir plus de chambres que de pièces."),
  ).toBeVisible();
  await page.getByLabel("Chambres").fill("2");
  await page.getByLabel("Étage", { exact: true }).fill("3");
  await page.getByRole("radio", { name: "DPE classe C" }).click();
  await page.getByRole("button", { name: "Balcon" }).click();
  const charges = page.getByLabel("Charges courantes de copropriété, par an");
  // Per year, in whole euros (DECISIONS.md 2026-12-20): cents are refused before the save.
  await charges.fill("2160,50");
  await charges.press("Enter");
  await expect(charges).toHaveAccessibleDescription(/En euros, sans centimes\./);
  await charges.fill("2160");
  // Enter in a field means « Continuer », never the back button of the header.
  await charges.press("Enter");
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);
  await expect(
    page.getByRole("heading", { level: 2, name: "Votre prix et votre annonce" }),
  ).toBeVisible();

  // Back to step 2 (nothing typed at step 3: it only leaves): everything saved.
  await page.getByRole("button", { name: "Étape précédente" }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/caracteristiques`);
  await expect(page.getByLabel("Surface habitable")).toHaveValue("68,5");
  await expect(page.getByLabel("Chambres")).toHaveValue("2");
  await expect(page.getByRole("radio", { name: "DPE classe C" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("button", { name: "Balcon" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel("Charges courantes de copropriété, par an")).toHaveValue("2160");

  // A house has levels, not a floor: the field goes, and is saved empty.
  await page.getByLabel("Type de bien").selectOption("maison");
  await expect(page.getByLabel("Étage", { exact: true })).toHaveCount(0);
  await page.getByLabel("Niveaux").fill("2");
  // « Ce bien est-il en copropriété ? », « Non » at first (DECISIONS.md
  // 2026-11-26): neither charges nor lots, the property tax stays.
  const coOwnership = page.getByRole("radiogroup", { name: "Ce bien est-il en copropriété ?" });
  await expect(coOwnership.getByRole("radio", { name: "Non" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByLabel("Charges courantes de copropriété, par an")).toHaveCount(0);
  await expect(page.getByLabel("Lots de copropriété")).toHaveCount(0);
  await expect(page.getByLabel("Surface Carrez")).toHaveCount(0);
  await expect(page.getByLabel("Taxe foncière")).toBeVisible();
  // « Oui » (a house in a managed estate): they come back, what was typed too.
  await coOwnership.getByRole("radio", { name: "Oui" }).click();
  await expect(page.getByLabel("Charges courantes de copropriété, par an")).toHaveValue("2160");
  await expect(page.getByLabel("Lots de copropriété")).toBeVisible();
  await coOwnership.getByRole("radio", { name: "Non" }).click();

  // « Enregistrer »: back to « Ma vente », then the page of the draft (L1-14),
  // from which its creation resumes.
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL("/vendeur");
  // « Mon espace vendeur » (DECISIONS.md 2026-12-08): the draft in
  // « Brouillons ». Earlier runs left drafts of the same name: this one, by
  // the address its button leads to.
  const drafts = "/vendeur?onglet=brouillons";
  await page.goto(drafts);
  const draft = page
    .getByRole("article")
    .filter({ has: page.locator(`a[href^="/vendeur/biens/${id}/"]`) });
  await expect(draft.getByRole("heading")).toHaveText(/^Maison\s3\spièces/);
  // Its « Ma vente »: the way back to the creation.
  await page.goto(`/vendeur/biens/${id}`);
  await page.getByRole("link", { name: "Reprendre la création" }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);
  await page.goto(`/vendeur/biens/${id}/caracteristiques`);
  await expect(page.getByLabel("Type de bien")).toHaveValue("maison");
  await expect(page.getByLabel("Niveaux")).toHaveValue("2");
  // Saved outside a co-ownership: the charges typed for the flat are gone.
  await expect(coOwnership.getByRole("radio", { name: "Non" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await coOwnership.getByRole("radio", { name: "Oui" }).click();
  await expect(page.getByLabel("Charges courantes de copropriété, par an")).toHaveValue("");
  await coOwnership.getByRole("radio", { name: "Non" }).click();
  // Another property may be business premises: their DPE has no cost range (L1-66).
  await page.getByLabel("Type de bien").selectOption("autre");
  const costs = page.getByRole("group", { name: "Dépenses annuelles d'énergie" });
  await expect(costs).toBeVisible();
  await page.getByLabel("Type de DPE").selectOption("tertiaire");
  await expect(costs).toHaveCount(0);
  await expect(page.getByLabel("Année des prix")).toHaveCount(0);
  await expect(page.getByText(/Recommandées pour un local professionnel\.$/)).toBeVisible();
  // The number of a DPE of premises fills it, from the register of ADEME.
  await page.getByLabel("Numéro du DPE").fill("2091t0000003c");
  await page.getByRole("button", { name: "Récupérer les informations de mon DPE" }).click();
  await expect(page.getByText(/^Repris du registre de l'ADEME\s: classe énergie F/)).toBeVisible();
  await expect(page.getByLabel("Numéro du DPE")).toHaveValue("2091T0000003C");
  await expect(page.getByLabel("Consommation")).toHaveValue("310");
  await expectNoSeriousViolation(page);
  // A flat has the DPE of a home: no kind to choose.
  await page.getByLabel("Type de bien").selectOption("appartement");
  await expect(page.getByLabel("Type de DPE")).toHaveCount(0);
  await expect(costs).toBeVisible();
  await expect(page.getByLabel("Étage", { exact: true })).toHaveValue("");

  // The address of a draft changes from step 1.
  await page.goto(`/vendeur/biens/${id}/adresse`);
  await expect(page.getByText("12 Rue de la Gare", { exact: true })).toBeVisible();
  await expect(page.getByText("91360 Épinay-sur-Orge", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Changer d'adresse" }).click();
  await expect(field).toBeFocused();
  await field.fill("8 avenue carnot");
  await page.getByRole("option", { name: /8 Avenue Carnot/ }).click();
  await expect(next).toBeFocused();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL("/vendeur");
  await page.goto(drafts);
  await expect(draft).toContainText("8 Avenue Carnot · Savigny-sur-Orge");
});

test("envoyer une annonce en validation en mobile : prix, description, aperçu", async ({
  page,
}) => {
  await signIn(page, "/vendeur/biens/nouveau");
  const next = page.getByRole("button", { name: "Continuer" });
  await next.click();
  const field = page.getByRole("combobox", { name: "Adresse du bien" });
  await field.fill("12 rue de la gare");
  await page.getByRole("option", { name: /12 Rue de la Gare/ }).click();
  await next.click();
  await expect(page).toHaveURL(/\/vendeur\/biens\/[0-9a-f-]{36}\/caracteristiques$/);
  const id = new URL(page.url()).pathname.split("/")[3];
  await page.getByLabel("Type de bien").selectOption("appartement");
  await page.getByLabel("Surface habitable").fill("68,5");
  await page.getByLabel("Pièces", { exact: true }).fill("3");
  await next.click();

  // Step 3: the title is proposed from the property; price and description
  // are needed to see the preview.
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);
  await expect(page.getByRole("progressbar", { name: /Étape 3 sur 4/ })).toHaveAttribute(
    "aria-valuenow",
    "75",
  );
  await expect(page).toHaveTitle("Prix et description · Mon bien · Leenkey");
  const title = page.getByLabel("Titre de l'annonce");
  await expect(title).toHaveValue("Appartement 3 pièces 68,5 m² · Épinay-sur-Orge");
  await next.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Le prix et la description sont nécessaires" }),
  ).toBeVisible();
  const price = page.getByLabel("Prix de vente");
  await expect(price).toBeFocused();
  await expectNoSeriousViolation(page);
  await price.fill("320 000,50");
  await next.click();
  await expect(price).toHaveAccessibleDescription(/Saisissez un prix en euros, sans centimes\./);
  await price.fill("320 000");
  const description = page.getByRole("textbox", { name: "Description" });
  await description.fill("Trois pièces lumineux, au calme, à cinq minutes de la gare.");
  await expect(description).toHaveAccessibleDescription(/^59\s\/\s1\s200 caractères$/);

  // « Enregistrer »: the listing is created, the draft resumes at step 4.
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL("/vendeur");
  await page.goto(`/vendeur/biens/${id}`);
  await page.getByRole("link", { name: "Reprendre la création" }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/apercu`);

  // Step 4: the listing as buyers will see it.
  await expect(page.getByRole("progressbar", { name: /Étape 4 sur 4/ })).toHaveAttribute(
    "aria-valuenow",
    "100",
  );
  await expect(
    page.getByRole("heading", { level: 3, name: "Appartement 3 pièces 68,5 m² · Épinay-sur-Orge" }),
  ).toBeVisible();
  // The price of the phone (the column of 1024 px is hidden).
  await expect(page.getByText("320 000 €", { exact: true }).filter({ visible: true })).toHaveCount(
    1,
  );
  await expect(page.getByText("Trois pièces lumineux, au calme")).toBeVisible();
  await expectNoSeriousViolation(page);
  // From 1024 px, the price column, its buttons inactive.
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("button", { name: "Contacter le vendeur" })).toBeDisabled();
  await expect(page.getByText("Dans l'aperçu, ces boutons sont inactifs.")).toBeVisible();
  await expectNoSeriousViolation(page);
  await page.setViewportSize({ width: 390, height: 844 });

  // Back to step 3, everything kept.
  await page.getByRole("link", { name: "Précédent", exact: true }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);
  // Written back as French numbers are: « 320 000 », a narrow space.
  await expect(price).toHaveValue("320\u202F000");
  await next.click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/apercu`);

  // Without its DPE, said before the sending, then refused (L1-65).
  const missing = /^Il manque le DPE de votre bien/;
  await expect(page.getByText(missing)).toBeVisible();
  // Not complete: « Votre annonce est prête » is not said (L2-09).
  await expect(page.getByRole("region", { name: "Faire relire votre annonce" })).toHaveCount(0);
  await page.getByRole("button", { name: "Envoyer en validation" }).click();
  await expect(page.getByRole("alert").filter({ hasText: missing })).toBeVisible();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/apercu`);
  await page.getByRole("link", { name: "Compléter le DPE" }).first().click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/caracteristiques`);
  const energy = page.getByRole("group", { name: "Diagnostic de performance énergétique (DPE)" });
  await expect(energy).toBeVisible();

  // The DPE comes from the register of ADEME, by its number (L1-66).
  const number = energy.getByLabel("Numéro du DPE");
  const retrieve = energy.getByRole("button", { name: "Récupérer les informations de mon DPE" });
  await number.fill("2491E12");
  await retrieve.click();
  await expect(number).toBeFocused();
  await expect(number).toHaveAccessibleDescription(/Le numéro d'un DPE compte 13 caractères/);
  // A number the register does not know: the values are then typed.
  await number.fill("2491E9999999Z");
  await retrieve.click();
  await expect(energy.getByText(/^Ce numéro n'est pas dans le registre de l'ADEME/)).toBeVisible();
  // The DPE of another property, made before July 2021: both are said.
  await number.fill("2175E0000002B");
  await retrieve.click();
  await expect(
    energy.getByText(/^Ce DPE est enregistré à l'ADEME pour le code postal 75011/),
  ).toBeVisible();
  const date = energy.getByLabel("Date du DPE");
  await expect(date).toHaveValue("2021-05-10");
  await expect(
    energy.getByText(
      /^Ce DPE n'est plus valable\s: un DPE doit dater du 1er juillet 2021 au plus tôt et de moins de 10 ans\./,
    ),
  ).toBeVisible();
  // The DPE of business premises is not the one of a flat.
  await number.fill("2091T0000003C");
  await retrieve.click();
  await expect(energy.getByText(/^Ce numéro est celui d'un DPE tertiaire/)).toBeVisible();
  await expect(date).toHaveValue("2021-05-10");
  // Its own: the classes, the date and the figures are taken over. Enter in
  // the number asks the register, not the next step.
  await number.fill("2491e0000001a");
  await number.press("Enter");
  await expect(page).toHaveURL(`/vendeur/biens/${id}/caracteristiques`);
  await expect(
    energy.getByText(
      /^Repris du registre de l'ADEME\s: classe énergie C, classe climat B, DPE du 12 mars 2024\. Vérifiez ces informations\. Il reste à indiquer les dépenses annuelles d'énergie/,
    ),
  ).toBeVisible();
  await expect(energy.getByText(/code postal 75011/)).toHaveCount(0);
  await expect(energy.getByText(/^Ce DPE n'est plus valable/)).toHaveCount(0);
  await expect(number).toHaveValue("2491E0000001A");
  await expect(energy.getByRole("radio", { name: "DPE classe C" })).toBeChecked();
  await expect(energy.getByRole("radio", { name: "GES classe B" })).toBeChecked();
  await expect(date).toHaveValue("2024-03-12");
  await expect(energy.getByLabel("Consommation")).toHaveValue("148");
  await expect(energy.getByLabel("Émissions")).toHaveValue("21");
  // The seller still corrects what was taken over (a DPE updated since).
  await energy.getByRole("radio", { name: "DPE classe F" }).click();
  await energy.getByLabel("Année des prix").selectOption("2023");
  const costs = energy.getByRole("group", { name: "Dépenses annuelles d'énergie" });
  await costs.getByLabel("Minimum").fill("1980");
  await costs.getByLabel("Maximum").fill("1500");
  await next.click();
  await expect(costs.getByLabel("Maximum")).toHaveAccessibleDescription(
    /Le minimum ne peut pas dépasser le maximum\./,
  );
  await expect(costs.getByLabel("Maximum")).toBeFocused();
  await costs.getByLabel("Maximum").fill("2680");
  await expectNoSeriousViolation(page);
  await next.click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);
  await next.click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/apercu`);
  await expect(page.getByText(missing)).toHaveCount(0);
  // The DPE typed is not enough: its report is deposited here, before the
  // sending (DECISIONS.md 2026-11-27), with why the whole DDT is worth having early.
  const deposit = page.getByRole("region", { name: "Les documents à déposer avant l'envoi" });
  await expect(deposit).toContainText("déposez : DPE");
  await expect(deposit.getByText("Pourquoi déposer votre DDT au plus tôt")).toBeVisible();
  await expect(page.getByRole("region", { name: "Faire relire votre annonce" })).toHaveCount(0);
  await page.getByRole("button", { name: "Envoyer en validation" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Pour envoyer votre annonce, déposez d'abord : DPE." }),
  ).toBeVisible();
  await expectNoSeriousViolation(page);
  await expect(deposit.getByLabel("Type de document")).toHaveValue("dpe");
  await deposit
    .getByLabel("Fichier", { exact: true })
    .setInputFiles({ name: "rapport.pdf", mimeType: "application/pdf", buffer: PDF });
  await deposit.getByRole("button", { name: "Déposer le document" }).click();
  await expect(deposit).toHaveCount(0);
  // Complete, under Autonomie: an adviser proposed before the sending, the button still there (L2-09).
  await expect(page.getByRole("region", { name: "Faire relire votre annonce" })).toContainText(
    "Votre annonce est prête.",
  );
  await expect(page.getByRole("button", { name: "Envoyer en validation" })).toBeEnabled();
  // The mentions of a listing for sale, as its page will show them.
  await expect(page.getByText("Logement à consommation énergétique excessive.")).toBeVisible();
  await expect(
    page.getByText(
      /^Montant estimé des dépenses annuelles d'énergie pour un usage standard\s: entre 1\s980\s€ et 2\s680\s€ par an\. Prix moyens des énergies indexés au 1er janvier 2023 \(abonnements compris\)\.$/,
    ),
  ).toBeVisible();
  // Its figures stay with the team (Q78); never the date nor the number of
  // the DPE, which give the address in the open data of ADEME.
  await expect(page.getByText(/kWh\/m²\/an/)).toHaveCount(0);
  await expect(page.getByText(/12 mars 2024/)).toHaveCount(0);
  await expect(page.getByText("2491E0000001A")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "www.georisques.gouv.fr" })).toHaveAttribute(
    "href",
    "https://www.georisques.gouv.fr",
  );

  // Then sent for review.
  await page.getByRole("button", { name: "Envoyer en validation" }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/envoye`);
  await expect(page.getByRole("heading", { level: 1, name: "C'est envoyé." })).toBeVisible();
  await expect(
    page.getByText("Nous relisons votre annonce sous 24 h et vous prévenons par email."),
  ).toBeVisible();
  await expectNoSeriousViolation(page);

  // Sent: it waits for the review, and the steps no longer change it: they
  // lead to its page (L1-14), which says so.
  await page.getByRole("link", { name: "Retour à mon espace vendeur" }).click();
  await expect(page).toHaveURL("/vendeur");
  await page.goto(`/vendeur/biens/${id}/prix`);
  await expect(page).toHaveURL(`/vendeur/biens/${id}`);
  await expect(page.getByText("Nous relisons votre annonce")).toBeVisible();
  await expect(page.getByRole("link", { name: "Reprendre la création" })).toHaveCount(0);
});

test("un bien vendu loué en mobile : bail en cours, documents locatifs, « Vendu loué » à l'aperçu", async ({
  page,
}) => {
  // DECISIONS.md 2026-12-05 (avenant n° 2): free or rented, the residence
  // use (never public), the lease saved with the characteristics.
  await signIn(page, "/vendeur/biens/nouveau");
  const next = page.getByRole("button", { name: "Continuer" });
  await next.click();
  const field = page.getByRole("combobox", { name: "Adresse du bien" });
  await field.fill("12 rue de la gare");
  await page.getByRole("option", { name: /12 Rue de la Gare/ }).click();
  await next.click();
  await expect(page).toHaveURL(/\/vendeur\/biens\/[0-9a-f-]{36}\/caracteristiques$/);
  const id = new URL(page.url()).pathname.split("/")[3];
  await page.getByLabel("Type de bien").selectOption("appartement");
  await page.getByLabel("Surface habitable").fill("32");
  await page.getByLabel("Pièces", { exact: true }).fill("1");

  // Nothing said at first; the lease only once « Loué » is chosen.
  const occupancy = page.getByRole("radiogroup", { name: "À la vente, le bien sera :" });
  await expect(occupancy.getByRole("radio", { name: "Libre" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(occupancy.getByRole("radio", { name: "Loué" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  const lease = page.getByRole("group", { name: "Le bail en cours" });
  await expect(lease).toHaveCount(0);
  await page.getByLabel("Pour vous, ce bien est :").selectOption("locative");
  await occupancy.getByRole("radio", { name: "Loué" }).click();
  await expect(lease).toBeVisible();
  await expect(
    lease.getByText(/N'indiquez ici ni le nom ni les coordonnées du locataire\.$/),
  ).toBeVisible();
  await expectNoSeriousViolation(page);

  // A lease partly typed: its nature, its start, its rent and its payments.
  await lease.getByLabel("Dépôt de garantie").fill("1 560");
  await next.click();
  const kind = lease.getByLabel("Nature du bail");
  await expect(kind).toBeFocused();
  await expect(kind).toHaveAccessibleDescription(/À renseigner pour continuer\./);
  await expect(lease.getByLabel("Loyer hors charges")).toHaveAccessibleDescription(
    /À renseigner pour continuer\./,
  );
  await kind.selectOption("meuble");
  await lease.getByLabel("Début du bail").fill("2024-09-01");
  await lease.getByLabel("Prochaine échéance").fill("2024-08-01");
  await lease.getByLabel("Loyer hors charges").fill("780");
  await lease.getByLabel("Charges locatives").fill("60,50");
  await lease
    .getByRole("radiogroup", { name: "Paiement des loyers" })
    .getByRole("radio", { name: "À jour" })
    .click();
  await next.click();
  await expect(lease.getByLabel("Prochaine échéance")).toHaveAccessibleDescription(
    /L'échéance ne peut pas précéder le début du bail\./,
  );
  await lease.getByLabel("Prochaine échéance").fill("2027-08-31");
  await next.click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);

  // Back to step 2: all of it saved.
  await page.getByRole("button", { name: "Étape précédente" }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/caracteristiques`);
  await expect(occupancy.getByRole("radio", { name: "Loué" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByLabel("Pour vous, ce bien est :")).toHaveValue("locative");
  await expect(lease.getByLabel("Nature du bail")).toHaveValue("meuble");
  await expect(lease.getByLabel("Début du bail")).toHaveValue("2024-09-01");
  await expect(lease.getByLabel("Prochaine échéance")).toHaveValue("2027-08-31");
  await expect(lease.getByLabel("Loyer hors charges")).toHaveValue("780");
  await expect(lease.getByLabel("Charges locatives")).toHaveValue("60,50");
  await expect(lease.getByLabel("Dépôt de garantie")).toHaveValue("1560");
  await expect(
    lease.getByRole("radiogroup", { name: "Paiement des loyers" }).getByRole("radio", {
      name: "À jour",
    }),
  ).toHaveAttribute("aria-checked", "true");
  await next.click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/prix`);

  // Step 3, then the preview: « Vendu loué », the nature, the rent and the
  // next term; never the deposit, the payments nor the residence use.
  await page.getByLabel("Prix de vente").fill("210 000");
  await page
    .getByRole("textbox", { name: "Description" })
    .fill("Studio meublé vendu loué, locataire en place, proche de la gare.");
  await next.click();
  await expect(page).toHaveURL(`/vendeur/biens/${id}/apercu`);
  await expect(
    page
      .getByText(
        /^Vendu loué · location meublée · loyer 780\s€ \/ mois hors charges · échéance le 31 août 2027$/,
      )
      .filter({ visible: true }),
  ).toHaveCount(1);
  await expect(page.getByText(/1\s560/)).toHaveCount(0);
  await expect(page.getByText("Bien locatif")).toHaveCount(0);
  await expect(page.getByText("À jour", { exact: true })).toHaveCount(0);
  await expectNoSeriousViolation(page);

  // The page of the property: the same row, and the residence use for the seller alone.
  await page.goto(`/vendeur/biens/${id}/infos`);
  await expect(page.getByText("Pour vous, ce bien est")).toBeVisible();
  await expect(page.getByText("Bien locatif")).toBeVisible();

  // The sale file asks for the rental documents, in « Location ».
  await page.goto(`/vendeur/biens/${id}/documents`);
  const rental = page.getByRole("region", { name: "Location" });
  await expect(rental).toBeVisible();
  await expect(rental.getByText("Bail et avenants", { exact: true })).toBeVisible();
  await expect(rental.getByText("Dernières quittances de loyer", { exact: true })).toBeVisible();
  await expect(rental.getByText("État des lieux d'entrée", { exact: true })).toBeVisible();
  await expect(rental.getByText(/^Demandées parce que votre bien sera vendu loué/)).toBeVisible();
  await expectNoSeriousViolation(page);

  // Free at the sale: the lease goes, and the rental documents are no longer asked.
  await page.goto(`/vendeur/biens/${id}/caracteristiques`);
  await occupancy.getByRole("radio", { name: "Libre" }).click();
  await expect(lease).toHaveCount(0);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL("/vendeur");
  await page.goto(`/vendeur/biens/${id}/caracteristiques`);
  await expect(occupancy.getByRole("radio", { name: "Libre" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await occupancy.getByRole("radio", { name: "Loué" }).click();
  await expect(lease.getByLabel("Loyer hors charges")).toHaveValue("");
  await page.goto(`/vendeur/biens/${id}/documents`);
  await expect(page.getByRole("region", { name: "Location" })).toHaveCount(0);
});

test("le bien d'un autre vendeur répond 404, une annonce en ligne ne se reprend pas", async ({
  page,
}) => {
  await signIn(page, "/vendeur");
  // A property of seller_b (seed), then an id that is not one.
  const response = await page.goto(
    "/vendeur/biens/5eed1000-0000-4000-8000-000000000008/caracteristiques",
  );
  expect(response?.status()).toBe(404);
  expect((await page.goto("/vendeur/biens/pas-un-id/adresse"))?.status()).toBe(404);
  // A published listing of seller_a: changed from its page (L1-14), not here.
  await page.goto("/vendeur/biens/5eed1000-0000-4000-8000-000000000001/caracteristiques");
  await expect(page).toHaveURL("/vendeur/biens/5eed1000-0000-4000-8000-000000000001");
});
