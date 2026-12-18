import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { render } from "@react-email/components";
import { describe, expect, it, vi } from "vitest";
import { EMAIL_PLAIN_TEXT, withOutlookTables } from "@/emails/components/email-layout";
import type { PlannedEmail, QueuedNotification } from "@/core/notifications/batch";
import { emails as designEmails } from "@/app/design/_content";
import {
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
import { notaryEmailPieces, notaryEmailView } from "@/leenkey/sale-file/notary-email";
import { readNotarySummary, summarySections } from "@/leenkey/sale-file/notary-summary";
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

  describe("what the email says of it (notaryEmailView)", () => {
    /** Plain spaces (« 71 m² » and « 13 h 09 » carry non-breaking ones). */
    const spaced = (value: string | null | undefined) =>
      (value ?? "").replace(/[\u00A0\u202F]/g, " ");
    const view = (value: unknown) => notaryEmailView(readNotarySummary(value));

    it("the property, the accepted price, the offer, its financing and its conditions", () => {
      const said = view(stored);
      expect(said.reference).toBe("LK-0008");
      expect(said.noun).toBe("son appartement");
      expect(said.street).toBe("5 rue du Notaire");
      expect(said.place).toBe("91600 Savigny-sur-Orge");
      expect(spaced(said.facts)).toBe("Appartement · 62 m² habitables · 3 pièces");
      expect(spaced(said.price)).toBe("338 000 €");
      // Sent on a day, accepted on another: both dates, in Paris.
      expect(spaced(said.offer?.sentence)).toBe(
        "Offre LK-2026-00012 envoyée le 10 décembre 2026 à 10 h et acceptée le 11 décembre 2026 à 16 h 30.",
      );
      expect(
        said.offer?.columns.map((column) => [column.label, spaced(column.value), column.tone]),
      ).toEqual([
        ["Prêt immobilier", "248 000 €", "plain"],
        ["Apport personnel", "90 000 €", "plain"],
        ["Justificatif de financement", "Justificatif vérifié", "success"],
      ]);
      expect(said.offer?.conditionsLabel).toBe("Conditions suspensives");
      expect(said.offer?.conditions).toBe(
        "Obtention du prêt immobilier. Vente préalable d'un autre bien.",
      );
      expect(JSON.stringify(said)).not.toMatch(/validé/i);
    });

    it("sent and accepted the same day: the date once", () => {
      const said = view({
        ...stored,
        offer: {
          ...stored.offer,
          reference: "LK-2026-00001",
          submitted_at: "2026-12-12T12:09:00Z",
          signed_at: "2026-12-12T12:09:00Z",
          accepted_at: "2026-12-12T12:15:00Z",
          condition_prior_sale: false,
        },
      });
      expect(spaced(said.offer?.sentence)).toBe(
        "Offre LK-2026-00001 du 12 décembre 2026, envoyée à 13 h 09 et acceptée à 13 h 15.",
      );
      expect(said.offer?.conditionsLabel).toBe("Condition suspensive");
      expect(said.offer?.conditions).toBe("Obtention du prêt immobilier.");
      // The same day in Paris, not in UTC: 23:30 and 00:10 the next day.
      const night = view({
        ...stored,
        offer: {
          ...stored.offer,
          signed_at: "2026-12-12T22:30:00Z",
          accepted_at: "2026-12-12T23:10:00Z",
        },
      });
      expect(spaced(night.offer?.sentence)).toBe(
        "Offre LK-2026-00012 envoyée le 12 décembre 2026 à 23 h 30 et acceptée le 13 décembre 2026 à 0 h 10.",
      );
    });

    it("bought without a loan: « Sans prêt », no condition; a status other than checked is plain", () => {
      const said = view({
        ...stored,
        offer: {
          ...stored.offer,
          financing_mode: "no_loan",
          loan_amount_cents: null,
          down_payment_cents: null,
          financing_status: "document_provided",
          condition_prior_sale: false,
        },
      });
      expect(said.offer?.columns).toEqual([
        { label: "Financement", value: "Sans prêt", tone: "plain" },
        { label: "Justificatif de financement", value: "Justificatif fourni", tone: "plain" },
      ]);
      expect(said.offer?.conditionsLabel).toBe("Condition suspensive");
      expect(said.offer?.conditions).toBe("Aucune");
    });

    it("the parties: the seller, two buyers one under the other, a SCI", () => {
      const two = view(stored).parties;
      expect(two?.sellers).toEqual({
        heading: "Vendeur",
        people: [{ name: "Alice Lenoir", email: "alice@exemple.fr", phone: "0611223344" }],
      });
      expect(two?.buyers?.heading).toBe("Acquéreurs à deux / indivision");
      expect(two?.buyers?.people.map((person) => person.name)).toEqual([
        "Chloé Martin",
        "Paul Martin",
      ]);
      expect(two?.buyers?.sci).toBeNull();
      const sci = view({
        ...stored,
        offer: {
          ...stored.offer,
          acquisition_mode: "sci",
          buyers: [stored.offer.buyers[0]],
          sci: { name: "SCI Les Tilleuls", siren: "123 456 789", representative: "Chloé Martin" },
        },
      }).parties;
      expect(sci?.buyers?.heading).toBe("Acquéreur\u00A0: SCI");
      expect(sci?.buyers?.sci).toEqual({
        name: "SCI Les Tilleuls",
        lines: ["SIREN 123 456 789", "Représentant\u00A0: Chloé Martin"],
      });
      expect(sci?.buyers?.people).toHaveLength(1);
      const own = view({
        ...stored,
        offer: { ...stored.offer, acquisition_mode: "own_name", buyers: [stored.offer.buyers[0]] },
      }).parties;
      expect(own?.buyers?.heading).toBe("Acquéreur en nom propre");
      const other = view({
        ...stored,
        offer: { ...stored.offer, acquisition_mode: "other", acquisition_mode_other: "Tontine" },
      }).parties;
      expect(other?.buyers?.heading).toBe("Acquéreur");
      expect(other?.buyers?.mode).toBe("Autre\u00A0: Tontine");
    });

    it("without an accepted offer: the property and the seller alone, no price", () => {
      const said = view({ ...stored, offer: null });
      expect(said.price).toBeNull();
      expect(said.offer).toBeNull();
      expect(said.parties?.sellers?.people).toHaveLength(1);
      expect(said.parties?.buyers).toBeNull();
      expect(said.street).toBe("5 rue du Notaire");
    });

    it("without a summary (a file sent before 2026-12-13): « son bien », nothing else", () => {
      expect(notaryEmailView(null)).toEqual({
        reference: null,
        noun: "son bien",
        street: null,
        place: null,
        facts: null,
        price: null,
        offer: null,
        parties: null,
      });
    });

    it("a plot of land: its surface, no rooms; a type that says nothing is left out", () => {
      const land = view({
        ...stored,
        property: { ...stored.property, type: "terrain", surface_m2: 600, rooms: null },
      });
      expect(land.noun).toBe("son terrain");
      expect(spaced(land.facts)).toBe("Terrain · 600 m²");
      const bare = view({
        ...stored,
        property: { ...stored.property, type: "terrain", surface_m2: null, rooms: null },
      });
      expect(bare.facts).toBe("Terrain");
      const other = view({
        ...stored,
        property: { ...stored.property, type: "autre", surface_m2: null, rooms: null },
      });
      expect(other.noun).toBe("son bien");
      expect(other.facts).toBeNull();
      expect(view({ ...stored, property: { ...stored.property, type: "maison" } }).noun).toBe(
        "sa maison",
      );
    });

    it("no words a mail client would make a link of, the email addresses kept", () => {
      const said = view({
        ...stored,
        property: { ...stored.property, address_line: "voir www.piege.fr" },
        sellers: [{ first_name: "www.piege.fr", last_name: "Lenoir", phone: "", email: "a@b.fr" }],
        offer: {
          ...stored.offer,
          condition_other: true,
          conditions_details: "détails sur https://piege.fr",
        },
      });
      expect(said.street).toBeNull();
      expect(said.parties?.sellers?.people).toEqual([
        { name: "Lenoir", email: "a@b.fr", phone: null },
      ]);
      expect(JSON.stringify(said)).not.toContain("piege");
      expect(said.offer?.conditions).toBe(
        "Obtention du prêt immobilier. Vente préalable d'un autre bien. Autre situation à préciser.",
      );
    });

    it("the pieces: their number, the label of their type, the date known", () => {
      expect(
        notaryEmailPieces({ acceptedAt: "2026-12-11T23:30:00Z" }, [
          { id: a, number: 2, type: "dpe", date: "2025-03-14" },
          { id: b, number: 3, type: "titre_propriete", date: null },
          { id: "c", number: 12, type: "erp", date: "le 3 mars" },
        ]),
      ).toEqual([
        // Accepted at 00:30 in Paris: the 12th.
        { id: null, number: "01", label: "Offre d'achat acceptée", date: "12 décembre 2026" },
        { id: a, number: "02", label: "DPE", date: "14 mars 2025" },
        { id: b, number: "03", label: "Titre de propriété", date: null },
        { id: "c", number: "12", label: "État des risques (ERP)", date: null },
      ]);
      // Without an accepted offer the documents keep their numbers.
      expect(
        notaryEmailPieces(null, [{ id: a, number: 1, type: "dpe", date: null }]).map(
          (piece) => piece.number,
        ),
      ).toEqual(["01"]);
    });
  });
});

describe("the email to the notary", () => {
  const sample = designEmails.sample.notary;
  const pieces = notaryEmailPieces(sample.offer, sample.documents);
  const props = {
    notaryName: sample.notaryName,
    sellerName: sample.sellerName,
    address: "63 rue du Mauregard, 91360 Épinay-sur-Orge",
    view: notaryEmailView(readNotarySummary(sample.summary)),
    count: pieces.length,
    validUntil: sample.validUntil,
    url: "https://leenkey-v2.vercel.app/notaire/abc",
    siteUrl: "https://leenkey-v2.vercel.app",
    pieces,
  };
  const plain = (element: Parameters<typeof render>[0]) => render(element, EMAIL_PLAIN_TEXT);
  /** The plain text with plain spaces (« 71 m² » carries a narrow non-breaking one). */
  const spaced = (value: string) => value.replace(/[\u00A0\u202F]/g, " ");
  const times = (text: string, words: string) => text.split(words).length - 1;

  it("who sends, the card of the property, the button, 30 days, where to write", async () => {
    expect(notaryFileSubject("63 rue du Mauregard, Épinay-sur-Orge")).toBe(
      "Dossier de vente — 63 rue du Mauregard, Épinay-sur-Orge",
    );
    const html = await render(NotaryFileEmail(props));
    const text = spaced(await plain(NotaryFileEmail(props)));
    // The reference in the header, no other title.
    expect(text).toContain("Dossier de vente · LK-0015");
    expect(html).not.toContain("<h1");
    expect(text).toContain("Bonjour Maître Durand,");
    expect(text).toContain(
      "Cédric Da Cunha vous transmet les documents et les conditions de vente de sa maison.",
    );
    expect(text).toMatch(/63 rue du Mauregard\s+91360 Épinay-sur-Orge/);
    expect(text).toContain("Maison · 71 m² habitables · 4 pièces");
    expect(text).toContain("Prix accepté : 225 000 €");
    // The button, once, in the card.
    expect(html.match(/href="https:\/\/leenkey-v2\.vercel\.app\/notaire\/abc"/g)).toHaveLength(1);
    expect(text).toContain("Consulter le dossier →");
    expect(text).toContain("3 documents · Accès jusqu'au 17 janvier 2027");
    expect(text).toContain("Lien personnel valable 30 jours. Merci de ne pas le transférer.");
    expect(text).toContain(
      "Offre LK-2026-00001 du 12 décembre 2026, envoyée à 13 h 09 et acceptée à 13 h 15.",
    );
    for (const line of [
      "Prêt immobilier : 200 000 €",
      "Apport personnel : 25 000 €",
      "Justificatif de financement : Justificatif vérifié",
      "Obtention du prêt immobilier.",
      "L'acquéreur a déclaré ces montants dans son offre. Les déclarations de l'acquéreur et l'acceptation du vendeur ont été horodatées en ligne. Il ne s'agit pas d'une signature électronique qualifiée.",
      "Acquéreur en nom propre",
      "01 Offre d'achat acceptée 12 décembre 2026",
      "02 Titre de propriété 21 juin 2019",
      "03 DPE 2 octobre 2026",
    ]) {
      expect(text).toContain(line);
    }
    // The status checked in green, the email addresses as links.
    expect(html).toMatch(/color:#047857[^>]*>Justificatif vérifié/);
    expect(html).toContain('href="mailto:vendeur@exemple.fr"');
    expect(html).toContain('href="mailto:acquereur@exemple.fr"');
    expect(text).toContain("Une pièce manque ? Écrivez-nous à contact@leenkey.fr.");
    expect(html).toMatch(/font-weight:700[^>]*>L(&#x27;|')équipe Leenkey/);
    expect(text).toContain("Cédric Da Cunha vous a désigné comme notaire pour cette vente.");
    // No account: no link to notification settings. No image but the logo.
    expect(html).not.toContain("/compte/notifications");
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(text).not.toMatch(/validé/i);
    expect(text).not.toMatch(/\bon\b/i);
    // The preview line still names the property and the pieces.
    expect(html).toContain("le dossier de vente de son bien situé 63 rue du Mauregard");
  });

  it("one block per category, in the order of the model, nothing said twice", async () => {
    const html = await render(NotaryFileEmail(props));
    const order = [
      'data-block="header"',
      "Bonjour Maître Durand,",
      'data-block="card"',
      'data-block="card-address"',
      'data-block="card-price"',
      'data-block="card-action"',
      'data-section="offer"',
      'data-block="financing"',
      'data-block="conditions"',
      'data-section="parties"',
      'data-party="sellers"',
      'data-party="buyers"',
      'data-section="pieces"',
      "Une pièce manque",
      "équipe Leenkey",
      "vous a désigné comme notaire",
    ].map((marker) => html.indexOf(marker));
    expect(order.every((position) => position > -1)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    // After the line of the inbox: the address, the price, the type, the
    // surface and the names of the parties are each said once.
    // (Up to the legal line of the footer: Leenkey is in Épinay-sur-Orge too.)
    const body = html.slice(html.indexOf('data-block="essential"'), html.indexOf("SAS LEENKEY"));
    const visible = spaced(body.replace(/<[^>]+>/g, ""));
    for (const words of [
      "63 rue du Mauregard",
      "Épinay-sur-Orge",
      "225 000 €",
      "71 m²",
      "Maison",
      "Julie Lefèvre",
      "LK-2026-00001",
      "17 janvier 2027",
    ]) {
      expect(times(visible, words), words).toBe(1);
    }
    expect(body).toContain("vous a désigné comme notaire");
    // The seller: who sends, in the parties, and why the notary reads this.
    expect(times(visible, "Cédric Da Cunha")).toBe(3);
  });

  it("without an accepted offer: no price, no offer, the seller alone; a plot of land", async () => {
    const view = notaryEmailView(
      readNotarySummary({
        ...sample.summary,
        property: { ...sample.summary.property, type: "terrain", surface_m2: null, rooms: null },
        offer: null,
      }),
    );
    const element = NotaryFileEmail({ ...props, view, pieces: pieces.slice(1), count: 2 });
    const html = await render(element);
    const text = spaced(await plain(element));
    expect(text).toContain("les conditions de vente de son terrain.");
    expect(text).toMatch(/91360 Épinay-sur-Orge\s+Terrain\s/);
    expect(text).not.toMatch(/m²|pièces\b/);
    expect(text).toContain("2 documents · Accès jusqu'au 17 janvier 2027");
    expect(html).not.toContain('data-block="card-price"');
    expect(html).not.toContain('data-section="offer"');
    expect(html).toContain('data-party="sellers"');
    expect(html).not.toContain('data-party="buyers"');
    expect(html).not.toContain('data-block="parties"');
    expect(text).not.toMatch(/Prix accepté|Acquéreur|Julie/);
    expect(text).toContain("02 Titre de propriété 21 juin 2019");
  });

  it("without a summary: the address of the file, no offer nor parties", async () => {
    const element = NotaryFileEmail({ ...props, view: notaryEmailView(null) });
    const html = await render(element);
    const text = spaced(await plain(element));
    expect(text).toContain("Dossier de vente\n");
    expect(text).not.toContain("LK-0015");
    expect(text).toContain("les conditions de vente de son bien.");
    expect(text).toContain("63 rue du Mauregard, 91360 Épinay-sur-Orge");
    expect(html).not.toContain('data-section="offer"');
    expect(html).not.toContain('data-section="parties"');
    expect(html).toContain('data-section="pieces"');
    expect(text).toContain("3 documents · Accès jusqu'au 17 janvier 2027");
  });

  it("completed: its own title and intro, the pieces added, the same blocks, no button", async () => {
    expect(notaryFileCompletedSubject("18 rue de la Gare, Savigny-sur-Orge")).toBe(
      "Votre dossier a été complété — 18 rue de la Gare, Savigny-sur-Orge",
    );
    const completed = NotaryFileEmail({
      ...props,
      url: null,
      completed: {
        added: [{ number: "03", label: "DPE", date: "2 octobre 2026", replaces: true }],
        sentOn: "12 décembre 2026",
      },
    });
    const html = await render(completed);
    const text = spaced(await plain(completed));
    expect(html).toMatch(/<h1[^>]*>Votre dossier a été complété<\/h1>/);
    expect(text).toContain("1 pièce ajoutée");
    expect(text).toContain("Pièces ajoutées");
    expect(text).toContain("03 DPE · Remplace la version précédente 2 octobre 2026");
    expect(text).toContain(
      "Retrouvez-les avec le lien personnel de notre email du 12 décembre 2026. Merci de ne pas le transférer.",
    );
    expect(text).toContain("3 documents · Accès jusqu'au 17 janvier 2027");
    // The same card and blocks, but no button: the token is never stored.
    const order = [
      'data-section="added"',
      'data-block="card"',
      'data-section="offer"',
      'data-section="parties"',
      'data-section="pieces"',
    ].map((marker) => html.indexOf(marker));
    expect(order.every((position) => position > -1)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(html).not.toContain("/notaire/");
    expect(html).not.toContain('data-block="card-action"');
    expect(text).not.toContain("Consulter le dossier");
  });

  it("is 680 px wide in columns that stack on a phone, held in tables for Outlook", async () => {
    const html = await render(NotaryFileEmail(props));
    expect(html).toContain("max-width:680px");
    expect(html).toContain("display:inline-block");
    expect(html).toContain("@media only screen and (max-width:695px)");
    // Layout tables say so; nothing a mail client drops.
    expect(html).not.toMatch(/<table(?![^>]*role="presentation")/);
    expect(html).not.toMatch(/display:\s*(flex|grid)/);
    // A long name or email breaks rather than widen its column.
    expect(html).toContain("overflow-wrap:anywhere");
    // Outlook on Windows: the marks become conditional tables, balanced.
    expect(html).toContain('data-mso="table-680-680-center"');
    const outlook = withOutlookTables(html);
    expect(outlook).not.toContain("data-mso");
    expect(outlook).toContain(
      '<!--[if mso]><table role="presentation" width="680" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td width="680" valign="top"><![endif]-->',
    );
    // The card (address and price, button and link), the three columns of
    // the financing, the conditions, the two parties.
    for (const cells of [
      [382, 200],
      [236, 346],
      [208, 208, 208],
      [208, 416],
      [312, 312],
    ]) {
      const [first, ...others] = cells;
      const total = cells.reduce((sum, width) => sum + width, 0);
      expect(outlook).toContain(
        `<table role="presentation" width="${total}" cellpadding="0" cellspacing="0" border="0"><tr><td width="${first}" valign="top">`,
      );
      for (const width of others) {
        expect(outlook).toContain(
          `<!--[if mso]></td><td width="${width}" valign="top"><![endif]-->`,
        );
      }
    }
    const opened = outlook.match(/<!--\[if mso\]><table /g)?.length ?? 0;
    const closed = outlook.match(/<!--\[if mso\]><\/td><\/tr><\/table><!\[endif\]-->/g)?.length;
    expect(opened).toBe(6);
    expect(closed).toBe(opened);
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
