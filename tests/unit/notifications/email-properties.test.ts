import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlannedEmail, QueuedNotification } from "@/core/notifications/batch";
import type {
  EmailDatabase,
  EmailProperties,
  EmailPropertyReader,
} from "@/leenkey/notifications/email-catalog";

// DECISIONS.md 2026-12-09, « Description du bien dans les e-mails »: when the
// emails of a run leave, the properties they speak of are read once, and each
// email says its property in one line (« Appartement · 3 pièces · Épinay-sur-
// Orge ») in its key facts; without it, what it said before.

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/core/notifications/email", () => ({ sendEmail: mocks.sendEmail }));

const NOW = new Date("2026-10-24T10:00:00Z");
const env = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SITE_URL = "https://leenkey-v2.vercel.app";
});
afterEach(() => {
  process.env = { ...env };
});

const FLAT = "623efc8b-97d4-4902-ac43-406417498893";
const HOUSE = "0b7d4c1e-5f3a-4b8e-9c2d-1a6e8f4b3c27";
const DELETED = "5a1c2d3e-4f50-4617-8a9b-0c1d2e3f4a5b";
const CONVERSATION = "9e8d7c6b-5a49-4382-9716-a5b4c3d2e1f0";
const SUBSCRIPTION = "11111111-2222-4333-8444-555555555555";

const PROPERTIES = [
  { id: FLAT, type: "appartement", rooms: 3, surface_m2: 68, city: "Épinay-sur-Orge" },
  { id: HOUSE, type: "maison", rooms: 5, surface_m2: 110, city: "Savigny-sur-Orge" },
];

const FLAT_LINE = "Bien : Appartement · 3 pièces · Épinay-sur-Orge";
const HOUSE_LINE = "Bien : Maison · 5 pièces · Savigny-sur-Orge";

/** The text with plain spaces (« 3 pièces », « 338 000 € » carry non-breaking ones). */
const spaced = (value: string | undefined) => (value ?? "").replace(/[\u00A0\u202F]/g, " ");

function queued(overrides: Partial<QueuedNotification> = {}): QueuedNotification {
  return {
    id: "n1",
    profileId: "seller-a",
    type: "message.new",
    data: {},
    link: null,
    groupKey: null,
    createdAt: new Date("2026-10-24T09:50:00Z"),
    emailAfter: new Date("2026-10-24T09:55:00Z"),
    readAt: null,
    email: "seller_a@exemple.test",
    firstName: "Alice",
    prefs: {},
    active: true,
    groupLastSentAt: null,
    ...overrides,
  };
}

function planned(items: QueuedNotification[]): PlannedEmail {
  return {
    audience: "recipient",
    type: items[0].type,
    groupKey: items[0].groupKey,
    profileId: items[0].profileId,
    email: items[0].email,
    firstName: items[0].firstName,
    items,
    rows: items,
    ids: items.map((item) => item.id),
  };
}

const message = queued({
  id: "m1",
  type: "message.new",
  link: `/messages/${CONVERSATION}`,
  groupKey: `conversation:${CONVERSATION}`,
  data: {
    conversation_id: CONVERSATION,
    from: "buyer",
    sender_first_name: "Chloé",
    listing_title: "Maison familiale avec jardin",
    excerpt: "Bonjour, la maison est-elle toujours disponible ?",
    truncated: false,
  },
});

const offer = queued({
  id: "o1",
  type: "offer.received",
  link: "/offres/o1",
  groupKey: "offer:o1",
  data: {
    entity_id: "o1",
    listing_id: "l1",
    property_id: FLAT,
    reference: "LK-2026-00012",
    title: "Bel appartement lumineux avec balcon",
    price_cents: 33_800_000,
    asking_price_cents: 35_000_000,
    financing_status: "document_checked",
    buyer_first_name: "Chloé",
  },
});

const visit = queued({
  id: "v1",
  type: "visit.booked",
  profileId: "buyer-c",
  link: "/visites/v1",
  groupKey: "visit:v1",
  data: {
    visit_id: "v1",
    property_id: FLAT,
    listing_id: "l1",
    title: "Bel appartement lumineux avec balcon",
    city: "Épinay-sur-Orge",
    role: "buyer",
  },
});

const ending = queued({
  id: "e1",
  type: "plan.ending",
  link: `/vendeur/formule?bien=${HOUSE}`,
  groupKey: `plan-ending:${SUBSCRIPTION}`,
  data: {
    entity_id: SUBSCRIPTION,
    plan_name: "Sérénité",
    reference: "LK-0009",
    ends_at: "2026-12-02T10:00:00Z",
  },
});

/** A base that answers the reads of the emails, and counts them. */
function base(
  {
    conversations = [{ id: CONVERSATION, property_id: HOUSE }],
    properties = PROPERTIES,
  }: {
    conversations?: { id: string; property_id: string }[] | "error";
    properties?: typeof PROPERTIES | "error";
  } = {},
  extra: Record<string, unknown> = {},
) {
  const reads: { table: string; ids: string[] }[] = [];
  const from = vi.fn((table: string) => {
    const read = { table, ids: [] as string[] };
    const answer = () => {
      const rows = table === "conversations" ? conversations : properties;
      return rows === "error"
        ? { data: null, error: { code: "57014" } }
        : { data: rows.filter((row) => read.ids.includes(row.id)), error: null };
    };
    const chain = {
      select: () => chain,
      in(_column: string, ids: string[]) {
        read.ids = ids;
        reads.push(read);
        return table === "conversations" ? Promise.resolve(answer()) : chain;
      },
      is: () => Promise.resolve(answer()),
    };
    return chain;
  });
  return { client: { from, ...extra }, reads, from };
}

describe("the property of a notification", () => {
  it("from its facts, per type", async () => {
    const { notificationPropertyId } = await import("@/leenkey/notifications/email-catalog");
    const conversations = new Map([[CONVERSATION, HOUSE]]);
    // property_id: offers, visits, documents, listings.
    expect(notificationPropertyId(offer)).toBe(FLAT);
    expect(notificationPropertyId(visit)).toBe(FLAT);
    for (const type of ["document.shared", "listing.pending", "listing.compliance_requested"]) {
      expect(notificationPropertyId(queued({ type, data: { property_id: HOUSE } }))).toBe(HOUSE);
    }
    // A plan ending: the link of its notification (« ?bien=<id> »).
    expect(notificationPropertyId(ending)).toBe(HOUSE);
    expect(notificationPropertyId({ ...ending, link: "/vendeur/formule?bien=x" })).toBeNull();
    expect(notificationPropertyId({ ...ending, link: null })).toBeNull();
    // A message: its conversation.
    expect(notificationPropertyId(message, conversations)).toBe(HOUSE);
    expect(notificationPropertyId({ ...message, type: "advisor.message" }, conversations)).toBe(
      HOUSE,
    );
    expect(notificationPropertyId(message)).toBeNull();
    // Nothing to read: an account, an id that is not one, entity_id alone.
    expect(notificationPropertyId(queued({ type: "account.created", data: {} }))).toBeNull();
    expect(
      notificationPropertyId(queued({ type: "offer.received", data: { property_id: "p1" } })),
    ).toBeNull();
    expect(
      notificationPropertyId(queued({ type: "offer.received", data: { entity_id: FLAT } })),
    ).toBeNull();
  });
});

describe("readEmailProperties", () => {
  it("reads the properties of a run once: its conversations, then every property", async () => {
    const { readEmailProperties } = await import("@/leenkey/notifications/email-catalog");
    const { client, reads } = base();
    const emails = [planned([message]), planned([offer]), planned([visit]), planned([ending])];
    // @ts-expect-error: a script of answers, not a client.
    const reader: EmailPropertyReader = client;
    const properties = await readEmailProperties(reader, emails);
    expect(reads).toEqual([
      { table: "conversations", ids: [CONVERSATION] },
      { table: "properties", ids: [HOUSE, FLAT] },
    ]);
    expect(spaced(properties.lines.get(FLAT))).toBe("Appartement · 3 pièces · Épinay-sur-Orge");
    expect(spaced(properties.lines.get(HOUSE))).toBe("Maison · 5 pièces · Savigny-sur-Orge");
  });

  it("no conversation to read: one query only", async () => {
    const { readEmailProperties } = await import("@/leenkey/notifications/email-catalog");
    const { client, reads } = base();
    // @ts-expect-error: a script of answers, not a client.
    const reader: EmailPropertyReader = client;
    await readEmailProperties(reader, [planned([offer]), planned([visit])]);
    expect(reads).toEqual([{ table: "properties", ids: [FLAT] }]);
  });

  it("a base that does not answer: no line, never an error", async () => {
    const { readEmailProperties } = await import("@/leenkey/notifications/email-catalog");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const answers of [{ conversations: "error" as const }, { properties: "error" as const }]) {
      // @ts-expect-error: a script of answers, not a client.
      const reader: EmailPropertyReader = base(answers).client;
      const properties = await readEmailProperties(reader, [planned([message]), planned([offer])]);
      expect(properties.lines.size).toBe(0);
    }
    error.mockRestore();
  });
});

describe("the line in the emails", () => {
  async function properties(): Promise<EmailProperties> {
    const { readEmailProperties } = await import("@/leenkey/notifications/email-catalog");
    // @ts-expect-error: a script of answers, not a client.
    const reader: EmailPropertyReader = base().client;
    return readEmailProperties(reader, [
      planned([message]),
      planned([offer]),
      planned([visit]),
      planned([ending]),
    ]);
  }

  it("an offer received: the line, the title of the listing under it", async () => {
    const { renderNotificationEmail } = await import("@/leenkey/notifications/email-catalog");
    const email = await renderNotificationEmail(planned([offer]), undefined, await properties());
    expect(spaced(email?.text)).toContain(`${FLAT_LINE}\n\nBel appartement lumineux avec balcon`);
    // The subject does not change.
    expect(spaced(email?.subject)).toBe("Offre d'achat reçue : 338 000 € · LK-2026-00012");
  });

  it("a visit booked: the line with the town, the address apart", async () => {
    const { renderNotificationEmail } = await import("@/leenkey/notifications/email-catalog");
    const rpc = vi.fn(async () => ({
      data: [
        {
          status: "confirmed",
          starts_at: "2026-11-21T09:30:00Z",
          ends_at: "2026-11-21T10:00:00Z",
          address_line: "12 rue des Lilas",
          postal_code: "91360",
          city: "Épinay-sur-Orge",
        },
      ],
      error: null,
    }));
    // @ts-expect-error: a script of answers, not a client.
    const database: EmailDatabase = { rpc };
    const email = await renderNotificationEmail(planned([visit]), database, await properties());
    const text = spaced(email?.text);
    expect(text).toContain(FLAT_LINE);
    expect(text).toContain("Adresse : 12 rue des Lilas, 91360 Épinay-sur-Orge");
    expect(text.indexOf("Bien :")).toBeLessThan(text.indexOf("Adresse :"));
  });

  it("new messages: the property of the conversation", async () => {
    const { renderNotificationEmail } = await import("@/leenkey/notifications/email-catalog");
    const email = await renderNotificationEmail(planned([message]), undefined, await properties());
    expect(spaced(email?.text)).toContain(HOUSE_LINE);
    expect(email?.subject).toBe("Nouveau message de Chloé");
  });

  it("a plan ending: the line, its reference under it", async () => {
    const { renderNotificationEmail } = await import("@/leenkey/notifications/email-catalog");
    const email = await renderNotificationEmail(planned([ending]), undefined, await properties());
    expect(spaced(email?.text)).toContain(`${HOUSE_LINE}\n\nLK-0009`);
  });

  it("a property deleted, or nothing read: the email as before", async () => {
    const { renderNotificationEmail } = await import("@/leenkey/notifications/email-catalog");
    const gone = { ...offer, data: { ...offer.data, property_id: DELETED } };
    const lines = await properties();
    const deleted = await renderNotificationEmail(planned([gone]), undefined, lines);
    expect(deleted?.text).toContain("Bien\u00A0: Bel appartement lumineux avec balcon");
    expect(deleted?.text).not.toContain("Appartement ·");
    const unread = await renderNotificationEmail(planned([offer]));
    expect(unread?.text).toContain("Bien\u00A0: Bel appartement lumineux avec balcon");
    const messages = await renderNotificationEmail(planned([message]));
    expect(messages?.text).not.toContain("Bien :");
  });
});

describe("sendNotificationEmails", () => {
  const row = (item: QueuedNotification) => ({
    id: item.id,
    profile_id: item.profileId,
    type: item.type,
    data: item.data,
    link: item.link,
    group_key: item.groupKey,
    created_at: "2026-10-24T09:50:00Z",
    email_after: "2026-10-24T09:55:00Z",
    read_at: null,
    email: item.email,
    first_name: item.firstName,
    prefs: { email_messages: true, email_offers: true },
    active: true,
    group_last_sent_at: null,
  });

  it("reads the properties once for every email of the run", async () => {
    const { sendNotificationEmails } = await import("@/leenkey/notifications/send-emails");
    const reads = base();
    const supabase = {
      rpc: vi.fn(async () => ({ data: [row(message), row(offer), row(ending)], error: null })),
      from: (table: string) =>
        table === "notifications"
          ? {
              update: () => {
                let ids: string[] = [];
                const chain = {
                  in(_column: string, values: string[]) {
                    ids = values;
                    return chain;
                  },
                  is: () => chain,
                  eq: () => chain,
                  select: async () => ({ data: ids.map((id) => ({ id })), error: null }),
                };
                return chain;
              },
            }
          : reads.from(table),
    };
    mocks.sendEmail.mockResolvedValue("test");
    // @ts-expect-error: a script of answers, not a client.
    const summary = await sendNotificationEmails(supabase, NOW, { paceMs: 0 });
    expect(summary.sent).toBe(3);
    expect(reads.reads.map((read) => read.table)).toEqual(["conversations", "properties"]);
    const texts = mocks.sendEmail.mock.calls.map(([email]) => spaced(email.text));
    expect(texts.filter((text) => text.includes(HOUSE_LINE))).toHaveLength(2);
    expect(texts.filter((text) => text.includes(FLAT_LINE))).toHaveLength(1);
  });
});
