import AxeBuilder from "@axe-core/playwright";
import {
  devices,
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Page,
} from "@playwright/test";

// L3-05 (SPEC-V2 15, « Analyse IA »): the documents of a sale file read by
// the assistant. The seller files a document, the scheduled task analyses it
// (called here with the CRON_SECRET of the local stack, the model of the
// tests), the reading aid shows under the document; a document « illisible »
// raises the warning; « Afficher sur l'annonce » puts its facts on the
// public listing; a buyer the document is shared with reads the summary
// meant for them. The documents are removed at the end, and the
// notification of the document to check is read (its email never leaves). A
// local stack just made by `scripts/local-stack.sh up` only (E2E_SEED=1,
// SEED_PASSWORD, E2E_MUTATE=1, AI_MOCK=1, CRON_SECRET). Seed used: LK-0001 of
// seller_a and its conversation with buyer_c, as tests/e2e/sale-file-live.spec.ts:
// this spec runs in its own project (« seed-documents »), after the specs
// that change the seed are done, never beside them.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const CRON_SECRET = process.env.CRON_SECRET;
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

test.skip(
  !seeded || !SEED_PASSWORD || !mutate || !localStack,
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1) : la spec dépose des documents",
);
test.skip(!CRON_SECRET, "CRON_SECRET de la pile locale requis (scripts/local-stack.sh env)");
// The model of the tests only: never a call of the real one from a test.
test.skip(process.env.AI_MOCK !== "1", "AI_MOCK=1 requis : l'analyse est celle du modèle de test");

const PROPERTY = "5eed1000-0000-4000-8000-000000000001";
const TAB = `/vendeur/biens/${PROPERTY}/documents`;
const TASK = "/api/cron/analyze-documents";
const MENTION =
  "Aide à la lecture générée automatiquement. Elle ne remplace ni le diagnostiqueur ni le notaire.";

/** The smallest PDF a reader opens. */
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "latin1",
);

function consentCookie(baseURL: string) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  return { name: "lk_consent", value: `v1.0.${day}`, url: baseURL };
}

async function openBrowser(browser: Browser, baseURL: string, phone: boolean): Promise<Page> {
  const context = await browser.newContext(
    phone
      ? { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, baseURL }
      : { viewport: { width: 1280, height: 900 }, baseURL },
  );
  await context.addCookies([consentCookie(baseURL)]);
  return context.newPage();
}

async function signIn(page: Page, account: "seller_a" | "buyer_c", path: string) {
  await page.goto(`/connexion?next=${encodeURIComponent(path)}`);
  await page.getByLabel("Email").fill(`${account}@test.leenkey.fr`);
  await page.getByLabel("Mot de passe").fill(SEED_PASSWORD ?? "");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(path);
  if (new URL(page.url()).pathname === "/conditions") {
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Continuer" }).click();
    await page
      .waitForURL((url) => url.pathname !== "/conditions", { timeout: 5_000 })
      .catch(() => {});
    if (new URL(page.url()).pathname === "/conditions") await page.goto(path);
  }
}

async function expectNoSeriousViolation(page: Page) {
  // The title arrives with the streamed metadata: wait for it before axe.
  await page.waitForFunction(() => document.title.trim().length > 0);
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => violation.id);
  expect(serious).toEqual([]);
}

/** One run of the scheduled task (three documents at most). */
async function runTask(request: APIRequestContext) {
  const response = await request.get(TASK, { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
  expect(response.status()).toBe(200);
}

/** Files a document and gives the scheduled task the runs it needs to read it. */
async function fileAndAnalyse(
  seller: Page,
  request: APIRequestContext,
  document: { fileName: string; type: string; title: string; shown: string | RegExp },
) {
  await seller
    .getByLabel("Fichier")
    .setInputFiles({ name: document.fileName, mimeType: "application/pdf", buffer: PDF });
  await seller.getByLabel("Type de document").selectOption(document.type);
  await seller.getByLabel("Nom du document").fill(document.title);
  await seller.getByRole("button", { name: "Déposer le document" }).click();
  await expect(seller.getByRole("link", { name: document.title, exact: true })).toBeVisible({
    timeout: 20_000,
  });
  // Only as many runs as this document needs: what else waits is not this spec's.
  await expect(async () => {
    await runTask(request);
    await seller.reload();
    // In the line of this document: another one of the property may show the same words.
    const line = seller
      .getByRole("listitem")
      .filter({ has: seller.getByRole("link", { name: document.title, exact: true }) });
    await expect(line.getByText(document.shown).first()).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 90_000 });
}

const bell = (page: Page) =>
  page.getByRole("button", { name: /^Notifications/ }).locator("visible=true");
const panel = (page: Page) => page.getByRole("dialog", { name: "Notifications" });

test("analyse des documents : aide à la lecture, document à vérifier, annonce, acquéreur", async ({
  browser,
  baseURL,
  request,
}) => {
  test.setTimeout(300_000);
  const base = baseURL ?? "http://localhost:3100";
  const seller = await openBrowser(browser, base, false);
  const buyer = await openBrowser(browser, base, true);
  const CARREZ = "Mesurage test analyse";
  const PV = "PV illisible test";

  await test.step("la tâche planifiée ne s'ouvre qu'avec son secret", async () => {
    expect((await request.get(TASK)).status()).toBe(401);
  });

  await test.step("le vendeur dépose un mesurage : son aide à la lecture s'affiche", async () => {
    await signIn(seller, "seller_a", TAB);
    await expect(seller.getByRole("heading", { name: "Documents", level: 2 })).toBeVisible();
    await expect(seller.getByText(/lus par notre assistant \(modèle d'Anthropic/)).toBeVisible();
    await fileAndAnalyse(seller, request, {
      fileName: "mesurage.pdf",
      type: "carrez",
      title: CARREZ,
      shown: "Résumé de l'assistant de test pour le vendeur (carrez).",
    });
    // The synthesis first, the detail folded (Cédric, 2026-12-06).
    await expect(seller.getByText("Points clés").first()).toBeHidden();
    await seller.getByText("Voir le détail", { exact: true }).first().click();
    await expect(seller.getByText("Points clés").first()).toBeVisible();
    await expect(seller.getByText(MENTION).first()).toBeVisible();
    // LK-0001 is under Accompagné (`ai_extended`, DECISIONS.md 2026-12-10):
    // the full analysis, never the quick read nor the example.
    await expect(seller.getByText("Lecture rapide", { exact: true })).toHaveCount(0);
    await expect(seller.getByRole("region", { name: "Exemple d'analyse complète" })).toHaveCount(0);
    await expectNoSeriousViolation(seller);
  });

  await test.step("un document illisible est signalé au vendeur, et ne montre rien sur l'annonce", async () => {
    await fileAndAnalyse(seller, request, {
      fileName: "pv.pdf",
      type: "pv_ag",
      title: PV,
      shown: /Document à vérifier\s: illisible\./,
    });
    await expect(
      seller.getByRole("button", { name: `Afficher sur l'annonce : ${PV}` }),
    ).toHaveCount(0);
    // Its notification is read here: nothing is left in the bell of seller_a
    // for another spec, and the email of a notification read never leaves.
    await bell(seller).click();
    await expect(
      panel(seller).getByText("Un document de votre dossier est à vérifier").first(),
    ).toBeVisible();
    await panel(seller).getByRole("button", { name: "Tout marquer comme lu" }).click();
    await seller.keyboard.press("Escape");
  });

  await test.step("le vendeur partage le dossier : l'acquéreur lit le résumé qui lui est destiné", async () => {
    // The choice of the documents (DECISIONS.md 2026-12-09): « Tout le dossier ».
    await seller
      .getByRole("button", { name: "Choisir les documents à partager avec Chloé" })
      .click();
    const choice = seller.getByRole("dialog", { name: "Partager avec Chloé" });
    await choice.getByRole("button", { name: "Tout le dossier" }).click();
    await choice.getByRole("button", { name: /^Partager \d+ documents?$/ }).click();
    await expect(seller.getByRole("dialog")).toHaveCount(0);
    await expect(seller.getByText(/documents? partagés? avec Chloé\./).first()).toBeVisible();
    await signIn(buyer, "buyer_c", "/acquereur/documents");
    await expect(buyer.getByRole("link", { name: `Ouvrir ${CARREZ}` })).toBeVisible();
    await expect(
      buyer.getByText("Résumé de l'assistant de test pour l'acquéreur (carrez).").first(),
    ).toBeVisible();
    await expect(buyer.getByText(/pour le vendeur/)).toHaveCount(0);
    // The document to check is shared too, without a reading aid.
    await expect(buyer.getByRole("link", { name: `Ouvrir ${PV}` })).toBeVisible();
    await expect(buyer.getByText(/\(pv_ag\)/)).toHaveCount(0);
    await expect(buyer.getByText(MENTION).first()).toBeVisible();
    await expectNoSeriousViolation(buyer);
  });

  await test.step("« Afficher sur l'annonce » : le fait apparaît sur l'annonce publique", async () => {
    const listingHref =
      (await buyer.getByRole("link", { name: "Voir l'annonce" }).first().getAttribute("href")) ??
      "";
    expect(listingHref).toMatch(/^\/annonce\//);
    const visitor = await openBrowser(browser, base, false);
    await visitor.goto(listingHref);
    const block = visitor.getByRole("heading", { name: "D'après les documents du vendeur" });
    await expect(block).toHaveCount(0);

    await seller.getByRole("button", { name: `Afficher sur l'annonce : ${CARREZ}` }).click();
    await expect(
      seller.getByRole("button", { name: `Retirer de l'annonce : ${CARREZ}` }),
    ).toBeVisible();
    await visitor.reload();
    await expect(block).toBeVisible();
    await expect(visitor.getByText("Source : Mesurage loi Carrez")).toBeVisible();
    await expect(visitor.getByText(/66,5\sm²/).first()).toBeVisible();
    await expect(visitor.getByText(MENTION).first()).toBeVisible();
    // Never the name the seller gave the document.
    await expect(visitor.getByText(CARREZ)).toHaveCount(0);
    await expectNoSeriousViolation(visitor);

    await seller.getByRole("button", { name: `Retirer de l'annonce : ${CARREZ}` }).click();
    await expect(
      seller.getByRole("button", { name: `Afficher sur l'annonce : ${CARREZ}` }),
    ).toBeVisible();
    await visitor.reload();
    await expect(block).toHaveCount(0);
    await visitor.context().close();
  });

  await test.step("les documents retirés, plus rien n'est lu par l'acquéreur", async () => {
    for (const title of [CARREZ, PV]) {
      await seller.getByRole("button", { name: `Retirer ${title}`, exact: true }).click();
      await seller.getByRole("dialog").getByRole("button", { name: "Retirer le document" }).click();
      await expect(seller.getByRole("link", { name: title, exact: true })).toHaveCount(0);
    }
    await buyer.reload();
    await expect(buyer.getByText(/Résumé de l'assistant de test/)).toHaveCount(0);
  });

  // DECISIONS.md 2026-12-04: minutes that mention a dispute, when the seller
  // has not said one is in progress (LK-0001, a flat, nothing said in the
  // seed); since 2026-12-06 one of the « Points à vérifier ».
  const points = seller.getByRole("heading", { name: "Points à vérifier" });
  await test.step("un PV d'AG qui mentionne une procédure : le vendeur est invité à vérifier sa réponse", async () => {
    const DISPUTE = "PV litige test";
    const alert = points;
    await expect(alert).toHaveCount(0);
    await fileAndAnalyse(seller, request, {
      fileName: "pv-litige.pdf",
      type: "pv_ag",
      title: DISPUTE,
      shown: "Résumé de l'assistant de test pour le vendeur (pv_ag).",
    });
    await expect(alert).toBeVisible();
    await expect(seller.getByText("Litige dans la copropriété", { exact: true })).toBeVisible();
    await expect(
      seller.getByText(/«\sPV litige test\s» mentionne une procédure en cours/),
    ).toBeVisible();
    await expect(seller.getByRole("link", { name: "Modifier ma réponse" })).toHaveAttribute(
      "href",
      /\/vendeur\/biens\/5eed1000-0000-4000-8000-000000000001\/(modifier\/)?caracteristiques$/,
    );
    await expectNoSeriousViolation(seller);
    await seller.getByRole("button", { name: `Retirer ${DISPUTE}`, exact: true }).click();
    await seller.getByRole("dialog").getByRole("button", { name: "Retirer le document" }).click();
    await expect(seller.getByRole("link", { name: DISPUTE, exact: true })).toHaveCount(0);
    await expect(alert).toHaveCount(0);
  });

  // « Détection des incohérences » (DECISIONS.md 2026-12-06): a DPE whose
  // values differ from what LK-0001 declares (D / D, 215 kWh, 40 kg, 68 m²);
  // the model of the tests reads them apart from a title with « ecart ».
  await test.step("un DPE qui diffère des réponses du vendeur : les points à vérifier s'affichent", async () => {
    const DPE = "DPE ecart test";
    await expect(points).toHaveCount(0);
    await fileAndAnalyse(seller, request, {
      fileName: "dpe-ecart.pdf",
      type: "dpe",
      title: DPE,
      shown: "Résumé de l'assistant de test pour le vendeur (dpe).",
    });
    await expect(points).toBeVisible();
    await expect(seller.getByText("Classe énergie (DPE)", { exact: true })).toBeVisible();
    await expect(
      seller.getByText("Vous avez indiqué D ; le document « DPE ecart test » indique E."),
    ).toHaveCount(2); // the energy class and the climate class
    await expect(seller.getByText(/indique 290 kWh\/m²\/an\./)).toBeVisible();
    await expect(seller.getByRole("link", { name: "Modifier ma réponse" })).toHaveAttribute(
      "href",
      /\/vendeur\/biens\/5eed1000-0000-4000-8000-000000000001\/(modifier\/)?caracteristiques$/,
    );
    await expectNoSeriousViolation(seller);
    await seller.getByRole("button", { name: `Retirer ${DPE}`, exact: true }).click();
    await seller.getByRole("dialog").getByRole("button", { name: "Retirer le document" }).click();
    await expect(seller.getByRole("link", { name: DPE, exact: true })).toHaveCount(0);
    await expect(points).toHaveCount(0);
  });

  // « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
  // 2026-12-08): a DPE the model of the tests dates 10 January 2012 (a title
  // with « ancien »), valid 10 years: « À actualiser » since 9 January 2022.
  await test.step("un DPE ancien : il apparaît dans les documents à actualiser, puis disparaît une fois retiré", async () => {
    const OLD = "DPE ancien test";
    const card = seller.getByRole("region", { name: "Documents à actualiser ou à compléter" });
    const item = card.locator("li", { hasText: OLD });
    await expect(item).toHaveCount(0);
    await fileAndAnalyse(seller, request, {
      fileName: "dpe-ancien.pdf",
      type: "dpe",
      title: OLD,
      shown: "Résumé de l'assistant de test pour le vendeur (dpe).",
    });
    await expect(item).toBeVisible();
    await expect(item).toContainText("À actualiser");
    await expect(item).toContainText(/valable jusqu'au 9\sjanvier\s2022/);
    await expect(item).toContainText("à demander à votre diagnostiqueur");
    // Never in the « Points à vérifier »: its values agree with LK-0001.
    await expect(points).toHaveCount(0);
    // « Déposer la pièce »: the form of the tab, its type chosen.
    const upload = item.getByRole("link", { name: "Déposer la pièce : DPE" });
    await expect(upload).toHaveAttribute("href", /\/documents\?piece=dpe#deposer$/);
    await upload.click();
    await expect(seller).toHaveURL(/\?piece=dpe#deposer$/);
    await expect(seller.getByLabel("Type de document")).toHaveValue("dpe");
    await expectNoSeriousViolation(seller);
    await seller.getByRole("button", { name: `Retirer ${OLD}`, exact: true }).click();
    await seller.getByRole("dialog").getByRole("button", { name: "Retirer le document" }).click();
    await expect(seller.getByRole("link", { name: OLD, exact: true })).toHaveCount(0);
    await expect(item).toHaveCount(0);
  });
});

// « IA par formule » (DECISIONS.md 2026-12-10): LK-0002 of seller_a is under
// Autonomie (no `ai_extended`). A document filed gets a quick read (its type,
// its date, its validity), never a summary; the tab shows once an example of
// the full analysis, labelled « Exemple », with the plans that include it. At
// 1 280 px, then at 390 px, where the document is removed.
test("Autonomie : lecture rapide d'un document et exemple d'analyse complète", async ({
  browser,
  baseURL,
  request,
}) => {
  test.setTimeout(180_000);
  const base = baseURL ?? "http://localhost:3100";
  const HOUSE = "5eed1000-0000-4000-8000-000000000002";
  const HOUSE_TAB = `/vendeur/biens/${HOUSE}/documents`;
  const DPE = "DPE lecture rapide test";
  for (const phone of [false, true]) {
    const seller = await openBrowser(browser, base, phone);
    await signIn(seller, "seller_a", HOUSE_TAB);
    const example = seller.getByRole("region", { name: "Exemple d'analyse complète" });
    if (!phone) {
      await expect(example).toHaveCount(0);
      await fileAndAnalyse(seller, request, {
        fileName: "dpe-rapide.pdf",
        type: "dpe",
        title: DPE,
        shown: "Lecture rapide",
      });
    }
    // The quick read: the date read, the end of validity written in the
    // document (the model of the tests: 14 March 2025, 10 years), no summary.
    await expect(seller.getByText(/Document daté du 14\smars\s2025/).first()).toBeVisible();
    await expect(
      seller.getByText(/Fin de validité indiquée dans le document\s: 14\smars\s2035/).first(),
    ).toBeVisible();
    await expect(
      seller.getByText("Résumé de l'assistant de test pour le vendeur (dpe)."),
    ).toHaveCount(0);
    // The example, never their document.
    await expect(example).toBeVisible();
    await expect(example.getByText("Exemple", { exact: true })).toBeVisible();
    await expect(example).toContainText("Ce n'est pas l'un de vos documents.");
    await expect(example).toContainText("Analyse complète incluse avec Accompagné et Sérénité");
    await expect(example.getByRole("link", { name: "Choisir une formule" })).toHaveAttribute(
      "href",
      `/vendeur/formule?bien=${HOUSE}`,
    );
    await expectNoSeriousViolation(seller);
    if (phone) {
      await seller.getByRole("button", { name: `Retirer ${DPE}`, exact: true }).click();
      await seller.getByRole("dialog").getByRole("button", { name: "Retirer le document" }).click();
      await expect(seller.getByRole("link", { name: DPE, exact: true })).toHaveCount(0);
      await expect(example).toHaveCount(0);
    }
    await seller.context().close();
  }
});
