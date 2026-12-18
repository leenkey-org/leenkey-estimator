import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { freshTotp, wrongTotp } from "./totp";

// Two-factor authentication (DECISIONS.md 2026-12-18) on a new seller
// account, with the real Supabase Auth of the local stack: the setup from
// « Mon compte » (QR code, key, first code), the sign-in with the password
// then the code, a wrong code refused, no page nor API without the code, a
// reset link that asks the code first, the removal with a code, and the
// removal by the back office. The codes are computed from the key shown on
// the page (tests/e2e/totp.ts). Local stack only (project « seed-mutations »):
// the spec signs an account up and changes it; it ends with the protection
// off. No seed account is enrolled here: the other specs sign them in with
// their password.

const MAILPIT_URL = process.env.MAILPIT_URL;
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const seeded = process.env.E2E_SEED === "1";
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

test.skip(
  !MAILPIT_URL || !mutate || !localStack,
  "pile locale requise (MAILPIT_URL, E2E_MUTATE=1) : la spec crée un compte et active sa double authentification",
);
test.describe.configure({ mode: "serial" });

/** The link of the newest email to `to` with `subject` (Mailpit lists the newest first). */
async function emailLink(to: string, subject: string): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`,
    );
    const { messages } = (await search.json()) as { messages?: Array<{ ID: string }> };
    if (messages && messages.length >= 1) {
      const message = (await (
        await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`)
      ).json()) as { HTML: string };
      const href = message.HTML.match(/href="([^"]*\/auth\/confirm\?[^"]*)"/)?.[1];
      if (href) return href.replace(/&amp;/g, "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`no "${subject}" email for ${to}`);
}

const stamp = Date.now();
const email = `camille.double.${stamp}@exemple.test`;
const password = "Maison-91-Morangis";
const newPassword = "Jardin-91-Chilly";
/** The key of the authenticator app, read on the page at each setup. */
let secret = "";

const VERIFY_URL = /\/connexion\/verification(\?|$)/;
const WRONG_CODE = /Ce code n'est pas le bon\./;

const opened: BrowserContext[] = [];

async function newPage(browser: Browser, viewport = { width: 1280, height: 900 }): Promise<Page> {
  const context = await browser.newContext({ viewport });
  opened.push(context);
  return context.newPage();
}

test.afterAll(async () => {
  await Promise.all(opened.map((context) => context.close()));
});

const PHONE = { width: 390, height: 844 };

/** Email and password; the page that follows is the caller's to check. */
async function typePassword(page: Page, secretWord: string, path = "/compte") {
  await page.goto(`/connexion?next=${encodeURIComponent(path)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(secretWord);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
}

async function typeCode(page: Page, code: string, button: string) {
  await page.getByLabel("Code à 6 chiffres").fill(code);
  await page.getByRole("button", { name: button, exact: true }).click();
}

/** The setup from « Mon compte », up to the first right code; the key is kept. */
async function enable(page: Page) {
  await page.goto("/compte/double-authentification");
  await expect(page.getByText("La double authentification est désactivée.")).toBeVisible();
  await page.getByRole("button", { name: "Activer la double authentification" }).click();
  await expect(
    page.getByRole("img", { name: "QR code à scanner avec votre application d'authentification" }),
  ).toBeVisible();
  secret = ((await page.locator("[data-two-factor-secret]").textContent()) ?? "").trim();
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  await typeCode(page, await freshTotp(secret), "Activer");
  await expect(page).toHaveURL("/compte");
}

/** A token of the API taken with the password alone, as a script outside the site would. */
async function passwordToken(secretWord: string): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: secretWord }),
  });
  const body = (await response.json()) as { access_token?: string };
  if (!body.access_token) throw new Error(`no token with the password (${response.status})`);
  return body.access_token;
}

async function ownProfileThroughApi(token: string): Promise<number> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id`, {
    headers: { apikey: SUPABASE_ANON_KEY ?? "", Authorization: `Bearer ${token}` },
  });
  return response.status;
}

test("inscription d'un vendeur", async ({ page, browser }) => {
  test.slow();
  await page.goto("/inscription");
  await page.getByText("Je vends").click();
  await page.getByLabel("Prénom et nom").fill("Camille Double");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: "Vérifiez votre boîte mail" })).toBeVisible();
  const other = await newPage(browser);
  await other.goto(await emailLink(email, "Confirmez votre adresse email"));
  await other.getByRole("button", { name: "Confirmer mon adresse" }).click();
  await other.waitForURL((url) => !url.pathname.startsWith("/confirmation"));
});

test("sans double authentification, le mot de passe ouvre le compte et l'API", async ({
  browser,
}) => {
  const page = await newPage(browser);
  await typePassword(page, password);
  await expect(page).toHaveURL("/compte");
  await expect(page.getByRole("link", { name: /Double authentification/ })).toContainText(
    "Désactivée",
  );
  test.skip(!SUPABASE_URL || !SUPABASE_ANON_KEY, "adresse et clé publique de l'API requises");
  expect(await ownProfileThroughApi(await passwordToken(password))).toBe(200);
});

test("activation depuis « Mon compte », à 390 px : QR code, clé, mauvais code refusé", async ({
  browser,
}) => {
  test.slow();
  const page = await newPage(browser, PHONE);
  await typePassword(page, password);
  await page.getByRole("link", { name: /Double authentification/ }).click();
  await expect(page).toHaveURL("/compte/double-authentification");
  await expect(
    page.getByRole("heading", { level: 1, name: "Double authentification" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Activer la double authentification" }).click();
  const qr = page.getByRole("img", {
    name: "QR code à scanner avec votre application d'authentification",
  });
  await expect(qr).toBeVisible();
  // The image is drawn (an SVG the browser could not read would have no width).
  expect(await qr.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  secret = ((await page.locator("[data-two-factor-secret]").textContent()) ?? "").trim();
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  // No horizontal scroll at 390 px, the key included.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await typeCode(page, "12345", "Activer");
  await expect(page.getByText("Le code compte 6 chiffres.")).toBeVisible();
  await typeCode(page, wrongTotp(secret), "Activer");
  await expect(page.getByText(WRONG_CODE)).toBeVisible();
  // The code as an application shows it, with a space.
  const code = await freshTotp(secret);
  await typeCode(page, `${code.slice(0, 3)} ${code.slice(3)}`, "Activer");
  await expect(page).toHaveURL("/compte");
  await expect(page.locator(":focus")).toContainText(
    "La double authentification est activée. Nous vous demanderons un code à chaque connexion.",
  );
  await expect(page.getByRole("link", { name: /Double authentification/ })).toContainText(
    "Activée",
  );
  // The session that set it up stays signed in.
  await page.goto("/compte/double-authentification");
  await expect(page.getByText("La double authentification est activée.")).toBeVisible();
});

test("connexion : le mot de passe puis le code ; sans le code, ni page ni API", async ({
  browser,
}) => {
  test.slow();
  const page = await newPage(browser);
  await typePassword(page, password);
  await expect(page).toHaveURL(VERIFY_URL);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/compte");
  await expect(page.getByRole("heading", { level: 1, name: "Saisissez votre code" })).toBeVisible();

  // No page opens with the password alone: the account, a public page, the login.
  for (const path of ["/compte", "/", "/connexion", "/vendeur"]) {
    await page.goto(path);
    await expect(page).toHaveURL(VERIFY_URL);
  }
  // Nor the API, for a token taken with the password outside the site.
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    expect(await ownProfileThroughApi(await passwordToken(password))).toBe(403);
  }

  await page.goto(`/connexion/verification?next=${encodeURIComponent("/compte")}`);
  await typeCode(page, wrongTotp(secret), "Vérifier");
  await expect(page.getByText(WRONG_CODE)).toBeVisible();
  await expect(page.getByLabel("Code à 6 chiffres")).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(VERIFY_URL);

  await typeCode(page, await freshTotp(secret), "Vérifier");
  await expect(page).toHaveURL("/compte");
  await expect(page.getByRole("link", { name: /Double authentification/ })).toContainText(
    "Activée",
  );
});

test("se déconnecter reste possible à l'étape du code", async ({ browser }) => {
  const page = await newPage(browser, PHONE);
  await typePassword(page, password, "/compte/informations");
  await expect(page).toHaveURL(VERIFY_URL);
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL("/");
  // Signed out for good: the account asks for the password again.
  await page.goto("/compte");
  await expect(page).toHaveURL(/\/connexion\?next=/);
});

test("lien de réinitialisation : le code d'abord, puis le nouveau mot de passe", async ({
  browser,
}) => {
  test.slow();
  const page = await newPage(browser);
  await page.goto("/mot-de-passe-oublie");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Envoyer le lien" }).click();
  await expect(page.getByRole("heading", { name: "Vérifiez votre boîte mail" })).toBeVisible();
  await page.goto(await emailLink(email, "Choisissez un nouveau mot de passe"));
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page).toHaveURL(VERIFY_URL);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/reinitialiser");
  await typeCode(page, await freshTotp(secret), "Vérifier");
  await expect(page).toHaveURL(/\/reinitialiser$/);
  await page.getByLabel("Nouveau mot de passe").fill(newPassword);
  await page.getByLabel("Confirmez le mot de passe").fill(newPassword);
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await page.waitForURL((url) => url.pathname !== "/reinitialiser");
  await page.goto("/compte");
  await expect(page).toHaveURL("/compte");
});

test("désactivation : un code en cours est demandé", async ({ browser }) => {
  test.slow();
  const page = await newPage(browser);
  await typePassword(page, newPassword);
  await typeCode(page, await freshTotp(secret), "Vérifier");
  await expect(page).toHaveURL("/compte");
  await page.goto("/compte/double-authentification");
  await expect(page.getByText("La double authentification est activée.")).toBeVisible();
  await typeCode(page, wrongTotp(secret), "Désactiver");
  await expect(page.getByText(WRONG_CODE)).toBeVisible();
  await typeCode(page, await freshTotp(secret), "Désactiver");
  await expect(page).toHaveURL("/compte");
  await expect(page.locator(":focus")).toContainText("La double authentification est désactivée.");
  await expect(page.getByRole("link", { name: /Double authentification/ })).toContainText(
    "Désactivée",
  );

  // The password alone signs in again, on the site and through the API.
  const again = await newPage(browser);
  await typePassword(again, newPassword);
  await expect(again).toHaveURL("/compte");
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    expect(await ownProfileThroughApi(await passwordToken(newPassword))).toBe(200);
  }
});

test("le back office retire la double authentification d'un compte", async ({ browser }) => {
  test.skip(!seeded || !SEED_PASSWORD, "comptes de seed requis (E2E_SEED=1, SEED_PASSWORD)");
  test.slow();
  // The account sets it up again (a new key).
  const holder = await newPage(browser);
  await typePassword(holder, newPassword);
  await expect(holder).toHaveURL("/compte");
  await enable(holder);

  const admin = await newPage(browser);
  const sheet = `/admin/utilisateurs?q=${encodeURIComponent(email)}`;
  await admin.goto(`/connexion?next=${encodeURIComponent(sheet)}`);
  await admin.getByLabel("Email").fill("admin@test.leenkey.fr");
  await admin.getByLabel("Mot de passe").fill(SEED_PASSWORD ?? "");
  await admin.getByRole("button", { name: "Se connecter" }).click();
  await admin.waitForURL((url) => url.pathname !== "/connexion");
  if (new URL(admin.url()).pathname === "/conditions") {
    await admin.getByRole("checkbox").check();
    await admin.getByRole("button", { name: "Continuer" }).click();
    await admin.waitForURL((url) => url.pathname !== "/conditions");
  }
  if (new URL(admin.url()).pathname !== "/admin/utilisateurs") {
    // The admin of the seed must set its own protection up first: the server
    // runs without ADMIN_2FA_OPTIONAL=1 (tests/e2e/two-factor-admin-live.spec.ts
    // is the spec of that case). The account is left without protection.
    await holder.goto("/compte/double-authentification");
    await typeCode(holder, await freshTotp(secret), "Désactiver");
    await expect(holder).toHaveURL("/compte");
    test.skip(true, "le serveur impose la double authentification à l'admin du seed");
  }
  const row = admin
    .getByRole("table", { name: "Comptes" })
    .locator("tbody tr")
    .filter({ hasText: email });
  await row.getByRole("link", { name: "Voir la fiche de Camille Double" }).click();
  await expect(admin.getByRole("heading", { level: 1, name: "Camille Double" })).toBeVisible();
  await expect(admin.getByText("Activée sur ce compte.")).toBeVisible();
  await admin.getByRole("button", { name: "Retirer la double authentification" }).click();
  const dialog = admin.getByRole("dialog", { name: "Retirer la double authentification" });
  await expect(dialog).toContainText(
    "Camille Double pourra se connecter avec son seul mot de passe",
  );
  await dialog.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    admin
      .getByRole("status")
      .filter({ hasText: "La double authentification de ce compte est retirée." }),
  ).toBeVisible();
  await expect(
    admin.getByText("Ce compte n'a pas activé la double authentification."),
  ).toBeVisible();
  await expect(admin.getByText("Double authentification retirée")).toBeVisible();
  await expect(
    admin.getByRole("button", { name: "Retirer la double authentification" }),
  ).toHaveCount(0);

  // The admin never removes their own from their sheet.
  await admin.goto("/admin/utilisateurs?filtre=equipe");
  await admin
    .getByRole("table", { name: "Comptes" })
    .locator("tbody tr")
    .filter({ hasText: "admin@test.leenkey.fr" })
    .getByRole("link")
    .first()
    .click();
  await expect(
    admin.getByRole("button", { name: "Retirer la double authentification" }),
  ).toHaveCount(0);

  // The holder signs in with the password alone, and no code is asked.
  const back = await newPage(browser);
  await typePassword(back, newPassword);
  await expect(back).toHaveURL("/compte");
  await expect(back.getByRole("link", { name: /Double authentification/ })).toContainText(
    "Désactivée",
  );
});
