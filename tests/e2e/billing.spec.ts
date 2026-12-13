import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import Stripe from "stripe";
import { SALES_TERMS } from "@/lib/config/sales";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { consentValue } from "./google";

// L1-26: the plan of a property and its payment (SPEC-V2 8.8 and 11), on the
// seed, with Stripe simulated (STRIPE_MOCK=1, core/billing/stripe.ts): the
// page goes to the success address as Stripe would after a payment, and the
// test signs and posts the event Stripe would send (STRIPE_WEBHOOK_SECRET of
// the local stack). Stripe advises against driving its hosted page in tests.
// The payment changes the seed for good (LK-0009 of seller_b becomes
// Accompagné, then Sérénité, then is refunded back to Accompagné): this file
// runs only on a local stack just made by `scripts/local-stack.sh up`, with
// E2E_SEED=1, SEED_PASSWORD and E2E_MUTATE=1, never on the preprod (project
// « seed-mutations »). Read only: LK-0003 of seller_a. The page and its
// summary, without paying, are in billing-page.spec.ts (mobile and desktop).

const seeded = process.env.E2E_SEED === "1";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const mutate = process.env.E2E_MUTATE === "1";
const SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const localStack = ["localhost", "127.0.0.1"].includes(
  new URL(process.env.BASE_URL ?? "http://localhost:3100").hostname,
);

test.skip(
  !seeded || !SEED_PASSWORD || !mutate || !localStack || !SECRET,
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1, STRIPE_WEBHOOK_SECRET) : la spec paie une formule",
);
test.describe.configure({ mode: "serial" });

const LK0009 = "5eed1000-0000-4000-8000-000000000009";
const LK0003 = "5eed1000-0000-4000-8000-000000000003";
const planPage = (id: string) => `/vendeur/formule?bien=${id}`;

const signer = new Stripe("sk_test_signature_only");

const BASE = process.env.BASE_URL ?? "http://localhost:3100";

async function signIn(page: Page, account: "seller_a" | "seller_b" | "admin", path: string) {
  await page.context().addCookies([{ name: "lk_consent", value: consentValue(false), url: BASE }]);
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

type MockSession = {
  id: string;
  amountTotal: number;
  metadata: Record<string, string>;
};

/** The buyer of the plans of this file. */
const SELLER_EMAIL = "seller_b@test.leenkey.fr";

/** The session the simulated Stripe put in the success address. */
function sessionOf(page: Page): MockSession {
  const encoded = new URL(page.url()).searchParams.get("mock_session");
  if (!encoded) throw new Error(`no mock_session in ${page.url()}`);
  return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as MockSession;
}

/** Posts an event as Stripe would, signed with the secret of the stack. */
async function postEvent(page: Page, event: Record<string, unknown>, secret = SECRET ?? "") {
  const payload = JSON.stringify(event);
  const header = signer.webhooks.generateTestHeaderString({ payload, secret });
  return page.request.post("/api/webhooks/stripe", {
    data: payload,
    headers: { "content-type": "application/json", "stripe-signature": header },
  });
}

function checkoutCompleted(session: MockSession, eventId: string) {
  return {
    id: eventId,
    object: "event",
    type: "checkout.session.completed",
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: session.id,
        object: "checkout.session",
        mode: "payment",
        payment_status: "paid",
        status: "complete",
        amount_total: session.amountTotal,
        total_details: { amount_discount: 0 },
        metadata: session.metadata,
        payment_intent: `pi_${session.id}`,
        customer_email: SELLER_EMAIL,
        customer_details: { email: SELLER_EMAIL },
      },
    },
  };
}

async function expectNoSeriousViolation(page: Page) {
  // The title arrives with the streamed metadata: wait for it before axe.
  await page.waitForFunction(() => document.title.trim().length > 0);
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
}

test("payer Accompagné : retour de Stripe, confirmation par le webhook, une seule activation", async ({
  page,
}) => {
  await signIn(page, "seller_b", planPage(LK0009));
  const plans = page.getByRole("list", { name: "Choisir ma formule" });
  await plans.getByRole("button", { name: "Choisir Accompagné" }).click();
  const recap = page.getByRole("region", { name: "Récapitulatif de votre commande" });
  await recap.getByRole("checkbox", { name: /J'ai lu et j'accepte/ }).check();
  await recap.getByRole("button", { name: "Commander et payer 990 €" }).click();

  // Back from (simulated) Stripe: nothing is active before the webhook.
  await page.waitForURL(/paiement=ok/);
  await expect(
    page.getByRole("heading", { name: "Paiement en cours de confirmation" }),
  ).toBeVisible();
  const session = sessionOf(page);
  expect(session.metadata).toMatchObject({
    property_id: LK0009,
    plan: "accompagne",
    kind: "new",
    early_start: "0",
    cgu_version: LEGAL_VERSIONS.cgu,
    cgv_version: SALES_TERMS.cgvVersion,
    env: "local",
  });
  // Never the email of the seller in the address.
  expect(page.url()).not.toContain("seller_b");
  expect(session.amountTotal).toBe(99000);

  // A forged event is refused.
  expect(
    (await postEvent(page, checkoutCompleted(session, "evt_e2e_forged"), "whsec_wrong")).status(),
  ).toBe(400);
  const event = checkoutCompleted(session, `evt_e2e_${session.id}`);
  const first = await postEvent(page, event);
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ outcome: "processed" });
  // Stripe sends an event again: nothing more happens.
  expect(await (await postEvent(page, event)).json()).toMatchObject({ outcome: "duplicate" });

  await expect(page.getByRole("heading", { name: "C'est activé." })).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page.getByText(
      /Votre formule Accompagné est active\s: l'assistant étendu et les outils automatiques sont disponibles dès maintenant\. L'accompagnement de votre conseiller débute le /,
    ),
  ).toBeVisible();
  await expectNoSeriousViolation(page);

  // The page of the plans: Accompagné in force, Sérénité for the difference.
  await page.goto(planPage(LK0009));
  const plansAfter = page.getByRole("list", { name: "Choisir ma formule" });
  await expect(
    plansAfter.getByRole("listitem").filter({ hasText: "Accompagné" }).first(),
  ).toContainText("Formule actuelle");
  await expect(
    plansAfter.getByRole("button", { name: "Passer à Sérénité pour 510 €" }),
  ).toBeVisible();
  // L1-40: « Renoncer au contrat » offered during the 14 days (used at the end).
  await expect(page.getByRole("button", { name: "Renoncer au contrat" })).toBeVisible();

  // « Mes factures et paiements » (2026-11-26): the payment and its invoice,
  // a PDF served to its owner (the mocked one here).
  const payments = page.getByRole("region", { name: "Mes factures et paiements" });
  const paid = payments.getByRole("listitem").filter({ hasText: "Formule Accompagné" });
  await expect(paid).toContainText(/Payé le .+ · 990\s€/);
  await expect(paid.getByText("Payé", { exact: true })).toBeVisible();
  const invoice = paid.getByRole("link", {
    name: /^Télécharger la facture de la formule Accompagné/,
  });
  const invoiceHref = (await invoice.getAttribute("href")) ?? "";
  expect(invoiceHref).toMatch(/^\/vendeur\/formule\/document\?facture=[0-9a-f-]{36}$/);
  const pdf = await page.request.get(invoiceHref);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  // Shown by the viewer of the browser (DECISIONS.md 2026-12-02).
  expect(pdf.headers()["content-security-policy"]).toContain("object-src 'self'");
  expect((await pdf.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  // Nobody else's: a 404 for an id that is not theirs, never a document.
  expect(
    (
      await page.request.get(
        "/vendeur/formule/document?facture=5eed4000-0000-4000-8000-000000000001",
      )
    ).status(),
  ).toBe(404);
  expect((await page.request.get("/vendeur/formule/document")).status()).toBe(404);

  // The seller's bell says it.
  await page.goto(`/vendeur/biens/${LK0009}`);
  await page
    .getByRole("button", { name: /^Notifications/ })
    .locator("visible=true")
    .first()
    .click();
  await expect(page.getByText("Formule Accompagné activée").first()).toBeVisible();

  // L1-34: the payment opened the conversation with the adviser, with its welcome
  // (no immediate start asked: from the end of the 14 days).
  await page.goto(`/vendeur/biens/${LK0009}`);
  const adviser = page.getByRole("region", { name: "Mon conseiller Leenkey" });
  await expect(adviser).toContainText("Bonjour, je suis votre conseiller Leenkey");
  await adviser.getByRole("link", { name: "Écrire à mon conseiller" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mon conseiller Leenkey");
  await expect(page.getByRole("log", { name: "Messages de la conversation" })).toContainText(
    "Votre accompagnement commence à la fin du délai de rétractation de 14 jours",
  );
});

test("passer à Sérénité avec démarrage immédiat, puis un remboursement ramène Accompagné", async ({
  page,
}) => {
  await signIn(page, "seller_b", planPage(LK0009));
  await page
    .getByRole("list", { name: "Choisir ma formule" })
    .getByRole("button", { name: "Passer à Sérénité pour 510 €" })
    .click();
  const recap = page.getByRole("region", { name: "Récapitulatif de votre commande" });
  await recap.getByRole("checkbox", { name: /J'ai lu et j'accepte/ }).check();
  await recap.getByRole("checkbox", { name: /commencent avant la fin du délai/ }).check();
  await recap.getByRole("button", { name: "Commander et payer 510 €" }).click();
  await page.waitForURL(/paiement=ok/);
  const session = sessionOf(page);
  expect(session.metadata).toMatchObject({ plan: "serenite", kind: "upgrade", early_start: "1" });
  expect(session.amountTotal).toBe(51000);
  expect(
    await (await postEvent(page, checkoutCompleted(session, `evt_e2e_${session.id}`))).json(),
  ).toMatchObject({
    outcome: "processed",
  });
  await expect(
    page.getByText(
      "Votre formule Sérénité est active. Votre conseiller Leenkey vous contacte sous 1 jour ouvré.",
    ),
  ).toBeVisible({ timeout: 10_000 });

  await page.goto(planPage(LK0009));
  const plans = page.getByRole("list", { name: "Choisir ma formule" });
  await expect(plans.getByRole("listitem").filter({ hasText: "Sérénité" }).first()).toContainText(
    "Formule actuelle",
  );
  await expect(plans.getByText("Comprise dans votre formule")).toBeVisible();

  // Cédric refunds the upgrade in Stripe: Accompagné is in force again.
  const refund = await postEvent(page, {
    id: `evt_e2e_refund_${session.id}`,
    object: "event",
    type: "charge.refunded",
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: `ch_${session.id}`,
        object: "charge",
        amount: 51000,
        amount_refunded: 51000,
        refunded: true,
        payment_intent: `pi_${session.id}`,
      },
    },
  });
  expect(await refund.json()).toMatchObject({ outcome: "processed" });
  await page.reload();
  await expect(
    page
      .getByRole("list", { name: "Choisir ma formule" })
      .getByRole("listitem")
      .filter({ hasText: "Accompagné" })
      .first(),
  ).toContainText("Formule actuelle");
});

test("deux onglets, deux paiements du même passage : le second est gardé, l'équipe vérifie", async ({
  page,
  browser,
  baseURL,
}) => {
  // LK-0009 is Accompagné again (the refund above). Two tabs open the same
  // passage to Sérénité; both are paid.
  const orderUpgrade = async () => {
    await page.goto(planPage(LK0009));
    await page
      .getByRole("list", { name: "Choisir ma formule" })
      .getByRole("button", { name: "Passer à Sérénité pour 510 €" })
      .click();
    const recap = page.getByRole("region", { name: "Récapitulatif de votre commande" });
    await recap.getByRole("checkbox", { name: /J'ai lu et j'accepte/ }).check();
    await recap.getByRole("button", { name: "Commander et payer 510 €" }).click();
    await page.waitForURL(/paiement=ok/);
    return sessionOf(page);
  };
  await signIn(page, "seller_b", planPage(LK0009));
  const first = await orderUpgrade();
  const second = await orderUpgrade();
  expect(second.id).not.toBe(first.id);

  expect(
    await (await postEvent(page, checkoutCompleted(first, `evt_e2e_${first.id}`))).json(),
  ).toMatchObject({ outcome: "processed" });
  expect(
    await (await postEvent(page, checkoutCompleted(second, `evt_e2e_${second.id}`))).json(),
  ).toMatchObject({ outcome: "processed" });
  // The page of the second payment: received, not activated a second time.
  await expect(page.getByRole("heading", { name: "Paiement reçu" })).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText(/l'équipe Leenkey vous écrit sous 24/)).toBeVisible();
  await expectNoSeriousViolation(page);

  await page.goto(planPage(LK0009));
  await expect(
    page
      .getByRole("list", { name: "Choisir ma formule" })
      .getByRole("listitem")
      .filter({ hasText: "Sérénité" })
      .first(),
  ).toContainText("Formule actuelle");

  // The team sees it in its bell.
  const context = await browser.newContext({ baseURL });
  const admin = await context.newPage();
  await signIn(admin, "admin", "/admin");
  await admin
    .getByRole("button", { name: /^Notifications/ })
    .locator("visible=true")
    .first()
    .click();
  await expect(admin.getByText("Paiement à vérifier").first()).toBeVisible();
  await context.close();
});

test("retour après annulation, et un événement d'un autre produit est ignoré", async ({ page }) => {
  await signIn(page, "seller_a", `${planPage(LK0003)}&paiement=annule`);
  await expect(page.getByText("Le paiement a été annulé : rien n'a été débité.")).toBeVisible();
  const ignored = await postEvent(page, {
    id: "evt_e2e_other",
    object: "event",
    type: "checkout.session.completed",
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: "cs_other",
        object: "checkout.session",
        mode: "payment",
        payment_status: "paid",
        metadata: {},
      },
    },
  });
  expect(await ignored.json()).toMatchObject({ outcome: "ignored" });
});

// DECISIONS.md 2026-11-26: LK-0009 is Sérénité after Accompagné, both ordered
// today: the seller chooses the passage alone (510 €, back to Accompagné) or
// both orders (1 500 €, back to Autonomie); the dialog says what stops now,
// what stays and what is refunded.
test("renoncer au contrat pendant les 14 jours : le choix, l'accusé, puis plus de commande (L1-40)", async ({
  page,
}) => {
  await signIn(page, "seller_b", planPage(LK0009));
  const withdrawal = page.getByRole("region", { name: "Droit de rétractation" });
  await expect(
    withdrawal.getByRole("radio", { name: /^Revenir à la formule Accompagné/ }),
  ).toBeChecked();
  await expect(withdrawal).toContainText(
    /Nous vous remboursons 510\s€\. Possible jusqu'au \d{1,2} \S+ \d{4} inclus/,
  );
  await withdrawal
    .getByRole("radio", { name: /^Renoncer aux deux formules et revenir à Autonomie/ })
    .check();
  await expect(withdrawal).toContainText(
    /Nous vous remboursons 1\s500\s€\. Possible jusqu'au \d{1,2} \S+ \d{4} inclus/,
  );
  await withdrawal.getByRole("button", { name: "Renoncer au contrat" }).click();
  const dialog = page.getByRole("dialog", { name: "Renoncer à votre formule ?" });
  await expect(dialog).toContainText(/Formule \S+ pour .+, souscrite le /);
  await expect(dialog).toContainText("Ce qui s'arrête dès maintenant");
  await expect(dialog).toContainText("Conseiller dédié");
  await expect(dialog).toContainText("Ce qui reste");
  await expect(dialog).toContainText(/Votre annonce, vos documents, vos messages/);
  await expect(dialog).toContainText(/Nous vous remboursons 1\s500\s€ au plus tard 14 jours/);
  await expect(dialog).toContainText(/Au nom de \S+/);
  await expect(dialog).toContainText(/Un accusé de réception part à \S+@\S+/);
  await dialog.getByRole("button", { name: "Confirmer la rétractation" }).click();
  await expect(page.getByText(/^Rétractation enregistrée le /)).toBeVisible();
  // The focus goes to the confirmation (the dialog and its button are gone).
  await expect(page.locator(":focus")).toContainText("Rétractation enregistrée le ");
  // Kept: the page says it again, without the button nor any order.
  await page.reload();
  await expect(page.getByText(/^Rétractation enregistrée le /)).toBeVisible();
  await expect(page.getByRole("button", { name: "Renoncer au contrat" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Choisir|Passer à) / })).toHaveCount(0);
  // The paid services stopped with the request, before any refund: Autonomie.
  await expect(
    page
      .getByRole("list", { name: "Choisir ma formule" })
      .getByRole("listitem")
      .filter({ hasText: "Autonomie" })
      .first(),
  ).toContainText("Formule actuelle");
  await expectNoSeriousViolation(page);
});

// DECISIONS.md 2026-11-25 (« Avoirs et remboursements »): the withdrawal
// above is listed for the team with its deadline, then Cédric refunds it in
// Stripe; the webhook marks it refunded and creates the credit note (the
// mock's MOCK-0001), which the team and the seller see.
test("rétractation à rembourser, remboursement dans Stripe, puis avoir pour l'équipe et le vendeur", async ({
  page,
  browser,
  baseURL,
}) => {
  const day = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  await signIn(page, "admin", "/admin");
  // « À traiter » says it, and leads to the page.
  const todo = page.getByRole("region", { name: "À traiter" });
  const line = todo.getByRole("link", { name: /rétractations? à rembourser/ });
  await expect(line).toBeVisible();
  await line.click();
  await expect(page).toHaveURL(/\/admin\/remboursements$/);
  await expect(page.getByRole("heading", { level: 1, name: "Remboursements" })).toBeVisible();

  // The passage to Sérénité (510 €) of LK-0009: to refund, 14 days after the
  // request; one of the two payments of a withdrawal of 1 500 €.
  const table = page.getByRole("table", { name: "Remboursements" });
  const row = table
    .getByRole("row")
    .filter({ hasText: "LK-0009" })
    .filter({ hasText: /Dû\s: 510\s€/ })
    .filter({ hasText: "Rétractation – Remboursement en attente" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(day.format(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)));
  await expect(row.getByText(/^Avoir /)).toHaveCount(0);
  await expect(row).toContainText(/Rétractation de 1\s500\s€ en 2\spaiements\s: reste 1\s500\s€/);
  await expect(row).toContainText("Le vendeur revient à Autonomie");
  const stripe = row.getByRole("link", { name: /^Rembourser dans Stripe/ });
  const href = (await stripe.getAttribute("href")) ?? "";
  expect(href).toMatch(/^https:\/\/dashboard\.stripe\.com\/test\/payments\/pi_/);
  const paymentIntent = decodeURIComponent(href.split("/").pop() ?? "");
  await expectNoSeriousViolation(page);

  // Cédric refunds it in Stripe: the webhook records it and creates the credit note.
  const refund = {
    id: `evt_e2e_withdrawal_refund_${paymentIntent}`,
    object: "event",
    type: "charge.refunded",
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: `ch_${paymentIntent}`,
        object: "charge",
        amount: 51000,
        amount_refunded: 51000,
        refunded: true,
        payment_intent: paymentIntent,
      },
    },
  };
  expect(await (await postEvent(page, refund)).json()).toMatchObject({ outcome: "processed" });
  // Sent again: one credit note all the same.
  expect(await (await postEvent(page, refund)).json()).toMatchObject({ outcome: "duplicate" });

  await page.reload();
  // The same payment (the passage refunded in the second test is another row).
  const done = table.getByRole("row").filter({ has: page.locator(`a[href="${href}"]`) });
  await expect(done).toHaveCount(1);
  await expect(done).toContainText(`Remboursé le ${day.format(new Date())}`);
  await expect(done).toContainText("Avoir MOCK-0001");
  await expect(done.getByText("Avoir à créer")).toHaveCount(0);
  // The other payment of the request (Accompagné, 990 €) still waits.
  const waiting = table
    .getByRole("row")
    .filter({ hasText: "LK-0009" })
    .filter({ hasText: "Rétractation – Remboursement en attente" });
  await expect(waiting).toHaveCount(1);
  await expect(waiting).toContainText(/Dû\s: 990\s€/);
  await expect(waiting).toContainText(/en 2\spaiements\s: reste 990\s€/);

  // The seller sees the payment refunded and its credit note on the page of the plans.
  const context = await browser.newContext({ baseURL });
  const seller = await context.newPage();
  await signIn(seller, "seller_b", planPage(LK0009));
  const payments = seller.getByRole("region", { name: "Mes factures et paiements" });
  const refunded = payments
    .getByRole("listitem")
    .filter({ hasText: "Formule Sérénité" })
    .filter({ hasText: /Avoir MOCK-0001 · 510\s€ · / });
  await expect(refunded.first()).toContainText("Remboursé");
  await expect(
    refunded.first().getByRole("link", { name: /Télécharger la facture/ }),
  ).toBeVisible();
  // The credit note itself: a PDF for its owner (the mocked one here)…
  const creditNote = refunded.first().getByRole("link", { name: /^Télécharger l'avoir MOCK-0001/ });
  const noteHref = (await creditNote.getAttribute("href")) ?? "";
  expect(noteHref).toMatch(/^\/vendeur\/formule\/document\?avoir=[0-9a-f-]{36}$/);
  const notePdf = await seller.request.get(noteHref);
  expect(notePdf.status()).toBe(200);
  expect(notePdf.headers()["content-type"]).toBe("application/pdf");
  expect((await notePdf.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  // … and a 404 for another seller, who does not even learn that it exists.
  const otherContext = await browser.newContext({ baseURL });
  const other = await otherContext.newPage();
  await signIn(other, "seller_a", "/vendeur");
  expect((await other.request.get(noteHref)).status()).toBe(404);
  await otherContext.close();
  await expectNoSeriousViolation(seller);
  await context.close();
});
