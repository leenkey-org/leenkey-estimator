import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDataView,
  enumLabel,
  EXPORT_KEYS,
  formatExportAmount,
  formatExportDate,
  formatExportMoment,
} from "@/leenkey/account/data-view";
import { frListingStatus } from "@/lib/i18n/sections/listingStatus";

// « Mes données » (DECISIONS.md 2026-12-10): every key of account_export
// has its place on the page; dates, amounts and labels as the site shows them.

const MIGRATIONS = join(process.cwd(), "supabase", "migrations");

/** The keys of the latest definition of public.account_export. */
function exportKeys(): string[] {
  const latest = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(join(MIGRATIONS, name), "utf8"))
    .filter((sql) => sql.includes("function public.account_export"))
    .at(-1);
  if (!latest) throw new Error("no account_export in the migrations");
  const start = latest.lastIndexOf("function public.account_export");
  const body = latest.slice(start, latest.indexOf("$$;", start));
  return [...body.matchAll(/^\s*'([a-z_]+)', \(/gm)].map((match) => match[1]);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe("keys of the export", () => {
  it("reads the keys of the latest account_export", () => {
    const keys = exportKeys();
    expect(keys.length).toBeGreaterThan(30);
    expect(keys).toContain("leases");
  });

  it("gives every key of account_export a section", () => {
    const unmapped = exportKeys().filter((key) => !Object.hasOwn(EXPORT_KEYS, key));
    expect(unmapped).toEqual([]);
  });

  it("maps no key account_export does not return (but « account », added by the page)", () => {
    const keys = new Set([...exportKeys(), "account"]);
    expect(Object.keys(EXPORT_KEYS).filter((key) => !keys.has(key))).toEqual([]);
  });
});

describe("formats", () => {
  it("shows a date in Paris, with its year and hour", () => {
    expect(formatExportDate("2026-03-12T13:05:00Z")).toBe("12 mars 2026 à 14 h 05");
    expect(formatExportDate("2026-07-01T08:00:00Z")).toBe("1 juillet 2026 à 10 h");
  });

  it("writes the moment of the lead as « 10 décembre 2026 à 14h05 »", () => {
    expect(formatExportMoment(new Date("2026-12-10T13:05:00Z"))).toBe("10 décembre 2026 à 14h05");
  });

  it("shows an amount in cents in euros", () => {
    expect(formatExportAmount(99_000)).toBe("990 €");
    expect(formatExportAmount(89_150)).toBe("891,50 €");
  });

  it("uses the label of the site, or the value when there is none", () => {
    expect(enumLabel(frListingStatus, "published")).toBe("En ligne");
    expect(enumLabel(frListingStatus, "archived")).toBe("archived");
    expect(enumLabel(frListingStatus, "toString")).toBe("toString");
  });
});

describe("the view", () => {
  const me = "5eed0000-0000-4000-8000-00000000000a";
  const property = "5eed1000-0000-4000-8000-000000000001";
  const conversation = "5eed2000-0000-4000-8000-000000000001";
  const view = buildDataView({
    account: { email: "seller_a@test.leenkey.fr", created_at: "2026-10-01T10:00:00Z" },
    profile: { id: me, first_name: "Alice", last_name: "Martin", roles: ["seller", "buyer"] },
    properties: [
      { id: property, owner_id: me, type: "appartement", city: "Savigny-sur-Orge", surface_m2: 68 },
    ],
    listings: [
      {
        id: "5eed3000-0000-4000-8000-000000000001",
        property_id: property,
        title: "Appartement 3 pièces avec balcon, proche gare",
        status: "published",
        price_cents: 23_900_000,
        storage_path: "photos/x.webp",
      },
    ],
    photos: [
      { id: "p1", property_id: property, caption: "Séjour", storage_path: "a/b.webp" },
      { id: "p2", property_id: property, caption: null, storage_path: "a/c.webp" },
    ],
    conversations: [
      {
        id: conversation,
        kind: "listing",
        seller_id: me,
        buyer_id: "other",
        property_id: property,
      },
    ],
    messages: [
      {
        conversation_id: conversation,
        sender_id: me,
        body: "Bonjour",
        created_at: "2026-11-02T09:00:00Z",
      },
      {
        conversation_id: conversation,
        sender_id: "other",
        body: "Merci",
        created_at: "2026-11-02T10:00:00Z",
      },
    ],
    alerts: [],
    leases: [],
    brand_new_key: [{ id: property, label: "Quelque chose", created_at: "2026-11-02T10:00:00Z" }],
  });
  const text = JSON.stringify(view);

  it("groups what holds something, in the order of the page", () => {
    expect(view.groups.map((group) => group.title)).toEqual([
      "Identité et compte",
      "Vente",
      "Échanges",
      "Technique",
    ]);
  });

  it("names the property by the title of its listing, with French labels", () => {
    expect(text).toContain("Appartement 3 pièces avec balcon, proche gare");
    expect(text).toContain("En ligne");
    expect(text).toContain("239 000 €");
    expect(text).toContain("Je vends, J'achète");
  });

  it("counts, and puts the empty categories on one line", () => {
    const sale = view.groups.find((group) => group.id === "sale");
    expect(sale?.categories.find((c) => c.key === "photos")?.count).toBe("2 photos");
    expect(view.empty).toContain("alertes");
    expect(view.empty).toContain("baux");
    expect(view.empty).not.toContain("messages");
  });

  it("tells who wrote each message", () => {
    const thread = view.groups
      .find((group) => group.id === "exchanges")
      ?.categories.find((c) => c.key === "conversations")?.threads[0];
    expect(thread?.entries.map((entry) => entry.heading)).toEqual(["Vous", "L'acquéreur"]);
  });

  it("shows a key unknown to the page, never an id nor a path", () => {
    expect(text).toContain("Quelque chose");
    expect(text).not.toMatch(UUID);
    expect(text).not.toContain(".webp");
  });
});
