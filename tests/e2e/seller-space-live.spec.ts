import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// « Espace vendeur à deux niveaux » (avenant n° 2, DECISIONS.md 2026-12-08),
// the seller with one property (answer 1 of the notes): /vendeur leads
// straight to the « Ma vente » of their property, with « Vendre un autre
// bien » instead of « Changer de bien ». A new account of the local stack
// (its emails in Mailpit), its draft created then deleted: in the project
// « seed-mutations » (playwright.config.ts).

const MAILPIT_URL = process.env.MAILPIT_URL;
const mutate = process.env.E2E_MUTATE === "1";
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

/** Signs an account in and lands on `path`. */
async function signIn(page: Page, email: string, password: string, path: string) {
  await page.goto(`/connexion?next=${encodeURIComponent(path)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((url) => url.pathname !== "/connexion");
  await page.goto(path);
}

async function seriousViolations(page: Page) {
  await page.evaluate(() => document.fonts.ready);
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

test.describe("un vendeur avec un seul bien", () => {
  test.skip(
    !MAILPIT_URL || !mutate || !localStack,
    "pile locale requise (MAILPIT_URL, E2E_MUTATE=1) : la spec crée un compte et un brouillon",
  );
  test.describe.configure({ mode: "serial" });

  async function confirmationLink(to: string): Promise<string> {
    for (let attempt = 0; attempt < 40; attempt++) {
      const search = await fetch(
        `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"Confirmez votre adresse email"`)}`,
      );
      const { messages } = (await search.json()) as { messages?: Array<{ ID: string }> };
      if (messages && messages.length > 0) {
        const message = (await (
          await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`)
        ).json()) as { HTML: string };
        const href = message.HTML.match(/href="([^"]*\/auth\/confirm\?[^"]*)"/)?.[1];
        if (href) return href.replace(/&amp;/g, "&");
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`no confirmation email for ${to}`);
  }

  const email = `margaux.${Date.now()}@exemple.test`;
  const password = "Verger-91-Savigny";
  let id = "";

  test("inscription, un brouillon : /vendeur mène droit à « Ma vente » @a11y", async ({
    page,
    isMobile,
  }) => {
    test.slow();
    await page.goto(`/inscription?next=${encodeURIComponent("/vendeur/biens/nouveau")}`);
    await page.getByText("Je vends").click();
    await page.getByLabel("Prénom et nom").fill("Margaux Petit");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Mot de passe").fill(password);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByRole("heading", { name: "Vérifiez votre boîte mail" })).toBeVisible();
    await page.goto(await confirmationLink(email));
    await page.getByRole("button", { name: "Confirmer mon adresse" }).click();
    await page.waitForURL((url) => url.pathname !== "/confirmation");

    // Signed in by the confirmation, back to the creation: a draft, its address only.
    await page.goto("/vendeur/biens/nouveau");
    await expect(page).toHaveURL("/vendeur/biens/nouveau");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByRole("combobox", { name: "Adresse du bien" }).fill("12 rue de la gare");
    await page
      .getByRole("option", { name: /12 Rue de la Gare/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page).toHaveURL(/\/vendeur\/biens\/[0-9a-f-]{36}\/caracteristiques$/);
    id = new URL(page.url()).pathname.split("/")[3];

    // One property: « Mon espace vendeur » is its « Ma vente » (answer 1).
    await page.goto("/vendeur");
    await expect(page).toHaveURL(`/vendeur/biens/${id}`);
    const main = page.getByRole("main");
    await expect(main.getByRole("region", { name: "Prochaine action" })).toContainText(
      "Terminez votre annonce",
    );
    // No way back to a list of one, no « Changer de bien ».
    await expect(page.getByRole("button", { name: /^Changer de bien/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Mon espace vendeur" })).toHaveCount(0);
    if (isMobile) {
      await expect(
        page
          .getByRole("navigation", { name: "Navigation principale" })
          .getByRole("link", { name: "Mon espace", exact: true }),
      ).toHaveAttribute("aria-current", "page");
    } else {
      await page.setViewportSize({ width: 1280, height: 900 });
      // « Vendre un autre bien » in the column instead.
      await expect(page.getByRole("link", { name: "Vendre un autre bien" })).toHaveAttribute(
        "href",
        "/vendeur/biens/nouveau",
      );
    }
    await fitsTheScreen(page);
    expect(await seriousViolations(page)).toEqual([]);
    await shots(page, "ma-vente-un-bien");
  });

  test("le brouillon supprimé : « Mon espace vendeur » vide, ses deux façons de commencer", async ({
    page,
  }) => {
    test.skip(!id, "suit l'inscription");
    await signIn(page, email, password, `/vendeur/biens/${id}/annonce`);
    await page
      .getByRole("main")
      .getByRole("group", { name: "Actions sur votre annonce" })
      .getByRole("button", { name: "Supprimer le brouillon" })
      .click();
    await page
      .getByRole("dialog", { name: "Supprimer ce brouillon ?" })
      .getByRole("button", { name: "Supprimer le brouillon" })
      .click();
    await expect(page).toHaveURL("/vendeur");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon espace vendeur");
    await expect(page.getByRole("link", { name: "Créer mon annonce" })).toHaveAttribute(
      "href",
      "/vendeur/biens/nouveau",
    );
  });
});
