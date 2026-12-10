import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";

// The notary of a property (DECISIONS.md 2026-12-02, « Coordonnées du
// notaire »): seller_a enters the notary of LK-0001 in the tab « Documents »
// (« Votre notaire »), a wrong field is said, the contact is shown with its
// email to write to, changed, then removed; the tab of a property of
// seller_b is a 404 for seller_a. The permissions are tested in
// supabase/tests/rls_property_notaries.sql. Writes in the base: local stack
// only (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1, project « seed-mutations »),
// the contact removed at the end.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);
/** The base of scripts/local-stack.sh; never a remote one. */
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54326/postgres";
const localBase = /@(127\.0\.0\.1|localhost)[:/]/.test(DATABASE_URL);

test.skip(
  !seeded || !SEED_PASSWORD || !mutate || !localStack || !localBase,
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1) : la spec écrit un notaire",
);

/** LK-0001 of seller_a, and a property of seller_b (supabase/seed/05_demo_data.sql). */
const PROPERTY = "5eed1000-0000-4000-8000-000000000001";
const OTHER = "5eed1000-0000-4000-8000-000000000008";
const TAB = `/vendeur/biens/${PROPERTY}/documents`;

function sql(statement: string): string {
  return execFileSync(
    "psql",
    [DATABASE_URL, "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", statement],
    { encoding: "utf8" },
  ).trim();
}

const clear = () => sql(`delete from public.property_notaries where property_id = '${PROPERTY}';`);
test.beforeAll(clear);
test.afterAll(clear);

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

for (const phone of [true, false]) {
  test(`le vendeur indique, modifie et retire son notaire (${phone ? "390" : "1 280"} px)`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    clear();
    const page = await openBrowser(browser, baseURL ?? "http://localhost:3100", phone);
    await signIn(page, TAB);
    const section = page.getByRole("region", { name: "Votre notaire", exact: true });
    await expect(section).toBeVisible();
    await expect(section.getByText("Vous n'avez pas encore indiqué votre notaire.")).toBeVisible();
    await expectNoSeriousViolation(page);

    // A wrong email: said on its field, focused.
    await section.getByLabel("Nom du notaire").fill("Maître Claire Durand");
    await section.getByLabel("Étude", { exact: true }).fill("Étude Durand et associés");
    await section.getByLabel("Email").fill("pas-une-adresse");
    await section.getByLabel("Téléphone").fill("01 23 45 67 89");
    await section.getByRole("button", { name: "Enregistrer" }).click();
    await expect(section.getByText("1 champ est à corriger.")).toBeVisible();
    await expect(section.getByLabel("Email")).toBeFocused();
    await expect(section.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expectNoSeriousViolation(page);

    await section.getByLabel("Email").fill("c.durand@notaires.test");
    await section.getByRole("button", { name: "Enregistrer" }).click();
    await expect(section.getByText("Coordonnées du notaire enregistrées.")).toBeVisible();
    await expect(section.getByText("Étude Durand et associés")).toBeVisible();
    await expect(
      section.getByRole("link", { name: "Écrire à votre notaire : c.durand@notaires.test" }),
    ).toHaveAttribute("href", "mailto:c.durand@notaires.test");
    await expectNoSeriousViolation(page);
    await page.screenshot({
      path: `test-results/notary-${phone ? 390 : 1280}.png`,
      fullPage: true,
    });

    // Kept after a reload, changed.
    await page.reload();
    await section.getByRole("button", { name: "Modifier" }).click();
    await section
      .getByLabel("Adresse de l'étude (facultatif)")
      .fill("5 place de la Mairie, 91600 Savigny-sur-Orge");
    await section.getByRole("button", { name: "Enregistrer" }).click();
    await expect(section.getByText("5 place de la Mairie, 91600 Savigny-sur-Orge")).toBeVisible();

    // Removed, after a confirmation.
    await section.getByRole("button", { name: "Retirer" }).click();
    const dialog = page.getByRole("dialog", { name: "Retirer les coordonnées de votre notaire ?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Retirer" }).click();
    await expect(section.getByText("Vous n'avez pas encore indiqué votre notaire.")).toBeVisible();
    expect(
      sql(`select count(*) from public.property_notaries where property_id = '${PROPERTY}'`),
    ).toBe("0");

    // The tab of a property of seller_b: a 404.
    const other = await page.goto(`/vendeur/biens/${OTHER}/documents`);
    expect(other?.status()).toBe(404);
    await page.context().close();
  });
}
