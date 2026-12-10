import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";

// « Supprimer la conversation » (DECISIONS.md 2026-12-09): a buyer removes a
// conversation from their own list; the seller keeps it; it comes back for
// the buyer once the seller writes again. Adds a conversation and messages
// for good: only on a local stack just made by `scripts/local-stack.sh up`,
// with E2E_SEED=1, SEED_PASSWORD and E2E_MUTATE=1 (project
// « seed-mutations »). Seed used here only: LK-0009 of seller_b (no spec
// takes it offline, none counts its contacts), to which buyer_c writes (a
// conversation of their own, never one another spec reads). Replayable: a
// later run finds the same conversation again, hidden or not, and writes in it.

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

test.skip(
  !seeded || !SEED_PASSWORD || !mutate || !localStack,
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1) : la spec ajoute une conversation",
);

const LK0009 = "/annonce/appartement-3-pieces-viry-chatillon-lk0009";

type Account = "seller_b" | "buyer_c";

/** Cookie consent already answered, as in playwright.config.ts. */
function consentCookie(baseURL: string) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  return { name: "lk_consent", value: `v1.0.${day}`, url: baseURL };
}

/** A browser of its own, on a phone (390 px) or a desktop (1280 px). */
async function openBrowser(browser: Browser, baseURL: string, phone: boolean): Promise<Page> {
  const context = await browser.newContext(
    phone
      ? { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, baseURL }
      : { viewport: { width: 1280, height: 900 }, baseURL },
  );
  await context.addCookies([consentCookie(baseURL)]);
  return context.newPage();
}

/** Signs a seed account in and lands on `path` (the terms accepted on the way). */
async function signIn(page: Page, account: Account, path: string) {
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
  await page.waitForFunction(() => document.title.trim().length > 0);
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => violation.id);
  expect(serious).toEqual([]);
}

const thread = (page: Page) => page.getByRole("log", { name: "Messages de la conversation" });
const inbox = (page: Page) => page.getByRole("navigation", { name: "Vos conversations" });
const field = (page: Page) => page.getByRole("textbox", { name: "Votre message" });

test("supprimer une conversation de sa liste : l'autre partie la garde, elle revient", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const base = baseURL ?? "http://localhost:3100";
  const buyer = await openBrowser(browser, base, true);
  const seller = await openBrowser(browser, base, false);
  const run = Date.now().toString(36);
  let conversation = "";

  await test.step("l'acquéreur écrit au vendeur depuis l'annonce", async () => {
    // Through a signed-in page first: the terms gate is passed before.
    await signIn(buyer, "buyer_c", "/messages");
    await buyer.goto(LK0009);
    await buyer.getByRole("link", { name: "Contacter le vendeur" }).click();
    // A first run opens the conversation; a later one finds it again (even
    // hidden: the new message brings it back).
    await buyer.waitForURL(/\/messages\/(nouveau\?annonce=|[0-9a-f-]{36}$)/);
    const text = `Bonjour, l'appartement est-il toujours disponible ? (${run})`;
    await field(buyer).fill(text);
    await buyer.getByRole("button", { name: "Envoyer" }).click();
    await expect(buyer).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
    conversation = new URL(buyer.url()).pathname;
    await expect(thread(buyer).getByText(text)).toBeVisible();
  });

  await test.step("le vendeur a la conversation dans sa liste", async () => {
    await signIn(seller, "seller_b", "/messages");
    await expect(inbox(seller).locator(`a[href="${conversation}"]`)).toHaveCount(1);
  });

  await test.step("« Supprimer la conversation » demande une confirmation, au clavier", async () => {
    const menu = buyer.getByRole("button", { name: "Plus d'actions" });
    await menu.focus();
    await buyer.keyboard.press("Enter");
    await buyer.getByRole("menuitem", { name: "Supprimer la conversation" }).press("Enter");
    const dialog = buyer.getByRole("dialog", { name: /^Supprimer cette conversation/ });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(
        "Elle disparaît de vos messages. Votre interlocuteur la garde, et elle revient ici s'il vous écrit de nouveau.",
      ),
    ).toBeVisible();
    await expectNoSeriousViolation(buyer);
    // « Annuler » leaves everything as it was, the focus back on the menu.
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await expect(dialog).toBeHidden();
    await expect(menu).toBeFocused();
    await expect(buyer).toHaveURL(conversation);
  });

  await test.step("une fois confirmée, la conversation quitte la liste de l'acquéreur", async () => {
    await buyer.getByRole("button", { name: "Plus d'actions" }).click();
    await buyer.getByRole("menuitem", { name: "Supprimer la conversation" }).click();
    const dialog = buyer.getByRole("dialog", { name: /^Supprimer cette conversation/ });
    await dialog.getByRole("button", { name: "Supprimer", exact: true }).click();
    await expect(buyer).toHaveURL("/messages?supprimee=1");
    await expect(buyer.getByText("La conversation est supprimée de vos messages.")).toBeVisible();
    await expect(buyer.locator(`a[href="${conversation}"]`)).toHaveCount(0);
    // The other conversations of the account stay (buyer_c and seller_a on LK-0001).
    await expect(inbox(buyer).getByRole("link").filter({ hasText: "Alice" })).not.toHaveCount(0);
    await expectNoSeriousViolation(buyer);
  });

  await test.step("le vendeur la garde, avec ses messages, et répond", async () => {
    await seller.reload();
    await expect(inbox(seller).locator(`a[href="${conversation}"]`)).toHaveCount(1);
    await seller.goto(conversation);
    await expect(thread(seller).getByText(`(${run})`)).toBeVisible();
    const reply = `Bonjour Chloé, oui, il est disponible (${run}).`;
    await field(seller).fill(reply);
    await field(seller).press("Enter");
    await expect(field(seller)).toHaveValue("");
    await expect(thread(seller).getByText(reply)).toBeVisible();
  });

  await test.step("la réponse ramène la conversation chez l'acquéreur, non lue", async () => {
    await buyer.goto("/messages");
    const line = inbox(buyer).locator(`a[href="${conversation}"]`);
    await expect(line).toHaveCount(1);
    await expect(line).toContainText(`il est disponible (${run})`);
    await expect(line.getByText("Non lu")).toBeAttached();
    await line.click();
    await expect(buyer).toHaveURL(conversation);
    // The whole thread is still there: the first message, then the answer.
    await expect(thread(buyer).getByText(`toujours disponible ? (${run})`)).toBeVisible();
    await expect(thread(buyer).getByText(`il est disponible (${run})`)).toBeVisible();
  });

  await buyer.context().close();
  await seller.context().close();
});
