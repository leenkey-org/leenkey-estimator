import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { render } from "@react-email/components";
import { describe, expect, it, vi } from "vitest";
import type { PlannedEmail, QueuedNotification } from "@/core/notifications/batch";
import { NotaryFileEmail, notaryFileSubject } from "@/emails/notary-file";
import {
  attachmentHeader,
  effectiveStatus,
  hashNotaryToken,
  isNotaryToken,
  NOTARY_ZIP_MAX_BYTES,
  notaryFileName,
  notaryPagePath,
  zipAllowed,
} from "@/leenkey/sale-file/notary-link";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import {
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

  it("a piece is named from its title, never from its storage name", () => {
    expect(
      notaryFileName({ title: "Diagnostic DPE", typeLabel: "DPE", mimeType: "application/pdf" }),
    ).toBe("diagnostic-dpe.pdf");
    expect(
      notaryFileName({ title: "Règlement de copropriété", typeLabel: "x", mimeType: "image/png" }),
    ).toBe("reglement-de-copropriete.png");
    expect(
      notaryFileName({ title: "***", typeLabel: "Titre de propriété", mimeType: "image/jpeg" }),
    ).toBe("titre-de-propriete.jpg");
    // In a ZIP, two pieces of the same title stay apart.
    const taken = new Set<string>();
    const piece = { title: "Plan", typeLabel: "Autre", mimeType: "application/pdf" };
    expect([notaryFileName(piece, taken), notaryFileName(piece, taken)]).toEqual([
      "plan.pdf",
      "plan-2.pdf",
    ]);
    expect(attachmentHeader("plan.pdf")).toBe(
      "attachment; filename=\"plan.pdf\"; filename*=UTF-8''plan.pdf",
    );
  });
});

describe("the email to the notary", () => {
  const props = {
    notaryName: "Maître Claire Durand",
    sellerName: "Alice Martin",
    address: "18 rue de la Gare, 91600 Savigny-sur-Orge",
    count: 2,
    validUntil: "9 janvier 2027",
    url: "https://leenkey-v2.vercel.app/notaire/abc",
    siteUrl: "https://leenkey-v2.vercel.app",
  };

  it("who sends, the property, the pieces, the button, 30 days, where to write", async () => {
    expect(notaryFileSubject("18 rue de la Gare, Savigny-sur-Orge")).toBe(
      "Dossier de vente — 18 rue de la Gare, Savigny-sur-Orge",
    );
    const html = await render(NotaryFileEmail(props));
    const text = await render(NotaryFileEmail(props), { plainText: true });
    expect(html).toContain("Bonjour Maître Claire Durand,");
    expect(text).toContain("Alice Martin vous transmet, par Leenkey, le dossier de vente");
    expect(text).toContain("2 pièces");
    expect(html).toContain('href="https://leenkey-v2.vercel.app/notaire/abc"');
    expect(text).toContain("Consulter le dossier");
    expect(text).toContain("jusqu'au 9 janvier 2027");
    expect(text).toContain("Une pièce manque\u00A0? Écrivez à contact@leenkey.fr.");
    // No account: no link to notification settings.
    expect(html).not.toContain("/compte/notifications");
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
