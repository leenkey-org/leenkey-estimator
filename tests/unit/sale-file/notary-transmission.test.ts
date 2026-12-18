import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@react-email/components";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { EMAIL_PLAIN_TEXT, withOutlookTables } from "@/emails/components/email-layout";
import type { PlannedEmail, QueuedNotification } from "@/core/notifications/batch";
import {
  EMAIL_ICON_SIZE,
  EMAIL_ICONS,
  NotaryFileEmail,
  notaryFileCompletedSubject,
  notaryFileSubject,
} from "@/emails/notary-file";
import {
  attachmentHeader,
  effectiveStatus,
  hashNotaryToken,
  isNotaryToken,
  NOTARY_ZIP_MAX_BYTES,
  notaryOfferPath,
  notaryPagePath,
  zipAllowed,
} from "@/leenkey/sale-file/notary-link";
import { notaryPieceName, orderForNotary, parisDay } from "@/leenkey/sale-file/notary-pieces";
import {
  emailSafeSections,
  readNotarySummary,
  summarySections,
} from "@/leenkey/sale-file/notary-summary";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import {
  notaryCompletionSchema,
  notaryDecisionSchema,
  notarySelectionSchema,
  notaryTransmissionSchema,
} from "@/lib/validations/notary-transmission";

vi.mock("server-only", () => ({}));

// The sale file sent to the notary (DECISIONS.md 2026-12-10): the inputs,
// the token and its hash (the same as the database), the size of a ZIP, the
// name a piece is downloaded under, the email to the notary and those of
// the notifications. The permissions are tested in
// supabase/tests/rls_notary_transmissions.sql.

const migration = readFileSync(
  "supabase/migrations/20261212110000_notary_transmissions.sql",
  "utf8",
);
const propertyId = "623efc8b-97d4-4902-ac43-406417498893";
const a = "8f0a3a39-22e8-4a0e-9a7b-0d1f3f0d2a11";
const b = "0b7c6d2e-5d34-4f3c-8c0e-0e5a9a3f1b22";

/** A token as notary_token_new makes them: 32 random bytes in base64url, no padding. */
const newToken = () => randomBytes(32).toString("base64url");

describe("the selection of the seller", () => {
  it("one to a hundred documents of the file, each once", () => {
    expect(notarySelectionSchema.safeParse({ propertyId, documentIds: [a, b] }).success).toBe(true);
    expect(notarySelectionSchema.safeParse({ propertyId, documentIds: [] }).success).toBe(false);
    expect(notarySelectionSchema.safeParse({ propertyId, documentIds: [a, a] }).success).toBe(
      false,
    );
    expect(notarySelectionSchema.safeParse({ propertyId, documentIds: ["DPE"] }).success).toBe(
      false,
    );
    const many = Array.from(
      { length: 101 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    );
    expect(notarySelectionSchema.safeParse({ propertyId, documentIds: many }).success).toBe(false);
    expect(notaryTransmissionSchema.safeParse({ propertyId, transmissionId: "x" }).success).toBe(
      false,
    );
  });

  it("the team: a note facultative when checked, required for a missing piece", () => {
    expect(
      notaryDecisionSchema.parse({ transmissionId: a, decision: "checked", note: "  " }),
    ).toEqual({ transmissionId: a, decision: "checked", note: null });
    expect(notaryDecisionSchema.parse({ transmissionId: a, decision: "checked" }).note).toBeNull();
    expect(
      notaryDecisionSchema.safeParse({ transmissionId: a, decision: "missing", note: "ok" })
        .success,
    ).toBe(false);
    expect(
      notaryDecisionSchema.parse({
        transmissionId: a,
        decision: "missing",
        note: " Le mesurage Carrez manque. ",
      }).note,
    ).toBe("Le mesurage Carrez manque.");
    expect(
      notaryDecisionSchema.safeParse({
        transmissionId: a,
        decision: "missing",
        note: "x".repeat(1001),
      }).success,
    ).toBe(false);
  });
});

describe("the token of a link", () => {
  it("is 43 characters of base64url; anything else is refused before any request", () => {
    const token = newToken();
    expect(token).toHaveLength(43);
    expect(isNotaryToken(token)).toBe(true);
    expect(isNotaryToken(`${token}=`)).toBe(false);
    expect(isNotaryToken("pas-un-jeton")).toBe(false);
    expect(isNotaryToken(token.replace(/^./, "/"))).toBe(false);
    expect(isNotaryToken(undefined)).toBe(false);
  });

  it("is compared by its sha256 in hex, as the database stores it", () => {
    const token = newToken();
    expect(hashNotaryToken(token)).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hashNotaryToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashNotaryToken(token)).not.toBe(hashNotaryToken(newToken()));
    // The same recipe in SQL: digest of the token, sha256, hex; the token in base64url.
    expect(migration).toContain("encode(extensions.digest(p_token, 'sha256'), 'hex')");
    expect(migration).toContain("encode(extensions.digest(token, 'sha256'), 'hex')");
    expect(migration).toContain("extensions.gen_random_bytes(32)");
    expect(migration).toContain("'^[A-Za-z0-9_-]{43}$'");
    expect(migration).toContain("now() + interval '30 days'");
  });

  it("the page of a link", () => {
    expect(notaryPagePath("abc")).toBe("/notaire/abc");
  });

  it("a link sent whose 30 days have passed reads «\u00A0expiré\u00A0»", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(effectiveStatus("sent", "2026-12-10T11:00:00Z", now)).toBe("expired");
    expect(effectiveStatus("sent", "2027-01-09T12:00:00Z", now)).toBe("sent");
    expect(effectiveStatus("revoked", "2026-12-01T00:00:00Z", now)).toBe("revoked");
  });
});

describe("the downloads", () => {
  it("one ZIP up to 100 MB in all, the pieces one by one above", () => {
    expect(NOTARY_ZIP_MAX_BYTES).toBe(100 * 1024 * 1024);
    expect(zipAllowed([20 * 1024 * 1024, 20 * 1024 * 1024])).toBe(true);
    expect(zipAllowed(Array.from({ length: 5 }, () => 20 * 1024 * 1024))).toBe(true);
    expect(zipAllowed(Array.from({ length: 6 }, () => 20 * 1024 * 1024))).toBe(false);
    expect(zipAllowed([])).toBe(false);
  });

  it("a piece is named from its number, its type and its date, never from a title", () => {
    expect(
      notaryPieceName({ number: 1, label: "Titre de propriété", mimeType: "application/pdf" }),
    ).toBe("01-Titre-de-propriete.pdf");
    expect(
      notaryPieceName({ number: 5, label: "DPE", date: "2025-03-14", mimeType: "application/pdf" }),
    ).toBe("05-DPE-2025-03-14.pdf");
    expect(
      notaryPieceName({
        number: 12,
        label: "État des risques (ERP)",
        date: "pas une date",
        mimeType: "image/jpeg",
      }),
    ).toBe("12-Etat-des-risques-ERP.jpg");
    expect(
      notaryPieceName({
        number: 1,
        label: frNotaryTransmission.offerPiece,
        date: parisDay("2026-12-12T23:30:00Z"),
        mimeType: "application/pdf",
      }),
    ).toBe("01-Offre-d-achat-acceptee-2026-12-13.pdf");
    expect(notaryPieceName({ number: 101, label: "***", mimeType: "image/png" })).toBe(
      "101-Piece.png",
    );
    expect(notaryOfferPath("abc")).toBe("/notaire/abc/offre");
    expect(attachmentHeader("plan.pdf")).toBe(
      "attachment; filename=\"plan.pdf\"; filename*=UTF-8''plan.pdf",
    );
  });

  it("the pieces in the order of the file: by type, then title", () => {
    const pieces = orderForNotary([
      { id: "c", type: "erp", title: "ERP" },
      { id: "b", type: "dpe", title: "B" },
      { id: "a", type: "titre_propriete", title: "Acte" },
      { id: "d", type: "dpe", title: "A" },
      { id: "e", type: "ddt", title: "DDT" },
    ] as const);
    expect(pieces.map((piece) => piece.id)).toEqual(["a", "e", "d", "b", "c"]);
  });

  it("the documents added after the sending, each once, the replaced ones among them", () => {
    const base = { propertyId, transmissionId: a, documentIds: [b] };
    expect(notaryCompletionSchema.parse(base).replacedIds).toEqual([]);
    expect(notaryCompletionSchema.safeParse({ ...base, replacedIds: [a] }).success).toBe(true);
    expect(notaryCompletionSchema.safeParse({ ...base, documentIds: [] }).success).toBe(false);
    expect(notaryCompletionSchema.safeParse({ ...base, replacedIds: [a, b] }).success).toBe(false);
  });
});

describe("the summary of the sale", () => {
  const stored = {
    built_at: "2026-12-13T10:00:00Z",
    property: {
      type: "appartement",
      address_line: "5 rue du Notaire",
      postal_code: "91600",
      city: "Savigny-sur-Orge",
      surface_m2: 62,
      carrez_m2: 60.5,
      rooms: 3,
      is_coownership: true,
      copro_lots: 24,
      reference: "LK-0008",
    },
    sellers: [
      { first_name: "Alice", last_name: "Lenoir", phone: "0611223344", email: "alice@exemple.fr" },
    ],
    notary: {
      name: "Maître Claire Durand",
      office: "Étude Durand",
      email: "c.durand@notaires.test",
      phone: "0123456789",
    },
    offer: {
      reference: "LK-2026-00012",
      price_cents: 33800000,
      submitted_at: "2026-12-10T09:00:00Z",
      signed_at: "2026-12-10T09:00:00Z",
      accepted_at: "2026-12-11T15:30:00Z",
      financing_mode: "loan",
      loan_amount_cents: 24800000,
      down_payment_cents: 9000000,
      financing_status: "document_checked",
      condition_prior_sale: true,
      condition_authorization: false,
      condition_other: false,
      conditions_details: "",
      acquisition_mode: "joint",
      acquisition_mode_other: "",
      buyers: [
        { first_name: "Chloé", last_name: "Martin", phone: "0600000000", email: "chloe@ex.fr" },
        { first_name: "Paul", last_name: "Martin", phone: "0611111111", email: "paul@ex.fr" },
      ],
      sci: null,
    },
  };
  const all = (sections: ReturnType<typeof summarySections>) =>
    sections.flatMap((section) => [
      section.title,
      ...section.blocks.flatMap((block) =>
        block.kind === "rows"
          ? block.rows.flatMap((row) => [row.label, row.value])
          : block.kind === "list"
            ? block.items
            : [block.text],
      ),
    ]);

  it("the property, the price, the financing, the conditions, the parties, the notary", () => {
    const summary = readNotarySummary(stored);
    expect(summary).not.toBeNull();
    const sections = summarySections(summary!);
    expect(sections.map((section) => section.id)).toEqual([
      "property",
      "price",
      "financing",
      "conditions",
      "offer",
      "parties",
      "notary",
    ]);
    const words = all(sections);
    expect(words).toContain("5 rue du Notaire, 91600 Savigny-sur-Orge");
    expect(words).toContain("Oui, 24 lots");
    expect(words).toContain("338\u202F000\u202F€");
    expect(words).toContain("248\u202F000\u202F€");
    expect(words).toContain("Justificatif vérifié");
    expect(words).toContain("Condition suspensive de financement (prêt immobilier)");
    expect(words).toContain("Vente préalable d'un autre bien");
    expect(words).toContain("Co-acquéreur 1");
    expect(words).toContain("paul@ex.fr");
    expect(words).toContain("Maître Claire Durand");
    expect(words.join(" ")).not.toMatch(/validé/i);
    expect(words.join(" ")).toMatch(/pas une signature électronique qualifiée/);
  });

  it("without an accepted offer: the property and the seller, « Aucune offre acceptée à ce jour »", () => {
    const sections = summarySections(readNotarySummary({ ...stored, offer: null })!);
    expect(sections.map((section) => section.id)).toEqual([
      "property",
      "price",
      "parties",
      "notary",
    ]);
    const words = all(sections);
    expect(words).toContain("Aucune offre acceptée à ce jour.");
    expect(words.join(" ")).not.toMatch(/Chloé|Acquéreur/);
  });

  it("a field of another kind reads as absent; none before 2026-12-13", () => {
    expect(readNotarySummary(null)).toBeNull();
    expect(readNotarySummary([])).toBeNull();
    const odd = readNotarySummary({ property: { rooms: "trois" }, sellers: "x", offer: 3 });
    expect(odd?.offer).toBeNull();
    expect(odd?.sellers).toEqual([]);
  });

  it("in an email: no words a mail client would make a link of, the email addresses kept", () => {
    const sections = summarySections(
      readNotarySummary({
        ...stored,
        sellers: [{ first_name: "www.piege.fr", last_name: "Lenoir", phone: "", email: "a@b.fr" }],
      })!,
    );
    const words = all(emailSafeSections(sections));
    expect(words).not.toContain("www.piege.fr");
    expect(words).toContain("a@b.fr");
    expect(words).toContain("Lenoir");
  });
});

describe("the email to the notary", () => {
  const props = {
    notaryName: "Maître Claire Durand",
    sellerName: "Alice Martin",
    address: "18 rue de la Gare, 91600 Savigny-sur-Orge",
    property: {
      street: "18 rue de la Gare",
      place: "91600 Savigny-sur-Orge",
      type: "Maison",
      surfaceM2: 71,
      rooms: 4,
      reference: "LK-0015",
    },
    count: 11,
    validUntil: "9 janvier 2027",
    url: "https://leenkey-v2.vercel.app/notaire/abc",
    siteUrl: "https://leenkey-v2.vercel.app",
  };
  const plain = (element: Parameters<typeof render>[0]) => render(element, EMAIL_PLAIN_TEXT);
  /** The plain text with plain spaces (« 71 m² » carries a narrow non-breaking one). */
  const spaced = (value: string) => value.replace(/[\u00A0\u202F]/g, " ");

  it("who sends, the card of the property, the button, 30 days, where to write", async () => {
    expect(notaryFileSubject("18 rue de la Gare, Savigny-sur-Orge")).toBe(
      "Dossier de vente — 18 rue de la Gare, Savigny-sur-Orge",
    );
    const html = await render(NotaryFileEmail(props));
    const text = spaced(await plain(NotaryFileEmail(props)));
    expect(html).toContain("Bonjour Maître Claire Durand,");
    expect(text).toContain("Dossier de vente");
    expect(text).toContain(
      "Alice Martin vous transmet le dossier de vente de son bien par l'intermédiaire de Leenkey.",
    );
    // The reference in the header, the address on two lines, the four facts.
    expect(text).toContain("Réf. LK-0015");
    expect(text).toMatch(/18 rue de la Gare\s+91600 Savigny-sur-Orge/);
    for (const line of [
      "Type de bien : Maison",
      "Surface habitable : 71 m²",
      "Pièces : 4",
      "Documents : 11",
    ]) {
      expect(text).toContain(line);
    }
    // The button, once, in the card.
    expect(html.match(/href="https:\/\/leenkey-v2\.vercel\.app\/notaire\/abc"/g)).toHaveLength(1);
    expect(text).toContain("Consulter le dossier →");
    expect(text).toContain("Lien personnel valable 30 jours, jusqu'au 9 janvier 2027.");
    expect(text).toContain("Merci de ne pas le transférer.");
    expect(text).toContain("Une pièce manque ? Écrivez à contact@leenkey.fr.");
    // No account: no link to notification settings.
    expect(html).not.toContain("/compte/notifications");
    // The preview line still names the property and the pieces.
    expect(html).toContain("le dossier de vente de son bien situé 18 rue de la Gare");
  });

  it("leaves out the facts it does not know (a plot of land), the reference without one", async () => {
    const land = {
      ...props,
      property: {
        ...props.property,
        type: "Terrain",
        surfaceM2: null,
        rooms: null,
        reference: null,
      },
    };
    const text = spaced(await plain(NotaryFileEmail(land)));
    expect(text).toContain("Type de bien : Terrain");
    expect(text).toContain("Documents : 11");
    expect(text).not.toContain("Surface habitable");
    expect(text).not.toMatch(/^Pièces :/m);
    expect(text).not.toContain("Réf.");
    // Without the property at all: the address alone, and the number of pieces.
    const bare = spaced(await plain(NotaryFileEmail({ ...props, property: null })));
    expect(bare).toContain("18 rue de la Gare, 91600 Savigny-sur-Orge");
    expect(bare).toContain("Documents : 11");
    expect(bare).not.toContain("Type de bien");
  });

  it("the summary in two columns and the names of the pieces; completed: no button", async () => {
    const pieces = ["01-Offre-d-achat-acceptee-2026-12-11.pdf", "02-DPE-2025-03-14.pdf"];
    const summary = [
      {
        id: "price",
        title: "Le prix",
        blocks: [{ kind: "rows" as const, rows: [{ label: "Prix accepté", value: "338 000 €" }] }],
      },
      {
        id: "parties",
        title: "Les parties",
        blocks: [{ kind: "rows" as const, rows: [{ label: "Nom", value: "Martin" }] }],
      },
    ];
    const sent = await render(NotaryFileEmail({ ...props, pieces, summary }));
    const text = await plain(NotaryFileEmail({ ...props, pieces, summary }));
    expect(text).toMatch(/Récapitulatif de la vente/i);
    expect(text).toContain("Prix accepté");
    for (const piece of pieces) expect(text).toContain(piece);
    // The price on the left, the parties on the right, in columns.
    expect(sent).toContain('data-block="summary"');
    expect(sent.indexOf('data-section="price"')).toBeLessThan(
      sent.indexOf('data-section="parties"'),
    );
    expect(notaryFileCompletedSubject("18 rue de la Gare, Savigny-sur-Orge")).toBe(
      "Votre dossier a été complété — 18 rue de la Gare, Savigny-sur-Orge",
    );
    const completed = NotaryFileEmail({
      ...props,
      url: null,
      pieces,
      completed: { added: ["03-ERP.pdf"], sentOn: "12 décembre 2026" },
    });
    const html = await render(completed);
    const completedText = spaced(await plain(completed));
    expect(completedText).toMatch(/Votre dossier a été complété/i);
    expect(completedText).toContain("1 pièce ajoutée");
    expect(completedText).toContain("03-ERP.pdf");
    expect(completedText).toContain("le lien personnel de notre email du 12 décembre 2026");
    expect(completedText).toContain("Merci de ne pas le transférer.");
    // The same card, its facts, but no button: the token is never stored.
    expect(completedText).toContain("Surface habitable : 71 m²");
    expect(html).toContain('data-block="card"');
    expect(html).not.toContain("/notaire/");
    expect(completedText).not.toContain("Consulter le dossier");
  });

  it("is 680 px wide in columns that stack on a phone, held in tables for Outlook", async () => {
    const html = await render(NotaryFileEmail(props));
    expect(html).toContain("max-width:680px");
    expect(html).toContain("display:inline-block");
    expect(html).toContain("@media only screen and (max-width:695px)");
    // Layout tables say so; the icons are decorative and of a fixed size.
    expect(html).not.toMatch(/<table(?![^>]*role="presentation")/);
    const icons = html.match(/<img[^>]*\/emails\/icon-[^>]*>/g) ?? [];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon).toContain('alt=""');
      expect(icon).toContain(`width="${EMAIL_ICON_SIZE}"`);
    }
    // Outlook on Windows: the marks become conditional tables, balanced.
    expect(html).toContain('data-mso="table-680-680-center"');
    const outlook = withOutlookTables(html);
    expect(outlook).not.toContain("data-mso");
    expect(outlook).toContain(
      '<!--[if mso]><table role="presentation" width="680" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td width="680" valign="top"><![endif]-->',
    );
    expect(outlook).toContain('<!--[if mso]></td><td width="291" valign="top"><![endif]-->');
    const opened = outlook.match(/<!--\[if mso\]><table /g)?.length ?? 0;
    const closed = outlook.match(/<!--\[if mso\]><\/td><\/tr><\/table><!\[endif\]-->/g)?.length;
    expect(opened).toBeGreaterThan(1);
    expect(closed).toBe(opened);
  });

  it("its icons are PNG twice the size they are shown at (npm run email:icons)", async () => {
    for (const path of Object.values(EMAIL_ICONS)) {
      const meta = await sharp(readFileSync(join(process.cwd(), "public", path))).metadata();
      expect(meta.format).toBe("png");
      expect(meta.width).toBe(EMAIL_ICON_SIZE * 2);
      expect(meta.height).toBe(EMAIL_ICON_SIZE * 2);
      expect(meta.hasAlpha).toBe(true);
    }
  });
});

describe("the notifications", () => {
  function queued(overrides: Partial<QueuedNotification>): QueuedNotification {
    return {
      id: "n1",
      profileId: "admin",
      type: "notary.review_requested",
      data: {
        entity_id: a,
        transmission_id: a,
        property_id: propertyId,
        reference: "LK-0008",
        count: 2,
        first_name: "Bruno",
        last_initial: "M",
      },
      link: `/admin/annonces/${b}#dossier-notaire`,
      groupKey: "notary:notary.review_requested",
      createdAt: new Date("2026-12-10T09:50:00Z"),
      emailAfter: new Date("2026-12-10T09:50:00Z"),
      readAt: null,
      email: null,
      firstName: null,
      prefs: {},
      active: true,
      groupLastSentAt: null,
      ...overrides,
    };
  }
  const planned = (item: QueuedNotification, audience: PlannedEmail["audience"]): PlannedEmail => ({
    audience,
    type: item.type,
    groupKey: item.groupKey,
    profileId: audience === "team" ? null : item.profileId,
    email: item.email,
    firstName: item.firstName,
    items: [item],
    rows: [item],
    ids: [item.id],
  });

  it("the team: a check asked, a file sent (never the link to the notary)", async () => {
    const { emailPolicy, renderNotificationEmail } =
      await import("@/leenkey/notifications/email-catalog");
    expect(emailPolicy("notary.review_requested")).toEqual({
      audience: "team",
      throttleMinutes: 20,
    });
    expect(emailPolicy("notary.sent")).toEqual({ audience: "team", throttleMinutes: 20 });
    const asked = await renderNotificationEmail(planned(queued({}), "team"));
    expect(asked?.subject).toBe("Dossier notaire à vérifier");
    expect(asked?.text).toContain(
      "Bruno M. demande la vérification de son dossier notaire (LK-0008)\u00A0: 2 pièces.",
    );
    expect(asked?.html).toContain(`/admin/annonces/${b}#dossier-notaire`);
    const sent = await renderNotificationEmail(
      planned(queued({ type: "notary.sent", groupKey: "notary:notary.sent" }), "team"),
    );
    expect(sent?.subject).toBe("Dossier envoyé au notaire");
    expect(sent?.html).not.toContain("/notaire/");
    expect(emailPolicy("notary.completed")).toEqual({ audience: "team", throttleMinutes: 20 });
    const completed = await renderNotificationEmail(
      planned(queued({ type: "notary.completed", groupKey: "notary:notary.completed" }), "team"),
    );
    expect(completed?.subject).toBe("Dossier notaire complété");
    expect(completed?.text).toContain(
      "Bruno M. a ajouté des pièces au dossier envoyé à son notaire (LK-0008)\u00A0: 2 pièces en tout.",
    );
    expect(completed?.html).not.toContain("/notaire/");
  });

  it("the seller: checked, or a piece missing with the note of the team", async () => {
    const { emailPolicy, renderNotificationEmail } =
      await import("@/leenkey/notifications/email-catalog");
    expect(emailPolicy("notary.checked")).toEqual({ audience: "recipient", throttleMinutes: 0 });
    expect(emailPolicy("notary.missing_piece")).toEqual({
      audience: "recipient",
      throttleMinutes: 0,
    });
    const seller = {
      profileId: "seller-b",
      email: "seller_b@exemple.test",
      firstName: "Bruno",
      link: `/vendeur/biens/${propertyId}/documents#dossier-notaire`,
    };
    const missing = await renderNotificationEmail(
      planned(
        queued({
          ...seller,
          type: "notary.missing_piece",
          data: { note: "Le mesurage Carrez manque." },
        }),
        "recipient",
      ),
    );
    expect(missing?.subject).toBe(frNotaryTransmission.emails.missingPiece.subject);
    expect(missing?.text).toContain("Bonjour Bruno,");
    expect(missing?.text).toContain("Notre remarque\u00A0: Le mesurage Carrez manque.");
    const checked = await renderNotificationEmail(
      planned(queued({ ...seller, type: "notary.checked", data: {} }), "recipient"),
    );
    expect(checked?.subject).toBe("Votre dossier notaire est vérifié");
    expect(checked?.html).toContain(`/vendeur/biens/${propertyId}/documents#dossier-notaire`);
  });
});
