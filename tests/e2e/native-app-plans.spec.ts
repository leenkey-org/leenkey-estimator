import { devices, expect, test, type Page } from "@playwright/test";

// DECISIONS.md 2026-12-23: a plan is bought on the website, never in the
// mobile application (App Store Review Guidelines 3.1.1 and 3.1.3, Google
// Play Payments policy), and a plan bought is active there as everywhere.
// The site knows the application by its user agent, which ends with
// « LeenkeyApp » (capacitor.config.ts): the tests of « dans l'application »
// browse with it; the same pages in a browser are unchanged. Read-only on the
// seed (LK-0001: a paid plan with its adviser; LK-0003: Autonomie, both of
// seller_a): nothing is ordered, nothing is changed. Universal links and App
// Links (« /souscrire » left out of them) are checked on phones only
// (docs/APPLICATION-MOBILE.md section 7); their files are in
// tests/unit/platform/native-app.test.ts.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;

const LK0001 = "5eed1000-0000-4000-8000-000000000001";
const LK0003 = "5eed1000-0000-4000-8000-000000000003";
const ADVISOR_LK0001 = "5eed2000-0000-4000-8000-000000000001";
const NOTICE = "Les formules ne se souscrivent pas depuis l'application.";
const APP_USER_AGENT = `${devices["Pixel 7"].userAgent} LeenkeyApp`;
/** Anything that starts or invites to an order. */
const ORDER = /Choisir (Accompagné|Sérénité|ma formule)|Passer à|Commander|Voir les formules/;
const planPage = (id: string) => `/vendeur/formule?bien=${id}`;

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
}

/** No button and no link of the page starts or invites to an order. */
async function expectNoOrder(page: Page) {
  await expect(page.getByRole("button", { name: ORDER })).toHaveCount(0);
  await expect(page.getByRole("link", { name: ORDER })).toHaveCount(0);
  await expect(page.locator('a[href*="formule="], a[href^="/souscrire"]')).toHaveCount(0);
  await expect(page.locator('a[href*="stripe.com"]')).toHaveCount(0);
}

test.describe("dans l'application", () => {
  test.use({ userAgent: APP_USER_AGENT });

  test("/souscrire : la phrase neutre, aucune commande, aucune redirection", async ({ page }) => {
    const response = await page.goto(`/souscrire?bien=${LK0003}&formule=accompagne`);
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe("/souscrire");
    await expect(page.getByRole("heading", { level: 1, name: "Ma formule" })).toBeVisible();
    await expect(page.getByText(NOTICE)).toBeVisible();
    await expectNoOrder(page);
  });

  test("/tarifs : les formules et leur contenu, sans bouton d'achat, la phrase neutre", async ({
    page,
  }) => {
    test.skip(!seeded, "formules du seed requises (E2E_SEED=1)");
    await page.goto("/tarifs");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Une formule pour chaque vendeur.",
    );
    const plans = page.locator("#tarifs");
    for (const name of ["Autonomie", "Accompagné", "Sérénité"]) {
      await expect(plans.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    // Publishing for free stays.
    await expect(plans.getByRole("link", { name: "Commencer gratuitement" })).toHaveAttribute(
      "href",
      "/vendre",
    );
    await expect(plans.getByText(NOTICE)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Comparer les formules" })).toBeVisible();
    await expectNoOrder(page);
  });

  test.describe("un vendeur du seed", () => {
    test.skip(!seeded || !SEED_PASSWORD, "comptes de seed requis (E2E_SEED=1 et SEED_PASSWORD)");

    test("sa formule payante y est active : la formule, ce qu'elle comprend, ses factures, son conseiller", async ({
      page,
    }) => {
      await signIn(page, planPage(LK0001));
      await expect(page.getByRole("heading", { level: 1, name: "Ma formule" })).toBeVisible();
      await expect(page).toHaveTitle(/Ma formule/);
      // The plan in force (Accompagné in the seed; Sérénité once billing.spec.ts ran).
      const active = page.getByRole("region", { name: "Votre formule pour ce bien" });
      await expect(active).toContainText(/Accompagné|Sérénité/);
      await expect(active).toContainText(/Active jusqu'au \d{1,2} \S+ \d{4}/);
      const included = page.getByRole("region", { name: "Ce que comprend votre formule" });
      await expect(included.getByRole("listitem").first()).toBeVisible();
      const payments = page.getByRole("region", { name: "Mes factures et paiements" });
      await expect(
        payments.getByRole("listitem").filter({ hasText: "Formule Accompagné" }),
      ).toHaveCount(1);
      // Nothing to choose, no order, one neutral sentence.
      await expect(page.getByTestId("plans-not-in-app")).toHaveText(NOTICE);
      await expect(page.getByRole("list", { name: "Choisir ma formule" })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Comparer les formules" })).toHaveCount(0);
      await expect(page.getByText(/Paiement sécurisé par carte via Stripe/)).toHaveCount(0);
      await expectNoOrder(page);

      // Its rights, as everywhere: the adviser of the plan answers in the application.
      await page.goto(`/vendeur/biens/${LK0001}`);
      const card = page.getByRole("region", { name: "Mon conseiller Leenkey" });
      await expect(card.getByRole("link", { name: "Écrire à mon conseiller" })).toHaveAttribute(
        "href",
        `/messages/${ADVISOR_LK0001}`,
      );
      await expectNoOrder(page);
    });

    test("en Autonomie : sa formule, aucune formule à choisir, aucun prix d'une formule non achetée", async ({
      page,
    }) => {
      await signIn(page, planPage(LK0003));
      await expect(page.getByRole("heading", { level: 1, name: "Ma formule" })).toBeVisible();
      const active = page.getByRole("region", { name: "Votre formule pour ce bien" });
      await expect(active).toContainText("Autonomie");
      await expect(page.getByTestId("plans-not-in-app")).toHaveText(NOTICE);
      await expect(page.getByRole("list", { name: "Choisir ma formule" })).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 2, name: "Sérénité" })).toHaveCount(0);
      await expect(page.getByText(/1[\s\u00A0\u202F]?500[\s\u00A0\u202F]€/)).toHaveCount(0);
      await expectNoOrder(page);

      // An address that opens an order (an old link): the page itself, no summary.
      await page.goto(`${planPage(LK0003)}&formule=accompagne`);
      await expect(page).toHaveURL((url) => !url.searchParams.has("formule"));
      expect(new URL(page.url()).pathname).toBe("/vendeur/formule");
      await expect(
        page.getByRole("region", { name: "Récapitulatif de votre commande" }),
      ).toHaveCount(0);
      await expect(page.getByTestId("plans-not-in-app")).toBeVisible();

      // The sale is never held back: the dashboard, the adviser greyed without a way to the plans.
      await page.goto(`/vendeur/biens/${LK0003}`);
      const locked = page.getByRole("region", { name: "Mon conseiller Leenkey" });
      await expect(locked).toBeVisible();
      await expect(locked.getByRole("link")).toHaveCount(0);
      await expectNoOrder(page);
    });
  });
});

test.describe("dans un navigateur, rien ne change", () => {
  test("/souscrire : la connexion d'abord, puis la page des formules du site", async ({ page }) => {
    await page.goto(`/souscrire?bien=${LK0003}&formule=accompagne`);
    await expect(page).toHaveURL((url) => url.pathname === "/connexion");
    expect(new URL(page.url()).searchParams.get("next")).toBe(
      `/souscrire?bien=${LK0003}&formule=accompagne`,
    );
    await expect(page.getByText(NOTICE)).toHaveCount(0);
  });

  test("/tarifs : chaque formule payante mène à sa commande", async ({ page }) => {
    test.skip(!seeded, "formules du seed requises (E2E_SEED=1)");
    await page.goto("/tarifs");
    const plans = page.locator("#tarifs");
    await expect(plans.getByRole("link", { name: "Choisir Accompagné" })).toHaveAttribute(
      "href",
      "/vendeur/formule?formule=accompagne",
    );
    await expect(plans.getByRole("link", { name: "Choisir Sérénité" })).toBeVisible();
    await expect(page.getByText(NOTICE)).toHaveCount(0);
  });

  test("un vendeur du seed : /souscrire ouvre la commande, la page des formules propose de choisir", async ({
    page,
  }) => {
    test.skip(!seeded || !SEED_PASSWORD, "comptes de seed requis (E2E_SEED=1 et SEED_PASSWORD)");
    await signIn(page, `/souscrire?bien=${LK0003}&formule=accompagne`);
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/vendeur/formule" &&
        url.searchParams.get("bien") === LK0003 &&
        url.searchParams.get("formule") === "accompagne",
    );
    // The order of the plan the address carried, open; nothing is paid here.
    await expect(
      page.getByRole("region", { name: "Récapitulatif de votre commande" }),
    ).toBeVisible();
    await page.goto(planPage(LK0003));
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Un forfait fixe par bien. Jamais de commission.",
      }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Choisir ma formule" })
        .getByRole("button", { name: "Choisir Accompagné" }),
    ).toBeVisible();
    await expect(page.getByText(NOTICE)).toHaveCount(0);
    // The dashboard keeps its way to the plans.
    await page.goto(`/vendeur/biens/${LK0003}`);
    await expect(
      page
        .getByRole("region", { name: "Mon conseiller Leenkey" })
        .getByRole("link", { name: "Voir les formules" }),
    ).toHaveAttribute("href", planPage(LK0003));
  });
});
