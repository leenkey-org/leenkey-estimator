import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/cron/send-push/route";
import type { NotificationView } from "@/core/notifications/types";
import { NOTIFICATION_TYPES } from "@/leenkey/notifications/catalog";
import { isTeamNotification, pushPayload } from "@/leenkey/notifications/push";
import { sendNotificationPush } from "@/leenkey/notifications/send-push";

vi.mock("server-only", () => ({}));
const sendPush = vi.hoisted(() => vi.fn());
const expo = vi.hoisted(() => ({ send: vi.fn(), receipts: vi.fn() }));
vi.mock("@/core/notifications/push", () => ({ sendPush }));
vi.mock("@/core/notifications/expo-push", () => ({
  sendExpoPushes: expo.send,
  expoReceipts: expo.receipts,
}));

// APP-01: what the lock screen shows of a notification. The title of the
// bell, from its type; never the content of a message, an amount, an address
// or the title of a listing; the link inside the site only.

const view = (overrides: Partial<NotificationView>): NotificationView => ({
  id: "n1",
  type: "message.new",
  title: null,
  body: null,
  data: {},
  link: null,
  createdAt: "2026-11-29T10:00:00Z",
  readAt: null,
  ...overrides,
});

describe("pushPayload", () => {
  it("a message: the first name of its sender, never its content", () => {
    const payload = pushPayload(
      view({
        type: "message.new",
        data: {
          sender_first_name: "Chloé",
          excerpt: "Mon numéro est le 06 12 34 56 78, au 12 rue de la Gare",
          listing_title: "Appartement 3 pièces · Savigny-sur-Orge",
        },
        link: "/messages/c1",
      }),
    );
    expect(payload).toEqual({ title: "Nouveau message de Chloé", data: { link: "/messages/c1" } });
    const text = JSON.stringify(payload);
    expect(text).not.toContain("06 12");
    expect(text).not.toContain("rue de la Gare");
    expect(text).not.toContain("Savigny");
  });

  it("an offer: who and what, never its amount nor the listing", () => {
    const payload = pushPayload(
      view({
        type: "offer.received",
        data: {
          buyer_first_name: "David",
          price_cents: 35000000,
          title: "Maison · 3 allée des Tilleuls",
        },
        link: "/vendeur/offres/o1",
      }),
    );
    expect(payload?.title).toBe("David vous a fait une offre d'achat");
    const text = JSON.stringify(payload);
    expect(text).not.toMatch(/350|€/);
    expect(text).not.toContain("Tilleuls");
  });

  it("a visit: never its date nor its address", () => {
    const payload = pushPayload(
      view({
        type: "visit.booked",
        data: {
          role: "seller",
          buyer_first_name: "Chloé",
          starts_at: "2026-12-05T09:30:00Z",
          title: "12 rue de la Gare",
          address: "12 rue de la Gare, 91600 Savigny-sur-Orge",
        },
        link: "/vendeur/visites",
      }),
    );
    expect(payload).not.toBeNull();
    const text = JSON.stringify(payload);
    expect(text).not.toContain("rue de la Gare");
    expect(text).not.toContain("91600");
  });

  it("the wording of the type, not a title written with the row", () => {
    const payload = pushPayload(
      view({
        type: "step.advanced",
        title: "Texte libre 12 rue de la Gare",
        body: "Détail",
        data: {},
      }),
    );
    expect(payload?.title).toBe("Votre vente passe à l'étape suivante");
    expect(pushPayload(view({ type: "inconnu", title: "Texte libre" }))?.title).toBe(
      "Nouvelle notification",
    );
  });

  it("a link inside the site only", () => {
    expect(pushPayload(view({ link: "https://example.com/x" }))?.data).toEqual({});
    expect(pushPayload(view({ link: "//example.com/x" }))?.data).toEqual({});
    expect(pushPayload(view({ link: "/acquereur" }))?.data).toEqual({ link: "/acquereur" });
  });

  it("the notifications of the team are not pushed", () => {
    expect(pushPayload(view({ type: "listing.pending", link: "/admin/annonces/l1" }))).toBeNull();
    expect(pushPayload(view({ type: "listing.revised", link: "/admin/annonces/l1" }))).toBeNull();
    expect(isTeamNotification("case.created", null)).toBe(true);
    expect(isTeamNotification("anything", "/admin/dossiers/c1")).toBe(true);
    expect(isTeamNotification("message.new", "/messages/c1")).toBe(false);
    expect(isTeamNotification("message.new", "/administration")).toBe(false);
  });

  it("every type of the catalog gives a title without digits of an amount", () => {
    for (const type of NOTIFICATION_TYPES) {
      const payload = pushPayload(
        view({
          type,
          data: {
            price_cents: 35000000,
            amount_cents: 99000,
            excerpt: "secret",
            title: "Titre de l'annonce",
            address: "12 rue de la Gare",
            first_name: "Alice",
            buyer_first_name: "David",
            seller_first_name: "Bruno",
            sender_first_name: "Chloé",
          },
          link: "/acquereur",
        }),
      );
      if (!payload) continue;
      expect(payload.title, type).not.toMatch(/\d{3}|€|secret|rue de la Gare|Titre de l'annonce/);
    }
  });
});

describe("/api/cron/send-push", () => {
  const call = (authorization: string | null, body: unknown) =>
    new NextRequest("https://leenkey.fr/api/cron/send-push", {
      method: "POST",
      headers: authorization ? { authorization } : {},
      body: JSON.stringify(body),
    });

  it("CRON_SECRET required, then the id of a notification", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-for-tests");
    expect((await POST(call(null, {}))).status).toBe(401);
    expect((await POST(call("Bearer wrong", {}))).status).toBe(401);
    expect(
      (await POST(call("Bearer cron-secret-for-tests", { notification_id: "x" }))).status,
    ).toBe(400);
    vi.unstubAllEnvs();
  });
});

describe("sendNotificationPush", () => {
  type Rows = Record<string, unknown>[];

  /** A minimal client: the claim answers `claimed`, the reads their rows. */
  function client(claimed: Rows, devices: Rows, profile: Record<string, unknown> | null = {}) {
    const updates: { table: string; values: unknown; ids?: unknown }[] = [];
    const from = (table: string) => {
      const query = {
        update(values: unknown) {
          updates.push({ table, values });
          return query;
        },
        select() {
          return query;
        },
        eq() {
          return query;
        },
        is() {
          return query;
        },
        in(_column: string, ids: unknown) {
          updates[updates.length - 1].ids = ids;
          return Promise.resolve({ error: null });
        },
        maybeSingle() {
          return Promise.resolve({ data: profile, error: null });
        },
        then(resolve: (value: unknown) => void) {
          resolve({ data: table === "notifications" ? claimed : devices, error: null });
        },
      };
      return query;
    };
    return { client: { from }, updates };
  }

  const row = {
    id: "n1",
    profile_id: "p1",
    type: "message.new",
    title: null,
    body: null,
    data: { sender_first_name: "Chloé", excerpt: "Bonjour" },
    link: "/messages/c1",
    created_at: "2026-11-29T10:00:00Z",
    read_at: null,
  };
  const now = new Date("2026-11-29T10:00:05Z");

  it("sends to each active device and disables the tokens Firebase refuses", async () => {
    sendPush.mockReset();
    sendPush.mockResolvedValueOnce("sent").mockResolvedValueOnce("invalid_token");
    const { client: supabase, updates } = client(
      [row],
      [
        { id: "d1", token: "token-one-0123456789" },
        { id: "d2", token: "token-two-0123456789" },
      ],
    );
    // @ts-expect-error: only the methods used are given.
    const summary = await sendNotificationPush(supabase, "n1", now);
    expect(summary).toEqual({ sent: 1, failed: 0, disabled: 1 });
    expect(sendPush).toHaveBeenCalledWith({
      token: "token-one-0123456789",
      title: "Nouveau message de Chloé",
      data: { link: "/messages/c1" },
    });
    expect(updates.find((update) => update.table === "push_devices")?.ids).toEqual(["d2"]);
  });

  // DECISIONS.md 2026-12-25: the phones of the Expo shell (tokens stored
  // « expo:… ») go through the Expo Push Service in one request; the others
  // keep the Firebase path.
  it("the phones of the Expo shell go to Expo, the other tokens to Firebase", async () => {
    sendPush.mockReset();
    expo.send.mockReset();
    expo.receipts.mockReset();
    sendPush.mockResolvedValueOnce("sent");
    expo.send.mockResolvedValueOnce([
      { delivery: "sent", ticketId: "t1" },
      { delivery: "invalid_token", ticketId: null },
      { delivery: "sent", ticketId: "t3" },
      { delivery: "failed", ticketId: null },
    ]);
    // What Apple or Google answered: one phone is gone, one receipt is not ready.
    expo.receipts.mockResolvedValueOnce(new Map([["t3", "invalid_token"]]));
    const { client: supabase, updates } = client(
      [row],
      [
        { id: "d1", token: "expo:abcdefghijklmnopqrstu1" },
        { id: "d2", token: "expo:abcdefghijklmnopqrstu2" },
        { id: "d3", token: "token-fcm-0123456789" },
        { id: "d4", token: "expo-alt:abcdefghijklmnopqrstu4" },
        { id: "d5", token: "expo:abcdefghijklmnopqrstu5" },
      ],
    );
    // @ts-expect-error: only the methods used are given.
    const summary = await sendNotificationPush(supabase, "n1", now, 0);
    expect(summary).toEqual({ sent: 2, failed: 1, disabled: 2 });
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(sendPush).toHaveBeenCalledWith({
      token: "token-fcm-0123456789",
      title: "Nouveau message de Chloé",
      data: { link: "/messages/c1" },
    });
    expect(expo.send).toHaveBeenCalledTimes(1);
    const sent = expo.send.mock.calls[0][0];
    expect(sent.map((message: { token: string }) => message.token)).toEqual([
      "expo:abcdefghijklmnopqrstu1",
      "expo:abcdefghijklmnopqrstu2",
      "expo-alt:abcdefghijklmnopqrstu4",
      "expo:abcdefghijklmnopqrstu5",
    ]);
    // The title of the bell and the link, never the text of the message.
    for (const message of sent) {
      expect(message).toMatchObject({
        title: "Nouveau message de Chloé",
        data: { link: "/messages/c1" },
      });
      expect(JSON.stringify(message)).not.toContain("Bonjour");
      expect(message).not.toHaveProperty("body");
    }
    // Only the tickets Expo accepted have a receipt to read.
    expect(expo.receipts).toHaveBeenCalledWith(["t1", "t3"]);
    expect(updates.find((update) => update.table === "push_devices")?.ids).toEqual(["d2", "d4"]);
  });

  it("no ticket to read (mocked, or all refused): the receipts are not asked", async () => {
    sendPush.mockReset();
    expo.send.mockReset();
    expo.receipts.mockReset();
    expo.send.mockResolvedValueOnce([{ delivery: "sent", ticketId: null }]);
    const { client: supabase } = client(
      [row],
      [{ id: "d1", token: "expo:abcdefghijklmnopqrstu1" }],
    );
    // @ts-expect-error: only the methods used are given.
    expect(await sendNotificationPush(supabase, "n1", now, 0)).toEqual({
      sent: 1,
      failed: 0,
      disabled: 0,
    });
    expect(expo.receipts).not.toHaveBeenCalled();
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("claimed already (another call), too old, of the team, account closed: nothing", async () => {
    sendPush.mockReset();
    // @ts-expect-error: only the methods used are given.
    expect((await sendNotificationPush(client([], []).client, "n1", now)).skipped).toBe("claimed");
    const old = { ...row, created_at: "2026-11-29T08:00:00Z" };
    // @ts-expect-error: only the methods used are given.
    expect((await sendNotificationPush(client([old], []).client, "n1", now)).skipped).toBe("old");
    const team = { ...row, type: "listing.pending", link: "/admin/annonces/l1" };
    // @ts-expect-error: only the methods used are given.
    expect((await sendNotificationPush(client([team], []).client, "n1", now)).skipped).toBe("team");
    const closed = client([row], [{ id: "d1", token: "t" }], {
      deleted_at: "2026-11-01T00:00:00Z",
    });
    // @ts-expect-error: only the methods used are given.
    expect((await sendNotificationPush(closed.client, "n1", now)).skipped).toBe("inactive");
    // @ts-expect-error: only the methods used are given.
    expect((await sendNotificationPush(client([row], []).client, "n1", now)).skipped).toBe(
      "no_device",
    );
    expect(sendPush).not.toHaveBeenCalled();
  });
});
