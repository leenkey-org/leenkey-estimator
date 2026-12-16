import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// L1-24: « Ma vente » (SPEC-V2 8.7, docs/DESIGN.md 12.3), the dashboard of
// a property since « Espace vendeur à deux niveaux » (DECISIONS.md
// 2026-12-08, /vendeur/biens/[id]), read on the seed in mobile and in
// desktop; nothing is changed. Seed properties: 1 (LK-0001,
// published, Accompagné, two contacts: Chloé, financing declared, and David)
// and 2 (published) of seller_a; 15 (pending) and 16 (rejected) of seller_b.
// The property shown by default (chooseProperty) is unit-tested: the specs
// of « seed-mutations » add properties to the same sellers.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;

test.skip(!seeded || !SEED_PASSWORD, "comptes de seed requis (E2E_SEED=1 et SEED_PASSWORD)");

const property = (n: number) => `5eed1000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const dashboard = (n: number) => `/vendeur/biens/${property(n)}`;

/** Signs a seed seller in and lands on `path` (terms gate as in navigation.spec.ts). */
async function signIn(page: Page, account: "seller_a" | "seller_b", path: string) {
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
      .catch(() => {
        // Accepted by a parallel test in between: the page itself opens now.
      });
    if (new URL(page.url()).pathname === "/conditions") await page.goto(path);
  }
  await expect(page).toHaveURL(path);
}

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

// The header of the property in « Ma vente »: its name is the title of the page.
const header = (page: Page) => page.getByRole("main").locator("header");
const nextAction = (page: Page) => page.getByRole("region", { name: "Prochaine action" });

test("une vente en ligne : en-tête, prochaine action, chiffres, à faire, conversations @a11y", async ({
  page,
}) => {
  await signIn(page, "seller_a", dashboard(1));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Appartement 3 pièces avec balcon, proche gare",
  );
  await expect(page.getByRole("heading", { level: 2, name: "Tableau de bord" })).toBeVisible();

  // The header: « Ma vente », the property, its price and its publication, its step, its plan.
  const top = header(page);
  await expect(top.getByText("Ma vente", { exact: true })).toBeVisible();
  // « publié le 16 oct. », with its year when it was published the year before.
  await expect(top.getByText(/^239\s000\s€ · publié le \d{1,2} \S+( \d{4})?$/)).toBeVisible();
  // Its status: under the title on a phone, on the right from 768 px.
  await expect(top.getByText("En ligne", { exact: true }).filter({ visible: true })).toHaveCount(1);
  const progress = top.getByRole("progressbar");
  await expect(progress).toHaveAccessibleName("Étape 3 sur 6 · Gérer mes contacts et mes visites");
  await expect(top.getByText("Accompagné", { exact: true })).toBeVisible();

  // Both contacts answered, the visits come with lot 3: what waits is the
  // welcome of the adviser, not read yet (rule 3, L1-34).
  const next = nextAction(page);
  await expect(next.getByText("Votre conseiller Leenkey vous a écrit")).toBeVisible();
  await expect(next.getByRole("link", { name: "Lire le message" })).toHaveAttribute(
    "href",
    "/messages/5eed2000-0000-4000-8000-000000000001",
  );

  // Its figures: views of the last 7 days, two contacts, one qualified (Chloé).
  const figures = page.getByRole("region", { name: "Votre annonce en chiffres" });
  await expect(figures).toContainText(/\d+ vues · 7 j/);
  await expect(figures).toContainText("2 contacts");
  await expect(figures).toContainText("1 qualifié");

  // « À faire »: the tasks of the step in Accompagné, the first contact
  // ticked by the engine, the last one by the advisor.
  const todo = page.getByRole("region", { name: "À faire" });
  const tasks = todo.getByRole("listitem");
  await expect(tasks).toHaveCount(4);
  await expect(tasks.nth(0)).toContainText("Fait : Premier contact reçu");
  await expect(tasks.nth(1)).toContainText("Créneaux de visite ouverts");
  await expect(tasks.nth(3)).toContainText("Point sur les retours de visite avec le conseiller");
  await expect(tasks.nth(3)).toContainText("Par votre conseiller Leenkey");

  // The last conversations, the latest first, each to its thread.
  const conversations = page.getByRole("region", { name: "Conversations" });
  const rows = conversations.getByRole("link", { name: /^(David|Chloé)/ });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("David");
  await expect(rows.nth(0)).toHaveAttribute(
    "href",
    "/messages/5eed2000-0000-4000-8000-000000000012",
  );
  await expect(rows.nth(1)).toContainText("Chloé");
  await expect(
    conversations.getByRole("link", { name: "Toutes les conversations" }),
  ).toHaveAttribute("href", `/vendeur/biens/${property(1)}/contacts`);

  // What waits (avenant n° 2): the unread conversations, each line to its
  // section; the documents of the sale file, to the tab « Documents ».
  await expect(page.getByRole("region", { name: "Démarches en attente" })).toBeVisible();
  const documents = page.getByRole("region", { name: "Documents", exact: true });
  await expect(documents.getByRole("link", { name: "Voir mes documents" })).toHaveAttribute(
    "href",
    `/vendeur/biens/${property(1)}/documents`,
  );
  await expect(documents).toContainText(/dossier notaire/);
  // No list of the properties here any more: « Mon espace vendeur » has them.
  await expect(page.getByRole("heading", { level: 2, name: "Vos biens" })).toHaveCount(0);
  // Nothing wider than the screen (the previews cut at the end of their line).
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  expect(await seriousViolations(page)).toEqual([]);

  // « Toutes les étapes »: the six steps of the plan, the current one marked.
  await todo.getByRole("link", { name: "Toutes les étapes" }).click();
  await expect(page).toHaveURL(`/vendeur/biens/${property(1)}/etapes`);
  await expect(
    page
      .getByRole("navigation", { name: "Rubriques de votre bien" })
      .getByRole("link", { name: "Étapes" }),
  ).toHaveAttribute("aria-current", "page");
  const steps = page.getByRole("main").getByRole("region", { name: /^Étape \d sur 6 · / });
  await expect(steps).toHaveCount(6);
  await expect(steps.nth(2)).toHaveAccessibleName(
    "Étape 3 sur 6 · Gérer mes contacts et mes visites",
  );
  await expect(steps.nth(2)).toHaveAttribute("aria-current", "step");
  // Side by side in a row swiped sideways (Younes, 2026-11-07), opened on the
  // current step: the earlier ones out of the screen, nothing wider than it.
  const row = page.getByRole("region", { name: "Étapes de la vente" });
  await expect(row).toBeVisible();
  await expect(steps.nth(2)).toBeInViewport();
  await expect(steps.nth(0)).not.toBeInViewport();
  await expect(steps.nth(1)).toContainText("Terminée");
  await expect(steps.nth(2)).toContainText("Étape en cours");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    // From 768 px, « Voir l'étape suivante » and « … précédente » turn it:
    // the step before the previous one leaves the row, then comes back.
    await page.getByRole("button", { name: "Voir l'étape suivante" }).click();
    await expect(steps.nth(1)).not.toBeInViewport();
    await page.getByRole("button", { name: "Voir l'étape précédente" }).click();
    await expect(steps.nth(1)).toBeInViewport();
  } else {
    await expect(page.getByRole("button", { name: "Voir l'étape suivante" })).toBeHidden();
  }
  // The later steps wait for this one: nothing to tick by hand; the tasks the
  // data ticks lead where they are done (DECISIONS.md 2026-12-13).
  const notary = steps.nth(4);
  await expect(notary).toHaveAccessibleName(/^Étape 5 sur 6 · /);
  const chosen = notary.getByRole("listitem").filter({ hasText: "Notaire choisi" });
  await expect(chosen).not.toContainText("À cocher quand c'est fait");
  await expect(chosen.getByRole("link", { name: /^Choisir/ })).toHaveAttribute(
    "href",
    /\/vendeur\/biens\/[^/]+\/documents#notaire$/,
  );
  await expect(notary.getByRole("button")).toHaveCount(0);
  expect(await seriousViolations(page)).toEqual([]);
});

test("plusieurs biens : « Changer de bien » change le bien de « Ma vente »", async ({ page }) => {
  await signIn(page, "seller_a", dashboard(1));
  const top = header(page);
  // In the header below 1 024 px, at the top of the column of the property above.
  const trigger = page.getByRole("button", { name: /^Changer de bien/ }).filter({ visible: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: /^Changer de bien/ });
  const items = menu.getByRole("menuitem");
  await expect(items.first()).toBeVisible();
  // The seven properties of seller_a in the seed, at least (others may be
  // added), then « Toutes mes ventes ».
  expect(await items.count()).toBeGreaterThanOrEqual(8);
  await expect(items.last()).toHaveText("Toutes mes ventes");
  await expect(items.last()).toHaveAttribute("href", "/vendeur");
  await expect(menu.locator('[aria-current="page"]')).toHaveText(
    /Appartement 3 pièces avec balcon, proche gare/,
  );
  expect(await seriousViolations(page)).toEqual([]);

  await items.filter({ hasText: "Maison familiale 5 pièces avec jardin" }).click();
  await expect(page).toHaveURL(dashboard(2));
  await expect(top.getByText("Maison familiale 5 pièces avec jardin")).toBeVisible();
  await expect(top.getByText("Autonomie", { exact: true })).toBeVisible();
  // Escape closes the menu and gives the focus back to its button.
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("une annonce refusée, puis une annonce en relecture : la prochaine action le dit", async ({
  page,
}) => {
  await signIn(page, "seller_b", dashboard(16));
  const next = nextAction(page);
  await expect(next.getByText("Corrigez votre annonce")).toBeVisible();
  // The remark of Leenkey, word for word.
  await expect(next.getByText(/^La description est trop courte pour être publiée/)).toBeVisible();
  await expect(next.getByRole("link", { name: "Corriger l'annonce" })).toHaveAttribute(
    "href",
    new RegExp(`^/vendeur/biens/${property(16)}/`),
  );
  await expect(next.getByRole("link", { name: "Voir le bien" })).toHaveAttribute(
    "href",
    `/vendeur/biens/${property(16)}/infos`,
  );
  await expect(
    header(page).getByText("À corriger", { exact: true }).filter({ visible: true }),
  ).toHaveCount(1);
  expect(await seriousViolations(page)).toEqual([]);

  await page.goto(dashboard(15));
  await expect(nextAction(page).getByText("Nous relisons votre annonce")).toBeVisible();
  await expect(
    nextAction(page).getByText("Nous la relisons sous 24 h et vous prévenons par email."),
  ).toBeVisible();
  await expect(header(page).getByRole("progressbar")).toHaveAccessibleName(
    "Étape 2 sur 6 · Créer et publier mon annonce",
  );

  // A property that is not theirs: a 404 (« Ma vente » is the space of one
  // property, DECISIONS.md 2026-12-08); its old address, their own sales.
  expect((await page.goto(dashboard(1)))?.status()).toBe(404);
  await page.goto(`/vendeur?bien=${property(1)}`);
  await expect(page).toHaveURL((url) => url.pathname === "/vendeur");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon espace vendeur");
});
