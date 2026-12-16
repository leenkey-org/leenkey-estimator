import { execFileSync } from "node:child_process";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";

// Tasks of the sale ticked from the data (Cédric, DECISIONS.md 2026-12-13):
// on « Toutes les étapes » of LK-0002, « Notaire choisi » has no « Fait »
// but a button « Choisir », which leads to the form « Votre notaire » of the
// tab « Documents »; the notary entered, the task is done (ticked by the
// database, 20261214120000_sale_tasks_auto.sql) and its button is gone; the
// notary removed, the task is to do again. The permissions are tested in
// supabase/tests/rls_sale_tasks_auto.sql. Writes in the base: local stack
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

/**
 * LK-0002 of seller_a (supabase/seed/05_demo_data.sql): not LK-0001, whose
 * notary sale-file-notary-live.spec.ts writes at the same time.
 */
const PROPERTY = "5eed1000-0000-4000-8000-000000000002";
const STEPS = `/vendeur/biens/${PROPERTY}/etapes`;

function sql(statement: string): string {
  return execFileSync(
    "psql",
    [DATABASE_URL, "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", statement],
    { encoding: "utf8" },
  ).trim();
}

const clear = () => sql(`delete from public.property_notaries where property_id = '${PROPERTY}';`);
// The two widths write the same notary: one after the other.
test.describe.configure({ mode: "serial" });
test.beforeAll(clear);
test.afterAll(clear);

/** Whether « Notaire choisi » of the plan of the sale is done, as the database says. */
const notaryChosen = () =>
  sql(`select exists (
         select 1 from public.sale_task_status st
           join public.sale_step_tasks t on t.id = st.task_id and t.code = 'notary_chosen'
           join public.sale_steps s on s.id = t.step_id
           join public.sale_progress sp on sp.property_id = st.property_id and sp.plan = s.plan
          where st.property_id = '${PROPERTY}' and st.done_at is not null)`);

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

/** The line « Notaire choisi » of « Préparer ma vente avec le notaire ». */
const notaryLine = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("region", { name: /^Étape 5 sur 6 · / })
    .getByRole("listitem")
    .filter({ hasText: "Notaire choisi" });

for (const phone of [true, false]) {
  test(`« Notaire choisi » : « Choisir » mène au formulaire, le notaire enregistré coche la tâche (${phone ? "390" : "1 280"} px)`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    clear();
    expect(notaryChosen()).toBe("f");
    const page = await openBrowser(browser, baseURL ?? "http://localhost:3100", phone);
    await signIn(page, STEPS);

    // No « Fait » by hand any more: the button of the task.
    const line = notaryLine(page);
    await expect(line).toBeVisible();
    await expect(line).not.toContainText("À cocher quand c'est fait");
    await expect(line.getByRole("button")).toHaveCount(0);
    const choose = line.getByRole("link", { name: /^Choisir/ });
    await expect(choose).toHaveAttribute("href", `/vendeur/biens/${PROPERTY}/documents#notaire`);

    // « Choisir »: the form « Votre notaire » of the tab « Documents ».
    await choose.click();
    await page.waitForURL(
      (url) => url.pathname === `/vendeur/biens/${PROPERTY}/documents` && url.hash === "#notaire",
    );
    const section = page.getByRole("region", { name: "Votre notaire", exact: true });
    await expect(section).toBeVisible();
    await expect(section.getByText("Vous n'avez pas encore indiqué votre notaire.")).toBeVisible();
    await expect(section.getByLabel("Nom du notaire")).toBeVisible();
    await page.screenshot({
      path: `test-results/sale-tasks-notary-form-${phone ? 390 : 1280}.png`,
      fullPage: true,
    });

    await section.getByLabel("Nom du notaire").fill("Maître Claire Durand");
    await section.getByLabel("Étude", { exact: true }).fill("Étude Durand et associés");
    await section.getByLabel("Email").fill("c.durand@notaires.test");
    await section.getByLabel("Téléphone").fill("01 23 45 67 89");
    await section.getByRole("button", { name: "Enregistrer" }).click();
    await expect(section.getByText("Coordonnées du notaire enregistrées.")).toBeVisible();

    // Ticked by the database: done on the steps, without its button.
    expect(notaryChosen()).toBe("t");
    await page.goto(STEPS);
    await expect(notaryLine(page)).toContainText("Fait");
    await expect(notaryLine(page).getByRole("link")).toHaveCount(0);
    await page.screenshot({
      path: `test-results/sale-tasks-notary-done-${phone ? 390 : 1280}.png`,
      fullPage: true,
    });

    // The notary removed: to do again, « Choisir » back.
    clear();
    expect(notaryChosen()).toBe("f");
    await page.reload();
    await expect(notaryLine(page).getByRole("link", { name: /^Choisir/ })).toBeVisible();
    await page.context().close();
  });
}
