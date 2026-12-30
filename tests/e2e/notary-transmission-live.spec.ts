import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type Page } from "@playwright/test";

// The sale file sent to the notary by a secure link (DECISIONS.md
// 2026-12-10). Without the check of the team (LK-0006 of seller_a, plan
// Autonomie): seller_a records their notary, files two pieces, ticks them,
// sees the recipient and the pieces, sends; the email leaves (or is logged:
// the local stack captures no email of the site, so the spec gives the link
// a token of its own, through the base, as only its hash is stored); the
// link opens without an account, one piece and the ZIP download, the seller
// sees « Ouvert par l'étude le … », cuts the access, the link then says it
// is no longer valid. With the check (LK-0008 of seller_b, plan Sérénité:
// the only property of the seed with the right « notary_coordination »):
// seller_b asks for the check, the team sees it in « À traiter » and marks
// it « Dossier vérifié », seller_b sends. Version 2 (DECISIONS.md
// 2026-12-13): LK-0006 is given an accepted offer of buyer_d (written in the
// base, without the triggers of an offer: the seed has none accepted), so
// the link opens with the offer as the piece 1 (its PDF drawn on the fly),
// the pieces named from their number, type and date, the summary of the
// sale; then seller_a adds a piece to the file sent: it appears on the same
// link. The permissions are tested in supabase/tests/rls_notary_transmissions.sql
// and rls_notary_file_v2.sql. Writes in the base: local stack only
// (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1, project « seed-mutations »);
// what it files, sends and records is removed before and after (documents
// titled « Notaire E2E … », the notaries of LK-0006 and LK-0008, their
// transmissions and notifications, the offer of buyer_d).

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
  "pile locale de seed requise (E2E_SEED=1, SEED_PASSWORD, E2E_MUTATE=1) : la spec envoie un dossier au notaire",
);

// One after the other: the second test reads the bell of the team.
test.describe.configure({ mode: "serial" });

/** LK-0006 of seller_a (Autonomie, pending; read only by admin-listings), LK-0008 of seller_b (Sérénité). */
const DIRECT = "5eed1000-0000-4000-8000-000000000006";
const REVIEWED = "5eed1000-0000-4000-8000-000000000008";
const PROPERTIES = `'${DIRECT}', '${REVIEWED}'`;
const PREFIX = "Notaire E2E";
/** The accepted offer of buyer_d on LK-0006, written by the spec. */
const OFFER = "5eed9000-0000-4000-8000-00000000e2e6";
const BUYER_D = "5eed0000-0000-4000-8000-00000000000d";
/** « 02-Titre-de-propriete.pdf », with the date read by the analysis when there is one. */
const pieceName = (number: string, words: string) =>
  new RegExp(`^${number}-${words}(-\\d{4}-\\d{2}-\\d{2})?\\.pdf$`);

/** The smallest PDF a reader opens. */
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
  "latin1",
);

function sql(statement: string): string {
  return execFileSync(
    "psql",
    [DATABASE_URL, "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", statement],
    { encoding: "utf8" },
  ).trim();
}

/** Everything a run leaves, a failed one included. */
function clear() {
  sql(`select set_config('storage.allow_delete_query', 'true', false);
       delete from public.notary_transmissions where property_id in (${PROPERTIES});
       delete from public.notary_transmission_emails where property_id in (${PROPERTIES});
       delete from public.rate_limits where bucket = 'notary_send';
       delete from public.notifications where type like 'notary.%';
       delete from public.audit_log where entity = 'notary_transmission';
       with gone as (
         delete from public.documents
          where property_id in (${PROPERTIES}) and title like '${PREFIX}%'
          returning storage_path)
       delete from storage.objects
        where bucket_id = 'documents' and name in (select storage_path from gone);
       delete from public.property_notaries where property_id in (${PROPERTIES});`);
  // An offer sent is never deleted by a trigger of the base: without them, here only.
  sql(`set session_replication_role = replica;
       delete from public.offer_property_addresses where offer_id = '${OFFER}';
       delete from public.offer_events where offer_id = '${OFFER}';
       delete from public.offers where id = '${OFFER}';`);
}

/** An offer of buyer_d on LK-0006, sent yesterday and accepted an hour ago. */
function acceptedOffer() {
  sql(`set session_replication_role = replica;
       insert into public.offers
         (id, reference, version, listing_id, buyer_id, seller_id, buyer_identity, co_buyers,
          acquisition_mode, property_snapshot, price_cents, price_in_words, financing_mode,
          down_payment_cents, loan_amount_cents, loan_duration_years, financing_status_at_submit,
          condition_prior_sale, validity_until, visited, declarations, status, submitted_at,
          answered_at)
       select '${OFFER}', 'LK-2099-90006', 1, l.id, '${BUYER_D}', p.owner_id,
              '{"last_name":"Moreau","first_name":"David","birth_date":"1985-05-05",
                "address":{"line":"1 rue des Essais","postal_code":"91000","city":"Évry"},
                "email":"david.moreau@exemple.test","phone":"0600000006"}'::jsonb,
              '[]'::jsonb, 'own_name',
              jsonb_build_object('listing_reference', l.reference, 'title', l.title,
                                 'address', jsonb_build_object('postal_code', p.postal_code,
                                                               'city', p.city),
                                 'type', p.type, 'surface_m2', p.surface_m2, 'rooms', p.rooms,
                                 'annexes', '[]'::jsonb, 'asking_price_cents', l.price_cents),
              25000000, 'deux cent cinquante mille euros', 'loan', 5000000, 20000000, 20,
              'declared', true, now() + interval '5 days', true,
              jsonb_build_object('accuracy', true, 'price_and_financing_checked', true,
                                 'legal_effects_understood', true, 'info_read', true,
                                 'accepted_at', now() - interval '1 day'),
              'accepted', now() - interval '1 day', now() - interval '1 hour'
         from public.listings l join public.properties p on p.id = l.property_id
        where l.property_id = '${DIRECT}' and l.deleted_at is null;
       insert into public.offer_property_addresses (offer_id, address_line)
       select '${OFFER}', address_line from public.properties where id = '${DIRECT}';`);
}
test.beforeAll(clear);
test.afterAll(clear);

/**
 * The link of the latest file sent for a property, with a token of the
 * spec: the real one is only in the email, the base keeps its hash.
 */
function linkOf(propertyId: string): string {
  const token = randomBytes(32).toString("base64url");
  sql(`update public.notary_transmissions
          set token_hash = encode(extensions.digest('${token}', 'sha256'), 'hex')
        where id = (select id from public.notary_transmissions
                     where property_id = '${propertyId}' and status = 'sent'
                     order by sent_at desc limit 1);`);
  return `/notaire/${token}`;
}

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

async function signIn(page: Page, account: "seller_a" | "seller_b" | "admin", path: string) {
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

/** Files a PDF of the given type and name on the tab « Documents ». */
async function file(page: Page, type: string, title: string) {
  await page
    .getByLabel("Fichier", { exact: true })
    .setInputFiles({ name: "piece.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.getByLabel("Type de document").selectOption(type);
  await page.getByLabel("Nom du document").fill(title);
  await page.getByRole("button", { name: "Déposer le document" }).click();
  await expect(page.getByText("Document déposé.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
}

test("sans vérification : le vendeur envoie deux pièces, le notaire les télécharge, l'accès est coupé", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const base = baseURL ?? "http://localhost:3100";
  const tab = `/vendeur/biens/${DIRECT}/documents`;
  const seller = await openBrowser(browser, base, true);
  const notary = await openBrowser(browser, base, false);
  const section = seller.getByRole("region", { name: "Envoyer le dossier à votre notaire" });
  const titles = [`${PREFIX} ERP`, `${PREFIX} Titre`] as const;

  await test.step("sans notaire, l'envoi invite à l'indiquer", async () => {
    await signIn(seller, "seller_a", tab);
    await file(seller, "erp", titles[0]);
    await file(seller, "titre_propriete", titles[1]);
    await expect(
      section.getByText(/Indiquez d'abord les coordonnées de votre notaire, avec son email/),
    ).toBeVisible();
    await expect(section.getByRole("button", { name: "Envoyer au notaire" })).toHaveCount(0);
  });

  await test.step("une offre acceptée sur le bien", async () => {
    acceptedOffer();
    expect(sql(`select status from public.offers where id = '${OFFER}'`)).toBe("accepted");
  });

  await test.step("le vendeur indique son notaire", async () => {
    const contact = seller.getByRole("region", { name: "Votre notaire", exact: true });
    await contact.getByLabel("Nom du notaire").fill("Maître Claire Durand");
    await contact.getByLabel("Étude", { exact: true }).fill("Étude Durand et associés");
    await contact.getByLabel("Email").fill("c.durand@notaires.test");
    await contact.getByLabel("Téléphone").fill("01 23 45 67 89");
    await contact.getByRole("button", { name: "Enregistrer" }).click();
    await expect(contact.getByText("Coordonnées du notaire enregistrées.")).toBeVisible();
  });

  await test.step("il coche les pièces, voit le destinataire et les pièces, envoie", async () => {
    await section.getByRole("button", { name: "Envoyer au notaire" }).click();
    const choice = seller.getByRole("dialog", { name: "Les pièces à envoyer" });
    await expect(choice).toBeVisible();
    // Nothing ticked: said, nothing sent.
    await choice.getByRole("button", { name: "Continuer", exact: true }).click();
    await expect(choice.getByText("Cochez au moins une pièce.")).toBeVisible();
    for (const title of titles) {
      await choice.getByRole("checkbox", { name: new RegExp(title) }).check();
    }
    await expectNoSeriousViolation(seller);
    await choice.getByRole("button", { name: "Continuer (2 pièces)" }).click();
    const confirm = seller.getByRole("dialog", { name: "Envoyer le dossier à votre notaire ?" });
    await expect(confirm.getByText("Maître Claire Durand")).toBeVisible();
    await expect(confirm.getByText("Étude Durand et associés")).toBeVisible();
    await expect(confirm.getByText("c.durand@notaires.test")).toBeVisible();
    await expect(confirm.getByText("Pièces envoyées (2)")).toBeVisible();
    for (const title of titles) await expect(confirm.getByText(title)).toBeVisible();
    await confirm.getByRole("button", { name: "Envoyer au notaire" }).click();
    await expect(section.getByText("Dossier envoyé à c.durand@notaires.test.")).toBeVisible();
    await expect(section.getByText("Maître Claire Durand, Étude Durand et associés")).toBeVisible();
    await expect(section.getByText(/^Lien valable jusqu'au /)).toBeVisible();
    await expect(section.getByText("Pas encore ouvert par l'étude")).toBeVisible();
    expect(
      sql(`select status || ':' || cardinality(document_ids) || ':' || notary_email
             from public.notary_transmissions where property_id = '${DIRECT}'`),
    ).toBe("sent:2:c.durand@notaires.test");
    // The accepted offer and the summary, taken when the file left.
    expect(
      sql(`select (offer_id = '${OFFER}')::text || ':' || (summary->'offer'->>'price_cents')
             from public.notary_transmissions where property_id = '${DIRECT}'`),
    ).toBe("true:25000000");
    // The team is told (in the app), never with the link.
    expect(
      Number(sql(`select count(*) from public.notifications where type = 'notary.sent'`)),
    ).toBeGreaterThan(0);
    await seller.screenshot({ path: "test-results/notary-transmission-390.png", fullPage: true });
  });

  const link = linkOf(DIRECT);

  await test.step("le notaire ouvre le lien sans compte et télécharge", async () => {
    await notary.goto(link);
    await expect(
      notary.getByRole("heading", { level: 1, name: /^Dossier transmis par .+ pour Maison · / }),
    ).toBeVisible();
    await expect(notary.getByText(/Transmis à Étude Durand et associés par Leenkey/)).toBeVisible();
    // The pieces under their names: the offer first, then the order of the file.
    const pieces = notary.getByRole("region", { name: "Les pièces du dossier" });
    await expect(pieces.getByText(pieceName("01", "Offre-d-achat-acceptee"))).toBeVisible();
    await expect(pieces.getByText(pieceName("02", "Titre-de-propriete"))).toBeVisible();
    await expect(pieces.getByText(pieceName("03", "Etat-des-risques-ERP"))).toBeVisible();
    // Never the titles typed by the seller.
    for (const title of titles) await expect(notary.getByText(title)).toHaveCount(0);
    // The summary of the sale.
    const summary = notary.getByRole("region", { name: "Récapitulatif de la vente" });
    await expect(summary.getByText("Prix accepté")).toBeVisible();
    await expect(summary.getByText(/^250\s000\s€$/)).toBeVisible();
    await expect(summary.getByText("Informations déclarées", { exact: true })).toBeVisible();
    await expect(summary.getByText("Moreau", { exact: true })).toBeVisible();
    await expect(summary.getByText("david.moreau@exemple.test")).toBeVisible();
    await expect(summary.getByText("c.durand@notaires.test")).toBeVisible();
    await expect(summary.getByText("Vente préalable d'un autre bien")).toBeVisible();
    await expect(
      summary.getByText(/ce n'est pas une signature électronique qualifiée/i),
    ).toBeVisible();
    await expect(notary.getByText(/Une pièce manque\s\? Écrivez-nous à/)).toBeVisible();
    await expect(notary.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectNoSeriousViolation(notary);
    await notary.screenshot({ path: "test-results/notary-page-1280.png", fullPage: true });

    const offer = notary.getByRole("link", { name: /^Télécharger 01-Offre-d-achat-acceptee/ });
    const offerResponse = await notary.request.get((await offer.getAttribute("href")) ?? "");
    expect(offerResponse.status()).toBe(200);
    expect(offerResponse.headers()["content-type"]).toBe("application/pdf");
    expect(offerResponse.headers()["content-disposition"]).toMatch(
      /^attachment; filename="01-Offre-d-achat-acceptee-\d{4}-\d{2}-\d{2}\.pdf"/,
    );
    expect((await offerResponse.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");

    const piece = notary.getByRole("link", { name: /^Télécharger 03-Etat-des-risques-ERP/ });
    const pieceResponse = await notary.request.get((await piece.getAttribute("href")) ?? "");
    expect(pieceResponse.status()).toBe(200);
    expect(pieceResponse.headers()["content-type"]).toBe("application/pdf");
    expect(pieceResponse.headers()["content-disposition"]).toMatch(
      /^attachment; filename="03-Etat-des-risques-ERP(-\d{4}-\d{2}-\d{2})?\.pdf"/,
    );
    expect(pieceResponse.headers()["cache-control"]).toContain("no-store");
    expect((await pieceResponse.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");

    const zip = notary.getByRole("link", { name: "Tout télécharger (ZIP)" });
    const zipResponse = await notary.request.get((await zip.getAttribute("href")) ?? "");
    expect(zipResponse.status()).toBe(200);
    expect(zipResponse.headers()["content-disposition"]).toContain("dossier-de-vente.zip");
    const archive = await zipResponse.body();
    expect(archive.subarray(0, 2).toString("latin1")).toBe("PK");
    expect(archive.toString("latin1")).toMatch(/01-Offre-d-achat-acceptee-\d{4}-\d{2}-\d{2}\.pdf/);
    expect(archive.toString("latin1")).toMatch(/02-Titre-de-propriete(-\d{4}-\d{2}-\d{2})?\.pdf/);
    expect(archive.toString("latin1")).toMatch(/03-Etat-des-risques-ERP(-\d{4}-\d{2}-\d{2})?\.pdf/);
    expect(archive.toString("latin1")).not.toContain("notaire-e2e");

    // A document of the property outside the transmission is never served.
    const outside = await notary.request.get(`${link}/piece/00000000-0000-4000-8000-000000000000`, {
      maxRedirects: 0,
    });
    expect(outside.status()).toBe(303);
  });

  await test.step("le vendeur ajoute une pièce au dossier envoyé ; le même lien la montre", async () => {
    const added = `${PREFIX} Complément`;
    await seller.reload();
    await file(seller, "autre", added);
    await section.getByRole("button", { name: "Ajouter des pièces" }).click();
    const choice = seller.getByRole("dialog", { name: "Les pièces à ajouter" });
    await expect(choice).toBeVisible();
    // Only what is not in the file yet.
    for (const title of titles) {
      await expect(choice.getByRole("checkbox", { name: new RegExp(title) })).toHaveCount(0);
    }
    await choice.getByRole("checkbox", { name: new RegExp(added) }).check();
    await choice.getByRole("button", { name: "Continuer (1 pièce)" }).click();
    const confirm = seller.getByRole("dialog", { name: "Compléter le dossier envoyé ?" });
    await expect(confirm.getByText("Pièces ajoutées (1)")).toBeVisible();
    await expect(confirm.getByText(added)).toBeVisible();
    await confirm.getByRole("button", { name: "Compléter le dossier" }).click();
    await expect(
      section.getByText("Dossier complété : c.durand@notaires.test est prévenu."),
    ).toBeVisible();
    await expect(section.getByText(/Complété le /)).toBeVisible();
    expect(
      sql(`select cardinality(document_ids) || ':' || (completed_at is not null)::text || ':'
                  || (expires_at > now() + interval '29 days')::text
             from public.notary_transmissions where property_id = '${DIRECT}' and status = 'sent'`),
    ).toBe("3:true:true");
    expect(
      Number(sql(`select count(*) from public.notifications where type = 'notary.completed'`)),
    ).toBeGreaterThan(0);

    // The same link, the new piece last.
    await notary.goto(link);
    const pieces = notary.getByRole("region", { name: "Les pièces du dossier" });
    await expect(pieces.getByText(pieceName("04", "Documents-complementaires"))).toBeVisible();
    await expect(notary.getByText(/^Dossier complété le /)).toBeVisible();
    const piece = notary.getByRole("link", { name: /^Télécharger 04-Documents-complementaires/ });
    const response = await notary.request.get((await piece.getAttribute("href")) ?? "");
    expect(response.status()).toBe(200);
  });

  await test.step("le vendeur voit l'ouverture, coupe l'accès ; le lien n'est plus valable", async () => {
    await seller.reload();
    await expect(section.getByText(/^Ouvert par l'étude le /)).toBeVisible();
    await section.getByRole("button", { name: "Couper l'accès" }).click();
    const dialog = seller.getByRole("dialog", { name: "Couper l'accès de votre notaire ?" });
    await dialog.getByRole("button", { name: "Couper l'accès" }).click();
    await expect(section.getByText("Accès coupé.")).toBeVisible();
    await expect(section.getByText("Accès coupé", { exact: true })).toBeVisible();

    await notary.goto(link);
    await expect(
      notary.getByRole("heading", { level: 1, name: "Ce lien n'est plus valable." }),
    ).toBeVisible();
    await expect(notary.getByRole("link", { name: "contact@leenkey.fr" })).toHaveAttribute(
      "href",
      "mailto:contact@leenkey.fr",
    );
    const cut = await notary.request.get(`${link}/zip`, { maxRedirects: 0 });
    expect(cut.status()).toBe(303);
  });
  await seller.context().close();
  await notary.context().close();
});

test("Sérénité : l'équipe vérifie le dossier avant que le vendeur l'envoie", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const base = baseURL ?? "http://localhost:3100";
  const tab = `/vendeur/biens/${REVIEWED}/documents`;
  const title = `${PREFIX} Carrez`;
  const listing = sql(
    `select id from public.listings where property_id = '${REVIEWED}' and deleted_at is null`,
  );
  sql(`insert into public.property_notaries (property_id, name, office, email, phone)
       values ('${REVIEWED}', 'Maître Paul Martin', 'Office notarial Martin',
               'p.martin@notaires.test', '06 12 34 56 78');`);
  const seller = await openBrowser(browser, base, false);
  const team = await openBrowser(browser, base, false);
  const section = seller.getByRole("region", { name: "Envoyer le dossier à votre notaire" });

  await test.step("le vendeur demande la vérification", async () => {
    await signIn(seller, "seller_b", tab);
    await file(seller, "carrez", title);
    await expect(
      section.getByText(/notre équipe vérifie le dossier avant son envoi/),
    ).toBeVisible();
    await section.getByRole("button", { name: "Choisir les pièces à faire vérifier" }).click();
    const choice = seller.getByRole("dialog", { name: "Les pièces à faire vérifier" });
    await choice.getByRole("checkbox", { name: new RegExp(title) }).check();
    await choice.getByRole("button", { name: "Faire vérifier par l'équipe (1 pièce)" }).click();
    await expect(
      section.getByText("Demande envoyée : notre équipe vérifie votre dossier."),
    ).toBeVisible();
    await expect(section.getByText("En cours de vérification par l'équipe")).toBeVisible();
    // Not sent before the check.
    await expect(section.getByRole("button", { name: "Envoyer au notaire" })).toHaveCount(0);
  });

  await test.step("l'équipe le voit dans « À traiter » et le marque vérifié", async () => {
    await signIn(team, "admin", "/admin");
    await expect(team.getByText("Dossier notaire à vérifier").first()).toBeVisible();
    await team.goto(`/admin/annonces/${listing}#dossier-notaire`);
    const review = team.getByRole("region", { name: "Dossier pour le notaire" });
    await expect(review.getByText("À vérifier")).toBeVisible();
    await expect(review.getByRole("link", { name: title })).toHaveAttribute(
      "href",
      /^\/documents\/vente\/[0-9a-f-]{36}$/,
    );
    await review.getByRole("button", { name: "Dossier vérifié" }).click();
    const dialog = team.getByRole("dialog", { name: "Marquer le dossier comme vérifié ?" });
    await dialog.getByLabel("Note pour le vendeur (facultatif)").fill("Tout est en ordre.");
    await expectNoSeriousViolation(team);
    await dialog.getByRole("button", { name: "Dossier vérifié" }).click();
    await expect(review.getByText("Dossier vérifié : le vendeur est prévenu.")).toBeVisible();
    expect(
      sql(`select count(*) from public.audit_log
            where entity = 'notary_transmission' and action = 'notary_transmission.check'`),
    ).toBe("1");
  });

  await test.step("le vendeur, prévenu, envoie le dossier vérifié", async () => {
    await seller.reload();
    await expect(section.getByText("Dossier vérifié par l'équipe")).toBeVisible();
    await expect(section.getByText("Notre remarque : Tout est en ordre.")).toBeVisible();
    await section.getByRole("button", { name: "Envoyer au notaire" }).click();
    const confirm = seller.getByRole("dialog", { name: "Envoyer le dossier à votre notaire ?" });
    await expect(confirm.getByText("Maître Paul Martin")).toBeVisible();
    await confirm.getByRole("button", { name: "Envoyer au notaire" }).click();
    await expect(section.getByText("Dossier envoyé à p.martin@notaires.test.")).toBeVisible();
    expect(
      sql(`select status from public.notary_transmissions
            where property_id = '${REVIEWED}' and sent_at is not null`),
    ).toBe("sent");
    expect(
      sql(`select count(*) from public.notifications
            where type = 'notary.checked'
              and profile_id = (select owner_id from public.properties where id = '${REVIEWED}')`),
    ).toBe("1");
  });
  await seller.context().close();
  await team.context().close();
});
