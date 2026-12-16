import { describe, expect, it, vi } from "vitest";
import {
  applyNotificationChange,
  EMPTY_NOTIFICATIONS,
  LIST_LIMIT,
  withAllRead,
  withRead,
  type NotificationsState,
} from "@/core/notifications/state";
import { internalLink, type NotificationRow } from "@/core/notifications/types";
import { isCronRequest } from "@/core/cron/auth";
import { formatNotificationTime } from "@/lib/format";
import { fr } from "@/lib/i18n/fr";
import {
  describeNotification,
  FILTERS,
  inFilter,
  NOTIFICATION_TYPES,
} from "@/leenkey/notifications/catalog";
import { notificationGroup } from "@/leenkey/notifications/components/notification-panel";

vi.mock("server-only", () => ({}));

// L1-22: the bell (its list, its count, its wording) and the door of the cron.

const t = fr.notifications.types;

function row(overrides: Partial<NotificationRow> = {}): NotificationRow {
  return {
    id: "n1",
    profile_id: "p1",
    type: "message.new",
    title: null,
    body: null,
    data: { sender_first_name: "Chloé", excerpt: "Bonjour", truncated: false },
    link: "/messages/c1",
    created_at: "2026-10-24T09:00:00.000Z",
    read_at: null,
    ...overrides,
  };
}

const ready = (items: NotificationRow[], unread: number): NotificationsState => ({
  profileId: "p1",
  status: "ready",
  unread,
  items: items.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    data: item.data as Record<string, unknown>,
    link: item.link,
    createdAt: item.created_at,
    readAt: item.read_at,
  })),
});

describe("the list of the bell", () => {
  it("a new notification goes on top and counts as unread", () => {
    const state = ready([row({ id: "old", created_at: "2026-10-24T08:00:00.000Z" })], 1);
    const next = applyNotificationChange(state, { event: "INSERT", row: row({ id: "new" }) });
    expect(next?.items.map((item) => item.id)).toEqual(["new", "old"]);
    expect(next?.unread).toBe(2);
    // Twice the same event (a reconnection): once.
    expect(applyNotificationChange(next!, { event: "INSERT", row: row({ id: "new" }) })).toBe(next);
  });

  it("an older message notified late finds its place by date", () => {
    const state = ready([row({ id: "recent", created_at: "2026-10-24T09:30:00.000Z" })], 1);
    const next = applyNotificationChange(state, { event: "INSERT", row: row({ id: "older" }) });
    expect(next?.items.map((item) => item.id)).toEqual(["recent", "older"]);
  });

  it("read elsewhere (the conversation opened, another tab): the count goes down", () => {
    const state = ready([row()], 1);
    const next = applyNotificationChange(state, {
      event: "UPDATE",
      row: row({ read_at: "2026-10-24T09:05:00.000Z" }),
    });
    expect(next?.unread).toBe(0);
    expect(next?.items[0].readAt).toBe("2026-10-24T09:05:00.000Z");
  });

  it("brought back to the top by the database (a new date): first in the list", () => {
    const state = ready(
      [
        row({ id: "recent", created_at: "2026-10-24T09:00:00.000Z" }),
        row({ id: "bumped", created_at: "2026-10-24T08:00:00.000Z" }),
      ],
      2,
    );
    const next = applyNotificationChange(state, {
      event: "UPDATE",
      row: row({ id: "bumped", created_at: "2026-10-24T09:30:00.000Z" }),
    });
    expect(next?.items.map((item) => item.id)).toEqual(["bumped", "recent"]);
    expect(next?.unread).toBe(2);
  });

  it("a change beyond the list is read again; another account is ignored", () => {
    const state = ready([row()], 3);
    expect(applyNotificationChange(state, { event: "UPDATE", row: row({ id: "far" }) })).toBeNull();
    expect(
      applyNotificationChange(state, { event: "INSERT", row: row({ id: "x", profile_id: "p2" }) }),
    ).toBe(state);
  });

  it("keeps the latest ones only", () => {
    const many = Array.from({ length: LIST_LIMIT }, (_, index) =>
      row({
        id: `n${index}`,
        created_at: `2026-10-${String((index % 20) + 1).padStart(2, "0")}T08:00:00.000Z`,
      }),
    );
    const next = applyNotificationChange(ready(many, 0), {
      event: "INSERT",
      row: row({ id: "latest", created_at: "2026-10-25T08:00:00.000Z" }),
    });
    expect(next?.items).toHaveLength(LIST_LIMIT);
    expect(next?.items[0].id).toBe("latest");
  });

  it("one read, then all read", () => {
    const state = ready([row({ id: "a" }), row({ id: "b" })], 2);
    const one = withRead(state, "a", "2026-10-24T10:00:00.000Z");
    expect(one.unread).toBe(1);
    expect(withRead(one, "a", "2026-10-24T10:01:00.000Z")).toBe(one);
    const all = withAllRead(one, "2026-10-24T10:02:00.000Z");
    expect(all.unread).toBe(0);
    expect(all.items.every((item) => item.readAt)).toBe(true);
    expect(EMPTY_NOTIFICATIONS.items).toEqual([]);
  });
});

describe("wording of the notifications (from type and data)", () => {
  const view = (overrides: Partial<NotificationRow>) => ready([row(overrides)], 0).items[0];

  it("each type written by the database has its words", () => {
    expect(NOTIFICATION_TYPES.sort()).toEqual(
      [
        "account.anonymize_failed",
        "account.created",
        "advisor.message",
        "advisor.message_from_client",
        "case.created",
        "document.access_requested",
        "document.needs_attention",
        "document.shared",
        "document.to_refresh",
        "financing.checked",
        "identity.checked",
        "identity.refused",
        "listing.compliance_reminder",
        "listing.compliance_requested",
        "listing.deleted",
        "listing.pending",
        "listing.published",
        "listing.rejected",
        "listing.revised",
        "listing.team_edited",
        "message.new",
        "notary.checked",
        "notary.completed",
        "notary.missing_piece",
        "notary.review_requested",
        "notary.sent",
        "offer.accepted_team",
        "offer.answered",
        "offer.expired",
        "offer.received",
        "offer.received_team",
        "offer.viewed",
        "offer.withdrawn",
        "plan.activated",
        "plan.ending",
        "plan.refunded",
        "plan.withdrawn",
        "report.created",
        "report.handled",
        "step.advanced",
        "visit.booked",
        "visit.cancelled",
        "visit.feedback_requested",
        "visit.invited",
        "visit.reminder",
      ].sort(),
    );
    expect(describeNotification(view({}))).toMatchObject({
      title: "Nouveau message de Chloé",
      detail: "« Bonjour »",
      tone: "blue",
    });
    expect(
      describeNotification(view({ data: { excerpt: "Long", truncated: true } })),
    ).toMatchObject({ title: "Nouveau message", detail: "« Long… »" });
    // L2-07: an offer accepted on a sale with an adviser, for the team: no buyer.
    const team = describeNotification(
      view({
        type: "offer.accepted_team",
        data: {
          price_cents: 33_800_000,
          listing_reference: "LK-0042",
          city: "Savigny-sur-Orge",
          buyer_first_name: "Chloé",
        },
      }),
    );
    expect(team.title).toBe("Offre acceptée sur une vente avec conseiller");
    expect(team.detail?.replace(/[\u00A0\u202F]/g, " ")).toBe(
      "338 000 € · LK-0042 · Savigny-sur-Orge",
    );
    // 2026-11-21: an offer received on such a sale, for the team: no buyer either.
    const received = describeNotification(
      view({
        type: "offer.received_team",
        data: {
          price_cents: 33_800_000,
          listing_reference: "LK-0042",
          city: "Savigny-sur-Orge",
          buyer_first_name: "Chloé",
        },
      }),
    );
    expect(received.title).toBe("Offre reçue sur une vente avec conseiller");
    expect(received.detail?.replace(/[\u00A0\u202F]/g, " ")).toBe(
      "338 000 € · LK-0042 · Savigny-sur-Orge",
    );
    // A proof of financing checked (never « validé »), a report handled.
    const checked = describeNotification(
      view({ type: "financing.checked", data: { document_type: "accord_principe" } }),
    );
    expect(checked).toMatchObject({
      title: "Votre justificatif de financement est vérifié",
      tone: "success",
    });
    expect(`${checked.title} ${checked.detail}`).not.toMatch(/validé|avons supprimé/i);
    expect(checked.detail).toContain("Nous supprimons le fichier après ce contrôle.");
    expect(
      describeNotification(
        view({ type: "report.handled", data: { listing_title: "Maison 5 pièces", reason: "x" } }),
      ),
    ).toMatchObject({
      title: "Votre signalement a été traité",
      detail: "Conversation à propos de «\u00A0Maison 5 pièces\u00A0»",
    });
    // L1-34: the adviser to the seller; a seller to the team, its reference first.
    expect(
      describeNotification(view({ type: "advisor.message", data: { excerpt: "Bonjour" } })),
    ).toMatchObject({
      title: "Nouveau message de votre conseiller Leenkey",
      detail: "«\u00A0Bonjour\u00A0»",
    });
    expect(
      describeNotification(
        view({
          type: "advisor.message_from_client",
          data: { sender_first_name: "Alice", reference: "LK-0001", excerpt: "Une question" },
        }),
      ),
    ).toMatchObject({
      title: "Message d'Alice à son conseiller",
      detail: "LK-0001 · «\u00A0Une question\u00A0»",
    });
    expect(
      describeNotification(
        view({
          type: "advisor.message_from_client",
          data: { sender_first_name: "Alice", handoff: true, excerpt: "Faut-il baisser ?" },
        }),
      ).title,
    ).toBe("Question d'Alice transmise par l'assistant");
    // A request for an intervention of the adviser (DECISIONS.md 2026-11-23): the
    // message of the seller says so, and leads to the list of the back office.
    expect(
      describeNotification(
        view({
          type: "advisor.message_from_client",
          link: "/admin/messages/interventions",
          data: {
            sender_first_name: "Alice",
            reference: "LK-0001",
            intervention: true,
            reason: "price_strategy",
            excerpt: "Demande d'intervention : Prix et stratégie Faut-il revoir mon prix ?",
          },
        }),
      ),
    ).toMatchObject({
      title: "Demande d'intervention d'Alice",
      detail:
        "LK-0001 · «\u00A0Demande d'intervention : Prix et stratégie Faut-il revoir mon prix ?\u00A0»",
      link: "/admin/messages/interventions",
    });
    // L1-31: a request to the team (create_case): who asks, about what, for which property.
    expect(
      describeNotification(
        view({
          type: "case.created",
          link: "/admin/dossiers",
          data: {
            case_id: "5eed3000-0000-4000-8000-000000000001",
            source: "assistant_handoff",
            subject: "Litige avec un acquéreur",
            reference: "LK-0003",
            first_name: "Alice",
            last_initial: "D",
          },
        }),
      ),
    ).toMatchObject({
      title: "Nouvelle demande à traiter",
      detail: "Alice D. · Litige avec un acquéreur · LK-0003",
      link: "/admin/dossiers/5eed3000-0000-4000-8000-000000000001",
    });
    expect(
      describeNotification(
        view({ type: "case.created", data: { source: "manual", subject: "Problème de compte" } }),
      ).detail,
    ).toBe("Sans nom · Problème de compte");
    expect(
      describeNotification(
        view({
          type: "listing.pending",
          data: { title: "Maison 5 pièces", reference: "LK-0042", city: "Savigny-sur-Orge" },
        }),
      ),
    ).toMatchObject({
      title: t.listingPending.title,
      detail: "Maison 5 pièces · LK-0042 · Savigny-sur-Orge",
    });
    // The town once, when the title carries it already.
    expect(
      describeNotification(
        view({
          type: "listing.pending",
          data: {
            title: "Appartement 3 pièces · Épinay-sur-Orge",
            reference: "LK-0018",
            city: "Épinay-sur-Orge",
          },
        }),
      ).detail,
    ).toBe("Appartement 3 pièces · Épinay-sur-Orge · LK-0018");
    // L1-35: a listing online changed by its seller, the fields and the price.
    expect(
      describeNotification(
        view({
          type: "listing.revised",
          data: {
            title: "Maison 5 pièces",
            reference: "LK-0042",
            fields: ["price", "photo", "unknown"],
            old_price_cents: 42000000,
            price_cents: 40500000,
          },
        }),
      ),
    ).toMatchObject({
      title: t.listingRevised.title,
      detail:
        "Maison 5 pièces · LK-0042 · Modifié\u00A0: prix, photos · Prix\u00A0: 420\u202F000\u202F€ → 405\u202F000\u202F€",
    });
    expect(
      describeNotification(
        view({ type: "listing.revised", data: { reference: "LK-0042", fields: ["description"] } }),
      ).detail,
    ).toBe("LK-0042 · Modifié\u00A0: description");
    expect(
      describeNotification(view({ type: "listing.published", data: { title: "Maison" } })),
    ).toMatchObject({ title: t.listingPublished.title, tone: "success" });
    expect(
      describeNotification(view({ type: "listing.rejected", data: { title: "Maison" } })),
    ).toMatchObject({ title: t.listingRejected.title, tone: "warning" });
    // DECISIONS.md 2026-11-22: a request to bring a listing into line, its reminder, its deletion.
    const request = describeNotification(
      view({
        type: "listing.compliance_requested",
        data: { title: "Maison", due_at: "2026-11-29T13:05:00Z" },
      }),
    );
    expect(request).toMatchObject({
      title: t.listingComplianceRequested.title,
      tone: "warning",
    });
    // No-break spaces around the title and in the date: \s matches them.
    expect(request.detail).toMatch(
      /^«\sMaison\s»\s: modifiez-la avant le 29\snov\.\sà\s14\sh\s05\.$/,
    );
    expect(
      describeNotification(view({ type: "listing.compliance_reminder", data: {} })).detail,
    ).toBe("Sans modification, nous pourrons la supprimer.");
    expect(
      describeNotification(view({ type: "listing.deleted", data: { title: "Maison" } })),
    ).toMatchObject({ title: t.listingDeleted.title, tone: "warning" });
    // L1-30e: a listing changed by the team, to its seller, with the reason.
    expect(
      describeNotification(
        view({
          type: "listing.team_edited",
          data: { title: "Maison", fields: ["price", "title"], reason: "Prix arrondi." },
        }),
      ),
    ).toMatchObject({
      title: "Notre équipe a modifié votre annonce",
      detail: "Maison · Modifié\u00A0: prix, titre · Motif\u00A0: Prix arrondi.",
      tone: "blue",
    });
    // L1-23, the facts written by sale_refresh_progress.
    expect(
      describeNotification(
        view({
          type: "step.advanced",
          data: {
            step_title: "Gérer mes contacts et mes visites",
            step_position: 3,
            steps_total: 6,
            title: "Maison 5 pièces",
            city: "Épinay-sur-Orge",
          },
        }),
      ),
    ).toMatchObject({
      title: "Nouvelle étape\u00A0: Gérer mes contacts et mes visites",
      detail: "Étape 3 sur 6 · Maison 5 pièces",
      tone: "stone",
    });
    // Without a listing, its town; without facts, a title still.
    expect(
      describeNotification(
        view({ type: "step.advanced", data: { step_title: "Finaliser ma vente", city: "Grigny" } }),
      ).detail,
    ).toBe("Grigny");
    expect(describeNotification(view({ type: "step.advanced", data: {} }))).toMatchObject({
      title: "Votre vente passe à l'étape suivante",
      detail: null,
    });
  });

  it("a row written with its own words keeps them; an unknown type has a default", () => {
    expect(
      describeNotification(view({ title: "Votre annonce est en ligne", body: "Bravo" })),
    ).toMatchObject({ title: "Votre annonce est en ligne", detail: "Bravo" });
    expect(describeNotification(view({ type: "alert.matched", data: {} }))).toMatchObject({
      title: t.fallback,
      detail: null,
      tone: "stone",
    });
  });

  it("a visit: invited, booked, cancelled, reminded, never its address (L3-02)", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-18T10:00:00Z") });
    try {
      const plain = (value: string | null) => (value ?? "").replace(/[\u00A0\u202F]/g, " ");
      const facts = {
        entity_id: "v1",
        visit_id: "v1",
        property_id: "p1",
        listing_id: "l1",
        title: "Maison 5 pièces",
        city: "Savigny-sur-Orge",
        buyer_first_name: "Chloé",
        seller_first_name: "Alice",
        starts_at: "2026-11-21T09:30:00Z",
        ends_at: "2026-11-21T10:00:00Z",
      };
      const invited = describeNotification(
        view({ type: "visit.invited", data: { ...facts, expires_at: "2026-11-25T17:00:00Z" } }),
      );
      expect(invited.title).toBe("Alice vous invite à visiter son bien");
      expect(plain(invited.detail)).toBe(
        "« Maison 5 pièces » · Réservation jusqu'au mercredi 25 novembre à 18 h",
      );
      expect(invited.tone).toBe("blue");
      expect(describeNotification(view({ type: "visit.invited", data: {} }))).toMatchObject({
        title: "Invitation à visiter un bien",
        detail: null,
      });

      const booked = (role: string) =>
        describeNotification(view({ type: "visit.booked", data: { ...facts, role } }));
      expect(booked("seller").title).toBe("Chloé a réservé une visite");
      expect(booked("buyer").title).toBe("Votre visite est confirmée");
      expect(plain(booked("buyer").detail)).toBe(
        "samedi 21 novembre à 10 h 30 · « Maison 5 pièces »",
      );
      expect(booked("seller").tone).toBe("success");

      const cancelled = (role: string) =>
        describeNotification(view({ type: "visit.cancelled", data: { ...facts, role } }));
      expect(cancelled("seller").title).toBe("Chloé a annulé sa visite");
      expect(cancelled("buyer").title).toBe("Le vendeur a annulé votre visite");
      expect(cancelled("buyer").tone).toBe("warning");
      expect(
        describeNotification(view({ type: "visit.cancelled", data: { role: "seller" } })),
      ).toMatchObject({ title: "Une visite a été annulée", detail: null });

      const reminder = describeNotification(
        view({ type: "visit.reminder", data: { ...facts, role: "buyer" } }),
      );
      expect(reminder.title).toBe("Rappel de visite");
      expect(plain(reminder.detail)).toBe("samedi 21 novembre à 10 h 30 · « Maison 5 pièces »");
      // A date that is none is left out.
      expect(
        describeNotification(
          view({ type: "visit.reminder", data: { title: "Maison", starts_at: "demain" } }),
        ).detail,
      ).toBe("«\u00A0Maison\u00A0»");

      // The invitation is for a buyer; the others for the party `role` names.
      expect(inFilter(view({ type: "visit.invited" }), "visitsOffers")).toBe(true);
      expect(inFilter(view({ type: "visit.invited" }), "offersVisits")).toBe(false);
      for (const type of ["visit.booked", "visit.cancelled", "visit.reminder"]) {
        expect(inFilter(view({ type }), "visitsOffers")).toBe(true);
        expect(inFilter(view({ type }), "offersVisits")).toBe(true);
        expect(inFilter(view({ type }), "messages")).toBe(false);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("the sale file: documents shared, access requested, never an amount (L3-04)", () => {
    const plain = (value: string | null) => (value ?? "").replace(/[\u00A0\u202F]/g, " ");
    const shared = (data: Record<string, unknown>) =>
      describeNotification(view({ type: "document.shared", link: "/acquereur/documents", data }));
    const facts = {
      entity_id: "p1",
      property_id: "p1",
      title: "Maison 5 pièces",
      city: "Savigny-sur-Orge",
    };
    const three = shared({ ...facts, count: 3 });
    expect(plain(three.title)).toBe("3 documents partagés avec vous");
    expect(plain(three.detail)).toBe("« Maison 5 pièces » · Savigny-sur-Orge");
    expect(three).toMatchObject({ tone: "blue", link: "/acquereur/documents" });
    expect(plain(shared({ ...facts, count: 1 }).title)).toBe("1 document partagé avec vous");
    // The town once when the title carries it; facts that say nothing keep it readable.
    expect(
      plain(shared({ ...facts, title: "Maison 5 pièces · Savigny-sur-Orge", count: 2 }).detail),
    ).toBe("« Maison 5 pièces · Savigny-sur-Orge »");
    expect(shared({ count: "3" })).toMatchObject({
      title: "Des documents sont partagés avec vous",
      detail: null,
    });
    expect(shared({ city: "Massy", count: 0 }).detail).toBe("Massy");

    const requested = (data: Record<string, unknown>) =>
      describeNotification(
        view({
          type: "document.access_requested",
          link: "/vendeur/biens/p1/documents",
          data,
        }),
      );
    const request = requested({
      entity_id: "r1",
      property_id: "p1",
      title: "Maison 5 pièces",
      buyer_first_name: "Chloé",
      financing_status: "document_checked",
    });
    expect(request.title).toBe("Chloé demande l'accès à vos documents");
    expect(plain(request.detail)).toBe("« Maison 5 pièces »");
    expect(request).toMatchObject({ tone: "blue", link: "/vendeur/biens/p1/documents" });
    expect(requested({})).toMatchObject({
      title: "Un acquéreur demande l'accès à vos documents",
      detail: null,
    });
    // Neither an amount nor the status of the financing in the bell.
    for (const item of [three, request]) {
      expect(`${item.title} ${item.detail}`).not.toMatch(/€|financement|justificatif|validé/i);
    }

    // Shared: for a buyer; requested: for a seller.
    expect(inFilter(view({ type: "document.shared" }), "visitsOffers")).toBe(true);
    expect(inFilter(view({ type: "document.shared" }), "offersVisits")).toBe(false);
    expect(inFilter(view({ type: "document.shared" }), "searches")).toBe(false);
    expect(inFilter(view({ type: "document.access_requested" }), "offersVisits")).toBe(true);
    expect(inFilter(view({ type: "document.access_requested" }), "visitsOffers")).toBe(false);
    expect(inFilter(view({ type: "document.access_requested" }), "messages")).toBe(false);
  });

  it("filters of each space (DESIGN.md 10.7)", () => {
    expect(FILTERS.seller).toEqual(["all", "messages", "offersVisits"]);
    expect(FILTERS.buyer).toEqual(["all", "searches", "visitsOffers"]);
    expect(FILTERS.admin).toEqual(["all"]);
    expect(inFilter(view({}), "messages")).toBe(true);
    expect(inFilter(view({ type: "listing.published" }), "messages")).toBe(false);
    expect(inFilter(view({ type: "listing.published" }), "all")).toBe(true);
  });

  it("groups and times, in Paris", () => {
    const now = new Date("2026-10-24T10:00:00Z");
    expect(notificationGroup("2026-10-24T09:48:00Z", now)).toBe("today");
    expect(notificationGroup("2026-10-23T21:59:00Z", now)).toBe("week"); // 23:59 in Paris
    expect(notificationGroup("2026-10-23T22:01:00Z", now)).toBe("today"); // 00:01 in Paris
    expect(notificationGroup("2026-10-18T10:00:00Z", now)).toBe("week");
    expect(notificationGroup("2026-10-17T10:00:00Z", now)).toBe("older");
    expect(formatNotificationTime("2026-10-24T09:48:00Z", now)).toBe("Il y a 12 min");
    expect(formatNotificationTime("2026-10-23T09:00:00Z", now)).toBe("Hier");
    expect(formatNotificationTime("2026-10-20T09:00:00Z", now)).toBe("Mardi");
    expect(formatNotificationTime("2026-10-03T09:00:00Z", now)).toBe("3 oct.");
  });
});

describe("words and links of the bell", () => {
  it("« d'Alice », « de David »", () => {
    expect(t.messageNew.title("Alice")).toBe("Nouveau message d'Alice");
    expect(t.messageNew.title("Émilie")).toBe("Nouveau message d'Émilie");
    expect(t.messageNew.title("Hugo")).toBe("Nouveau message d'Hugo");
    expect(t.messageNew.title("David")).toBe("Nouveau message de David");
    expect(t.messageNew.title("Yann")).toBe("Nouveau message de Yann");
    expect(fr.emails.newMessages.subject("Alice", 3)).toBe("3 nouveaux messages d'Alice");
  });

  it("a date ahead of the clock of the device is « À l'instant »", () => {
    const now = new Date("2026-10-24T10:00:00Z");
    expect(formatNotificationTime("2026-10-24T10:00:40Z", now)).toBe("À l'instant");
  });

  it("a notification leads inside the site only", () => {
    expect(internalLink("/messages/c1")).toBe("/messages/c1");
    expect(internalLink("//hote-tiers.example/x")).toBeNull();
    expect(internalLink("/\\hote-tiers.example")).toBeNull();
    expect(internalLink("https://hote-tiers.example")).toBeNull();
    expect(internalLink(null)).toBeNull();
  });
});

describe("the door of the cron", () => {
  it("only « Bearer <CRON_SECRET> », compared in full; nothing without a secret", () => {
    expect(isCronRequest("Bearer s3cret", "s3cret")).toBe(true);
    expect(isCronRequest("Bearer s3cre", "s3cret")).toBe(false);
    expect(isCronRequest("s3cret", "s3cret")).toBe(false);
    expect(isCronRequest(null, "s3cret")).toBe(false);
    expect(isCronRequest("Bearer ", "")).toBe(false);
    expect(isCronRequest("Bearer anything", undefined)).toBe(false);
  });
});
