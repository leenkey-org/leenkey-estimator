import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

// « Espace vendeur à deux niveaux » (avenant n° 2, DECISIONS.md 2026-11-27 and
// 2026-12-08, docs/maquettes/EspaceVendeur.dc.html and MaVente.dc.html):
// « Mon espace vendeur » (/vendeur), every sale of the seller with its
// counters; « Ma vente » (/vendeur/biens/[id]), the sections of one property,
// in tabs under the header below 1 024 px and in the column of the property
// above; the old addresses that keep working. Read on the seed (seller_a
// sells seven properties at least: 1 to 5 online, 6 and 7 in review; seller_b
// nine, 16 to correct); nothing is changed. The seller with one property:
// tests/e2e/seller-space-live.spec.ts.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;

const property = (n: number) => `5eed1000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sale = (n: number) => `/vendeur/biens/${property(n)}`;
const LK0001 = "Appartement 3 pièces avec balcon, proche gare";
const LK0016 = "Appartement 3 pièces";

/** Signs an account in and lands on `path` (terms gate as in navigation.spec.ts). */
async function signIn(page: Page, email: string, password: string, path: string) {
  await page.goto(`/connexion?next=${encodeURIComponent(path)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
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
}

const seed = (page: Page, account: "seller_a" | "seller_b", path: string) =>
  signIn(page, `${account}@test.leenkey.fr`, SEED_PASSWORD ?? "", path);

async function seriousViolations(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  // Nothing waits below the screen (DESIGN.md 9): axe reads the whole page.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      id: violation.id,
      targets: violation.nodes.map((node) => node.target.join(" ")),
    }));
}

async function fitsTheScreen(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

/** The card of a sale on « Mon espace vendeur », by its name. */
const card = (page: Page, name: string): Locator =>
  page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });

/** The sections of « Ma vente »: the tabs below 1 024 px, the column above (one shown). */
const sections = (page: Page) => page.getByRole("navigation", { name: "Rubriques de votre bien" });

/** Captures at 390, 768 and 1 280 px when SHOTS_DIR is set (the review of the screens). */
async function shots(page: Page, name: string) {
  const directory = process.env.SHOTS_DIR;
  if (!directory) return;
  const size = page.viewportSize();
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${directory}/${name}-${width}.png`, fullPage: true });
  }
  if (size) await page.setViewportSize(size);
}

test.describe("comptes de seed", () => {
  test.skip(!seeded || !SEED_PASSWORD, "comptes de seed requis (E2E_SEED=1 et SEED_PASSWORD)");

  test("Mon espace vendeur : tuiles, onglets, une carte par vente avec ses compteurs @a11y", async ({
    page,
  }) => {
    await seed(page, "seller_a", "/vendeur");
    await expect(page).toHaveURL("/vendeur");
    await expect(page).toHaveTitle("Mon espace vendeur · Leenkey");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon espace vendeur");
    await expect(page.getByText("Bonjour Alice", { exact: true })).toBeVisible();
    await expect(page.getByText("Retrouvez et pilotez l'ensemble de vos ventes.")).toBeVisible();

    // The tiles: online, sold (none in the seed), the actions to do.
    const tiles = page.getByRole("region", { name: "Vos ventes en chiffres" });
    await expect(tiles).toContainText(/\d+\s*biens en ligne/);
    await expect(tiles).toContainText(/\d+\s*actions? à faire/);
    await expect(tiles).not.toContainText("vendu");

    // « Mes ventes »: « Vendre un bien » to the creation, the tab « En cours » current.
    const sales = page.getByRole("region", { name: "Mes ventes" });
    await expect(sales.getByRole("link", { name: "Vendre un bien" })).toHaveAttribute(
      "href",
      "/vendeur/biens/nouveau",
    );
    const tabs = sales.getByRole("navigation", { name: "Mes ventes par état" });
    await expect(tabs.getByRole("link", { name: /^En cours \(\d+\)$/ })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // A card: status, plan, step, next action, the way into « Ma vente »;
    // never the views (answer 4: they stay on its dashboard).
    const first = card(page, LK0001);
    await expect(first).toBeVisible();
    await expect(first.getByText("En ligne", { exact: true })).toBeVisible();
    await expect(first.getByText("Formule Accompagné", { exact: true })).toBeVisible();
    await expect(first.getByRole("progressbar")).toHaveAccessibleName(
      "Étape 3 sur 6 · Gérer mes contacts et mes visites",
    );
    await expect(first.getByText("Prochaine action", { exact: true })).toBeVisible();
    // The welcome of the adviser, unread in the seed (rule 3 of the next action).
    await expect(first).toContainText("Votre conseiller Leenkey vous a écrit");
    await expect(first.getByRole("link", { name: `Gérer ma vente : ${LK0001}` })).toHaveAttribute(
      "href",
      sale(1),
    );
    await expect(first).not.toContainText("vues");
    // What waits, when something does: each counter says what it counts.
    const waiting = first.getByRole("list", { name: "En attente" });
    if ((await waiting.count()) > 0) {
      for (const text of await waiting.getByRole("listitem").allInnerTexts()) {
        expect(text).toMatch(
          /^\d+ (conversations? non lues?|offres? à traiter|visites? à venir|documents? manquants?|documents? à actualiser)$/,
        );
      }
    }
    // In review: the next action says Leenkey reads it, no action to do.
    await expect(card(page, "Maison 5 pièces à rafraîchir avec jardin")).toContainText(
      "Nous relisons votre annonce",
    );
    await fitsTheScreen(page);
    expect(await seriousViolations(page)).toEqual([]);
    await shots(page, "seller-space");

    // A tab without a sale (no sold property in the seed): « En cours » again.
    await page.goto("/vendeur?onglet=terminees");
    await expect(tabs.getByRole("link", { name: /^En cours \(\d+\)$/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("une annonce à corriger : sa carte le dit, et mène à « Ma vente »", async ({ page }) => {
    await seed(page, "seller_b", "/vendeur");
    const rejected = card(page, LK0016).filter({
      has: page.locator(`a[href="${sale(16)}"]`),
    });
    await expect(rejected.getByText("À corriger", { exact: true })).toBeVisible();
    await expect(rejected).toContainText("Corrigez votre annonce");
    await rejected.getByRole("link", { name: /^Gérer ma vente/ }).click();
    await expect(page).toHaveURL(sale(16));
    await expect(page.getByRole("region", { name: "Prochaine action" })).toContainText(
      "Corrigez votre annonce",
    );
  });

  for (const width of [390, 1280]) {
    test(`Ma vente à ${width} px : en-tête, rubriques au clavier, Contacts et Conseiller @a11y`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await seed(page, "seller_a", "/vendeur");
      await page.getByRole("link", { name: `Gérer ma vente : ${LK0001}` }).click();
      await expect(page).toHaveURL(sale(1));
      await expect(page).toHaveTitle(`Tableau de bord · ${LK0001} · Ma vente · Leenkey`);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(LK0001);
      await expect(main.locator("header").getByText("Ma vente", { exact: true })).toBeVisible();
      await expect(main.getByRole("heading", { level: 2, name: "Tableau de bord" })).toBeVisible();

      // The ten sections, the dashboard current; one navigation shown at a time.
      await expect(sections(page)).toHaveCount(1);
      await expect(sections(page).getByRole("link")).toHaveText([
        "Tableau de bord",
        "Étapes",
        "Informations du bien",
        "Annonce et photos",
        /^Contacts/,
        /^Visites/,
        /^Offres/,
        "Documents",
        "Conseiller Leenkey",
        "Formule",
      ]);
      await expect(sections(page).getByRole("link", { name: "Tableau de bord" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(sections(page).getByRole("link", { name: "Formule" })).toHaveAttribute(
        "href",
        `/vendeur/formule?bien=${property(1)}`,
      );
      // The way back to « Mon espace vendeur » and « Changer de bien »: in the
      // header below 1 024 px, in the column above.
      const back = page.getByRole("link", { name: "Mon espace vendeur" }).filter({ visible: true });
      await expect(back).toHaveCount(1);
      await expect(back).toHaveAttribute("href", "/vendeur");
      await expect(
        page.getByRole("button", { name: /^Changer de bien/ }).filter({ visible: true }),
      ).toHaveCount(1);
      if (width >= 1024) {
        // From 1 024 px, the column of the property instead of the column of the space.
        await expect(
          page.getByRole("navigation", { name: "Navigation de l'espace vendeur" }),
        ).toHaveCount(0);
      }
      await fitsTheScreen(page);
      expect(await seriousViolations(page)).toEqual([]);
      await shots(page, `ma-vente-${width}`);

      // A section reached with the keyboard.
      await sections(page)
        .getByRole("link", { name: /^Visites/ })
        .focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`${sale(1)}/visites`);
      await expect(sections(page).getByRole("link", { name: /^Visites/ })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(LK0001);

      // « Contacts »: the conversations of this property only, each to the messaging.
      await sections(page)
        .getByRole("link", { name: /^Contacts/ })
        .click();
      await expect(page).toHaveURL(`${sale(1)}/contacts`);
      await expect(page).toHaveTitle(`Contacts · ${LK0001} · Ma vente · Leenkey`);
      const contacts = main.getByRole("region", { name: "Contacts" });
      const rows = contacts.getByRole("link", { name: /^(David|Chloé)/ });
      await expect(rows).toHaveCount(2);
      await expect(contacts.getByRole("link", { name: /^David/ })).toHaveAttribute(
        "href",
        "/messages/5eed2000-0000-4000-8000-000000000012",
      );
      await expect(contacts.getByRole("link", { name: "Toute la messagerie" })).toHaveAttribute(
        "href",
        "/messages",
      );
      // Never the adviser here: he has his own section.
      await expect(contacts).not.toContainText("Mon conseiller Leenkey");
      expect(await seriousViolations(page)).toEqual([]);

      // « Conseiller Leenkey »: the card of the dashboard, the plan Accompagné.
      await sections(page).getByRole("link", { name: "Conseiller Leenkey" }).click();
      await expect(page).toHaveURL(`${sale(1)}/conseiller`);
      const adviser = main.getByRole("region", { name: "Mon conseiller Leenkey" });
      await expect(adviser).toContainText("Bonjour, je suis votre conseiller Leenkey");
      await expect(adviser.getByRole("link", { name: "Écrire à mon conseiller" })).toHaveAttribute(
        "href",
        "/messages/5eed2000-0000-4000-8000-000000000001",
      );
      expect(await seriousViolations(page)).toEqual([]);

      // « Annonce et photos »: one section, two sub-tabs.
      await sections(page).getByRole("link", { name: "Annonce et photos" }).click();
      await expect(page).toHaveURL(`${sale(1)}/annonce`);
      const sub = page.getByRole("navigation", { name: "Annonce et photos" });
      await sub.getByRole("link", { name: "Photos" }).click();
      await expect(page).toHaveURL(`${sale(1)}/photos`);
      await expect(sections(page).getByRole("link", { name: "Annonce et photos" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await fitsTheScreen(page);

      // Back to « Mon espace vendeur ».
      await page
        .getByRole("link", { name: "Mon espace vendeur" })
        .filter({ visible: true })
        .click();
      await expect(page).toHaveURL("/vendeur");
    });
  }

  test("une vente en Autonomie : « Conseiller Leenkey » invite aux formules", async ({ page }) => {
    await seed(page, "seller_a", `${sale(3)}/conseiller`);
    const locked = page.getByRole("main").getByRole("region", { name: "Mon conseiller Leenkey" });
    await expect(locked).toContainText("Accessible avec la formule Accompagné");
    await expect(locked.getByRole("link", { name: "Voir les formules" })).toHaveAttribute(
      "href",
      `/vendeur/formule?bien=${property(3)}`,
    );
  });

  test("les anciennes adresses mènent aux nouvelles pages", async ({ page }) => {
    await seed(page, "seller_a", "/vendeur");
    // « Ma vente » of a property, from the links of the notifications of a step.
    await page.goto(`/vendeur?bien=${property(1)}`);
    await expect(page).toHaveURL(sale(1));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(LK0001);
    // « Dossier »: « Mon espace vendeur ».
    await page.goto("/vendeur/dossier");
    await expect(page).toHaveURL("/vendeur");
    // A property of someone else asked: their own sales, never an error.
    await page.goto(`/vendeur?bien=${property(8)}`);
    await expect(page).toHaveURL((url) => url.pathname === "/vendeur");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon espace vendeur");
    // The sections the notifications and the emails lead to stay where they were.
    for (const section of ["etapes", "annonce", "photos", "visites", "offres", "documents"]) {
      const response = await page.goto(`${sale(1)}/${section}`);
      expect(response?.status(), section).toBe(200);
      await expect(page, section).toHaveURL(`${sale(1)}/${section}`);
    }
    // The information of the property moved under /infos.
    await page.goto(`${sale(1)}/infos`);
    await expect(page.getByRole("region", { name: "Caractéristiques" })).toBeVisible();
  });
});
