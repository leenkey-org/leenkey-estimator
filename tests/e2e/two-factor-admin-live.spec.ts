import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { freshTotp } from "./totp";

// Two-factor authentication is mandatory for the team (DECISIONS.md
// 2026-12-18): the admin of the seed, who has no authenticator app, is sent
// to the setup before any page of the back office, opens it once the app is
// set up, and gives the code at the next sign-in. The spec then switches the
// protection off again (also when a test fails), so that the other specs
// sign the admin in with the password.
//
// Needs a server started WITHOUT ADMIN_2FA_OPTIONAL=1 (`scripts/local-stack.sh
// env` exports it for the other specs, which sign the admin in with the
// password alone): with it, the spec is skipped at its first step. Local
// stack only, E2E_SEED=1, SEED_PASSWORD and E2E_MUTATE=1 (project
// « seed-mutations »); run alone: `--no-deps tests/e2e/two-factor-admin-live.spec.ts`.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

test.skip(
  !seeded || !SEED_PASSWORD || !mutate || !localStack,
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1) : la spec active la double authentification de l'admin",
);
test.describe.configure({ mode: "serial" });

const ADMIN_EMAIL = "admin@test.leenkey.fr";
const SETUP_URL = /\/compte\/double-authentification\?obligatoire=1/;
const VERIFY_URL = /\/connexion\/verification(\?|$)/;

/** The key of the authenticator app of the admin, while this spec has it enrolled. */
let secret = "";
/** The server lets the admin in without it: nothing to test here. */
let optional = false;

const opened: BrowserContext[] = [];

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  opened.push(context);
  return context.newPage();
}

/** The password of the admin, then the terms gate of a fresh seed if it shows. */
async function typePassword(page: Page, path: string) {
  await page.goto(`/connexion?next=${encodeURIComponent(path)}`);
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Mot de passe").fill(SEED_PASSWORD ?? "");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  if (new URL(page.url()).pathname === "/conditions") {
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.waitForURL((url) => url.pathname !== "/conditions");
  }
}

async function typeCode(page: Page, code: string, button: string) {
  await page.getByLabel("Code à 6 chiffres").fill(code);
  await page.getByRole("button", { name: button, exact: true }).click();
}

test.afterAll(async ({ browser }) => {
  // Whatever happened above, the admin of the seed ends without protection.
  if (secret) {
    const page = await newPage(browser);
    try {
      await typePassword(page, "/compte/double-authentification");
      if (VERIFY_URL.test(page.url())) await typeCode(page, await freshTotp(secret), "Vérifier");
      await page.waitForURL(/\/compte\/double-authentification/);
      await typeCode(page, await freshTotp(secret), "Désactiver");
      await page.waitForURL((url) => url.pathname === "/compte");
      secret = "";
    } catch (error) {
      console.error(
        "The admin of the seed is still enrolled: remove its factor (auth.mfa_factors) or run scripts/local-stack.sh up again.",
        error,
      );
    }
  }
  await Promise.all(opened.map((context) => context.close()));
});

test("un admin sans double authentification la configure avant le back office", async ({
  browser,
}) => {
  test.slow();
  const page = await newPage(browser);
  await typePassword(page, "/admin");
  // /admin is only passed through on the way to the setup screen: the
  // address is read once the page that answers it is shown.
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await page.waitForLoadState("networkidle");
  if (new URL(page.url()).pathname === "/admin") {
    optional = true;
    test.skip(
      true,
      "serveur lancé avec ADMIN_2FA_OPTIONAL=1 : la double authentification de l'admin n'est pas imposée",
    );
  }
  await expect(page).toHaveURL(SETUP_URL);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/admin");
  await expect(
    page.getByText("La double authentification est obligatoire pour l'équipe Leenkey"),
  ).toBeVisible();

  // No page of the back office meanwhile.
  await page.goto("/admin/annonces");
  await expect(page).toHaveURL(SETUP_URL);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/admin/annonces");
  await page.goto("/admin/utilisateurs");
  await expect(page).toHaveURL(SETUP_URL);

  await page.goto(
    `/compte/double-authentification?obligatoire=1&next=${encodeURIComponent("/admin")}`,
  );
  await page.getByRole("button", { name: "Activer la double authentification" }).click();
  secret = ((await page.locator("[data-two-factor-secret]").textContent()) ?? "").trim();
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  await typeCode(page, await freshTotp(secret), "Activer");
  // Back to where the admin was going.
  await expect(page).toHaveURL("/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();
  await page.goto("/admin/annonces");
  await expect(page).toHaveURL("/admin/annonces");
});

test("à la connexion suivante, le code est demandé avant le back office", async ({ browser }) => {
  test.skip(optional, "serveur lancé avec ADMIN_2FA_OPTIONAL=1");
  test.slow();
  const page = await newPage(browser);
  await typePassword(page, "/admin/utilisateurs");
  await expect(page).toHaveURL(VERIFY_URL);
  await page.goto("/admin");
  await expect(page).toHaveURL(VERIFY_URL);
  await page.goto(`/connexion/verification?next=${encodeURIComponent("/admin/utilisateurs")}`);
  await typeCode(page, await freshTotp(secret), "Vérifier");
  await expect(page).toHaveURL("/admin/utilisateurs");
  await expect(page.getByRole("table", { name: "Comptes" })).toBeVisible();
});

test("désactivée, elle est de nouveau demandée avant le back office", async ({ browser }) => {
  test.skip(optional, "serveur lancé avec ADMIN_2FA_OPTIONAL=1");
  test.slow();
  const page = await newPage(browser);
  await typePassword(page, "/compte/double-authentification");
  await typeCode(page, await freshTotp(secret), "Vérifier");
  await expect(page).toHaveURL("/compte/double-authentification");
  await expect(
    page.getByText("vous devrez la configurer de nouveau avant de rouvrir le back office"),
  ).toBeVisible();
  await typeCode(page, await freshTotp(secret), "Désactiver");
  await expect(page).toHaveURL("/compte");
  secret = "";
  await page.goto("/admin");
  await expect(page).toHaveURL(SETUP_URL);
});
