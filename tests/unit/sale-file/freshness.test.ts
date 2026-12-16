import { describe, expect, it, vi } from "vitest";
import type { PlannedEmail, QueuedNotification } from "@/core/notifications/batch";
import { buildChecklist, type ChecklistProperty } from "@/leenkey/sale-file/checklist";
import {
  daysBetween,
  lineFreshness,
  parisDay,
  planNotices,
  refreshCount,
  refreshItemOfFacts,
  refreshList,
  refreshText,
  taxNoticeYear,
  validUntil,
  wantedNotices,
  type FreshnessDocument,
  type FreshnessNotice,
  type RefreshItem,
} from "@/leenkey/sale-file/freshness";
import type { DocumentType } from "@/lib/config/documents";

vi.mock("server-only", () => ({}));

// « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
// 2026-12-08): the end of a document, the 30 days of « bientôt », the rules
// of the code (property tax notice, call of charges, minutes of the general
// meetings), the list, the notices told once.

const plain = (value: string | null | undefined) =>
  (value ?? "")
    .replaceAll(String.fromCharCode(0xa0), " ")
    .replaceAll(String.fromCharCode(0x202f), " ");

let ids = 0;
const doc = (date: string | null, title = `Document ${++ids}`): FreshnessDocument => ({
  id: `d${ids}`,
  title,
  createdAt: `2026-01-0${(ids % 9) + 1}T10:00:00Z`,
  documentDate: date,
});

const line = (
  type: DocumentType,
  documents: FreshnessDocument[],
  validityMonths: number | null = null,
  required = true,
) => ({ type, documents, validityMonths, required });

describe("the end of a document", () => {
  it("the day before the same day so many months later", () => {
    expect(validUntil("2016-11-21", 120)).toBe("2026-11-20");
    expect(validUntil("2026-01-01", 6)).toBe("2026-06-30");
    expect(validUntil("2024-02-29", 12)).toBe("2025-02-28");
    expect(validUntil(null, 12)).toBeNull();
    expect(validUntil("2012", 12)).toBeNull();
  });

  it("the day in Paris, whatever the hour in UTC", () => {
    expect(parisDay(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(parisDay(new Date("2026-07-31T21:59:00Z"))).toBe("2026-07-31");
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
  });

  it("« bientôt » within 30 days of its end, « à actualiser » once passed", () => {
    // A DPE of 21 November 2016: valid until 20 November 2026.
    const dpe = line("dpe", [doc("2016-11-21")], 120);
    expect(lineFreshness(dpe, "2026-10-21")).toBeNull(); // 30 days left
    expect(lineFreshness(dpe, "2026-10-22")).toMatchObject({
      state: "soon",
      reason: "validity",
      validUntil: "2026-11-20",
      months: 120,
      date: "2016-11-21",
    });
    expect(lineFreshness(dpe, "2026-11-20")?.state).toBe("soon"); // its last day
    expect(lineFreshness(dpe, "2026-11-21")?.state).toBe("expired");
  });

  it("never « bientôt » for a validity under 3 months: only once passed", () => {
    const pre = line("pre_etat_date", [doc("2026-11-10")], 1);
    expect(lineFreshness(pre, "2026-11-20")).toBeNull();
    expect(lineFreshness(pre, "2026-12-10")?.state).toBe("expired");
    // Termites, 6 months: « bientôt ».
    expect(lineFreshness(line("termites", [doc("2026-06-10")], 6), "2026-12-01")?.state).toBe(
      "soon",
    );
  });

  it("the most recent dated document of the line counts; nothing without a date", () => {
    const both = line("dpe", [doc("2012-01-10"), doc("2025-03-14", "DPE récent")], 120);
    expect(lineFreshness(both, "2026-12-07")).toBeNull();
    expect(lineFreshness(line("dpe", [doc(null)], 120), "2026-12-07")).toBeNull();
    expect(lineFreshness(line("titre_propriete", [doc("1990-01-01")]), "2026-12-07")).toBeNull();
    expect(lineFreshness(line("dpe", [], 120), "2026-12-07")).toBeNull();
    const old = lineFreshness(line("dpe", [doc("2012-01-10", "DPE ancien")], 120), "2026-12-07");
    expect(old?.document?.title).toBe("DPE ancien");
  });
});

describe("the property tax notice", () => {
  it("the notice of year N is expected from 1 October of N", () => {
    expect(taxNoticeYear("2026-09-30")).toBe(2025);
    expect(taxNoticeYear("2026-10-01")).toBe(2026);
    expect(taxNoticeYear("2026-01-15")).toBe(2025);
    expect(taxNoticeYear("2026-12-31")).toBe(2026);
  });

  it("a notice of an earlier year is « à actualiser », « bientôt » in September", () => {
    const tax = line("taxe_fonciere", [doc("2025-08-31", "Avis 2025")]);
    expect(lineFreshness(tax, "2026-08-31")).toBeNull();
    expect(lineFreshness(tax, "2026-09-01")).toMatchObject({
      state: "soon",
      reason: "tax_notice",
      validUntil: "2026-09-30",
      noticeYear: 2026,
    });
    expect(lineFreshness(tax, "2026-09-30")?.state).toBe("soon");
    expect(lineFreshness(tax, "2026-10-01")).toMatchObject({
      state: "expired",
      noticeYear: 2026,
    });
    // Two years late: the notice of this year is asked.
    expect(lineFreshness(tax, "2027-11-02")?.noticeYear).toBe(2027);
    // The notice of this year: current.
    expect(lineFreshness(line("taxe_fonciere", [doc("2026-09-01")]), "2026-10-02")).toBeNull();
  });

  it("a validity the team gives the type wins over the rule of the code", () => {
    const tax = line("taxe_fonciere", [doc("2025-08-31")], 24);
    expect(lineFreshness(tax, "2026-10-01")).toBeNull();
  });
});

describe("the call of charges", () => {
  it("older than 12 months, « à actualiser »", () => {
    const call = line("appel_charges", [doc("2025-03-14")]);
    expect(lineFreshness(call, "2026-02-11")).toBeNull();
    expect(lineFreshness(call, "2026-02-12")).toMatchObject({
      state: "soon",
      reason: "months",
      validUntil: "2026-03-13",
      months: 12,
    });
    expect(lineFreshness(call, "2026-12-07")?.state).toBe("expired");
  });
});

describe("the certificate of maintenance of the boiler (DECISIONS.md 2026-12-13)", () => {
  it("yearly: older than 12 months, « à actualiser »", () => {
    const boiler = line("entretien_chaudiere", [doc("2025-10-02")]);
    expect(lineFreshness(boiler, "2026-08-31")).toBeNull();
    expect(lineFreshness(boiler, "2026-09-02")).toMatchObject({
      state: "soon",
      reason: "months",
      validUntil: "2026-10-01",
      months: 12,
    });
    expect(lineFreshness(boiler, "2026-12-13")?.state).toBe("expired");
  });
});

describe("the minutes of the general meetings", () => {
  it("fewer than 3 filed: incomplete, dated or not", () => {
    expect(lineFreshness(line("pv_ag", [doc(null)]), "2026-12-07")).toMatchObject({
      state: "incomplete",
      reason: "minutes_count",
      filed: 1,
      expected: 3,
      validUntil: null,
    });
    expect(
      lineFreshness(line("pv_ag", [doc("2026-06-01"), doc("2025-06-01")]), "2026-12-07")?.reason,
    ).toBe("minutes_count");
  });

  it("3 filed, the most recent more than 15 months old: incomplete", () => {
    const three = (latest: string) =>
      line("pv_ag", [doc("2023-06-01"), doc("2024-06-01"), doc(latest)]);
    // 2025-06-01 + 15 months: until 2026-08-31.
    expect(lineFreshness(three("2025-06-01"), "2026-08-31")).toBeNull();
    expect(lineFreshness(three("2025-06-01"), "2026-09-01")).toMatchObject({
      state: "incomplete",
      reason: "minutes_age",
      validUntil: "2026-08-31",
      months: 15,
      date: "2025-06-01",
    });
    expect(lineFreshness(three("2026-06-01"), "2026-12-07")).toBeNull();
  });

  it("nothing for a property that is not asked for them", () => {
    expect(lineFreshness(line("pv_ag", [doc(null)], null, false), "2026-12-07")).toBeNull();
  });
});

describe("the list « Documents à actualiser ou à compléter »", () => {
  const flat: ChecklistProperty = {
    type: "appartement",
    rented: false,
    requirements: [
      { type: "dpe", requirement: "required", validityMonths: 120 },
      { type: "termites", requirement: "required", validityMonths: 6 },
      { type: "taxe_fonciere", requirement: "required", validityMonths: null },
      { type: "pv_ag", requirement: "required", validityMonths: null },
      { type: "appel_charges", requirement: "required", validityMonths: null },
    ],
  };
  const filed = (type: DocumentType, date: string | null, title: string) => ({
    id: `${type}-${title}`,
    type,
    title,
    createdAt: "2026-01-01T10:00:00Z",
    documentDate: date,
  });
  const now = new Date("2026-12-07T08:00:00Z");
  const checklist = buildChecklist(
    flat,
    [
      filed("termites", "2026-06-20", "Termites"),
      filed("dpe", "2012-01-10", "DPE ancien"),
      filed("taxe_fonciere", "2025-08-31", "Avis 2025"),
      filed("pv_ag", "2025-03-14", "PV 2025"),
      filed("appel_charges", "2026-10-01", "Appel T4"),
    ],
    [],
    null,
    now,
  );
  const lines = checklist.groups.flatMap((group) => group.lines);
  const items = refreshList(lines);

  it("each line says its freshness, and still counts as filed", () => {
    expect(lines.find((item) => item.type === "dpe")).toMatchObject({
      state: "filed",
      freshness: { state: "expired", validUntil: "2022-01-09" },
    });
    expect(lines.find((item) => item.type === "appel_charges")?.freshness).toBeNull();
  });

  it("what is to do now first, then what is to do soon, in the order of the checklist", () => {
    expect(items.map((item) => [item.type, item.state])).toEqual([
      ["dpe", "expired"],
      ["taxe_fonciere", "expired"],
      ["pv_ag", "incomplete"],
      ["termites", "soon"],
    ]);
    expect(refreshCount(items)).toBe(3);
  });

  it("each in words: why, and the piece to provide", () => {
    const words = (type: DocumentType) => {
      const item = items.find((candidate) => candidate.type === type);
      if (!item) throw new Error(type);
      return refreshText(item);
    };
    expect(plain(words("dpe").why)).toBe(
      "Daté du 10 janvier 2012, valable jusqu'au 9 janvier 2022 (10 ans).",
    );
    expect(plain(words("dpe").piece)).toBe(
      "Pièce à fournir : une version à jour, à demander à votre diagnostiqueur.",
    );
    expect(plain(words("taxe_fonciere").piece)).toBe(
      "Pièce à fournir : l'avis de taxe foncière 2026, dans votre espace particulier sur impots.gouv.fr.",
    );
    expect(plain(words("pv_ag").why)).toBe(
      "1 procès-verbal déposé sur les 3 que demande le notaire.",
    );
    expect(plain(words("pv_ag").piece)).toBe(
      "Pièce à fournir : les procès-verbaux des 3 dernières assemblées générales, à demander à votre syndic.",
    );
    expect(words("termites").state).toBe("À actualiser bientôt");
    // Never « estimation », never « on ».
    const all = items.map((item) => Object.values(refreshText(item)).join(" ")).join(" ");
    expect(all).not.toMatch(/\bon\b|estimation/i);
  });
});

describe("the notices to the seller, told once", () => {
  const item = (partial: Partial<RefreshItem>): RefreshItem => ({
    type: "dpe",
    state: "expired",
    reason: "validity",
    document: { id: "d1", title: "DPE" },
    date: "2012-01-10",
    validUntil: "2022-01-09",
    months: 120,
    noticeYear: null,
    filed: 1,
    expected: null,
    ...partial,
  });

  it("a document expired, a document soon, a file incomplete", () => {
    expect(
      wantedNotices("p1", [
        item({}),
        item({ type: "termites", state: "soon", document: { id: "d2", title: "Termites" } }),
        item({ type: "pv_ag", state: "incomplete", reason: "minutes_count" }),
      ]),
    ).toEqual([
      { propertyId: "p1", documentId: "d1", documentType: "dpe", event: "expired" },
      { propertyId: "p1", documentId: "d2", documentType: "termites", event: "expiring" },
      { propertyId: "p1", documentId: null, documentType: "pv_ag", event: "incomplete" },
    ]);
  });

  it("never twice for the same document and the same event", () => {
    const wanted: FreshnessNotice[] = [
      { propertyId: "p1", documentId: "d1", documentType: "dpe", event: "expired" },
      { propertyId: "p1", documentId: "d1", documentType: "dpe", event: "expired" },
      { propertyId: "p1", documentId: "d2", documentType: "termites", event: "expired" },
    ];
    const sent: FreshnessNotice[] = [
      { propertyId: "p1", documentId: "d2", documentType: "termites", event: "expiring" },
      { propertyId: "p1", documentId: "d1", documentType: "dpe", event: "expired" },
    ];
    const plan = planNotices(wanted, sent);
    // Told soon, now expired: told again for the new event only.
    expect(plan.send).toEqual([wanted[2]]);
    expect(plan.clear).toEqual([]);
  });

  it("a file no longer incomplete is forgotten, to be told again if it becomes so", () => {
    const incomplete: FreshnessNotice = {
      propertyId: "p1",
      documentId: null,
      documentType: "pv_ag",
      event: "incomplete",
    };
    expect(planNotices([incomplete], [incomplete])).toEqual({ send: [], clear: [] });
    expect(planNotices([], [incomplete])).toEqual({ send: [], clear: [incomplete] });
    expect(planNotices([incomplete], [])).toEqual({ send: [incomplete], clear: [] });
    // A document told is never forgotten (removed, it is no longer read).
    const told: FreshnessNotice = {
      ...incomplete,
      documentId: "d1",
      documentType: "dpe",
      event: "expired",
    };
    expect(planNotices([], [told]).clear).toEqual([]);
  });

  it("the facts of a notice read back, checked again", () => {
    expect(
      refreshItemOfFacts({
        document_type: "dpe",
        document_id: "d1",
        document_title: "DPE",
        event: "expiring",
        reason: "validity",
        date: "2016-11-21",
        valid_until: "2026-11-20",
        months: 120,
      }),
    ).toMatchObject({ type: "dpe", state: "soon", validUntil: "2026-11-20", months: 120 });
    expect(
      refreshItemOfFacts({ document_type: "ddtx", event: "expired", reason: "validity" }),
    ).toBeNull();
    expect(
      refreshItemOfFacts({ document_type: "dpe", event: "perime", reason: "validity" }),
    ).toBeNull();
    expect(
      refreshItemOfFacts({
        document_type: "dpe",
        event: "expired",
        reason: "validity",
        date: "hier",
      })?.date,
    ).toBeNull();
  });
});

describe("the daily task: the list of each property from the rows of the base", () => {
  it("as the seller reads it, the rules of the team and of the code", async () => {
    const { refreshByProperty, parisHour } = await import("@/leenkey/sale-file/freshness-notices");
    const row = (
      document_id: string,
      document_type: DocumentType,
      document_date: string | null,
      validity_months: number | null,
      property_id = "p1",
    ) => ({
      property_id,
      property_type: "appartement" as const,
      occupancy: null,
      document_id,
      document_type,
      title: document_id,
      created_at: "2026-01-01T10:00:00Z",
      document_date,
      requirement: "required" as const,
      validity_months,
    });
    const lists = refreshByProperty(
      [
        row("dpe-1", "dpe", "2012-01-10", 120),
        row("pv-1", "pv_ag", null, null),
        row("dpe-2", "dpe", "2025-03-14", 120, "p2"),
      ],
      new Date("2026-12-07T06:20:00Z"),
    );
    expect(lists.get("p1")?.map((item) => [item.type, item.state])).toEqual([
      ["dpe", "expired"],
      ["pv_ag", "incomplete"],
    ]);
    expect(lists.get("p2")).toEqual([]);
    // 07:20 in Paris, summer and winter.
    expect(parisHour(new Date("2026-12-07T06:20:00Z"))).toBe(7);
    expect(parisHour(new Date("2026-07-07T05:20:00Z"))).toBe(7);
    expect(parisHour(new Date("2026-07-07T06:20:00Z"))).toBe(8);
  });
});

describe("the notification and its email", () => {
  const facts = {
    entity_id: "d1",
    property_id: "p1",
    document_id: "d1",
    document_type: "dpe",
    document_title: "DPE 2016",
    event: "expired",
    reason: "validity",
    date: "2016-11-21",
    valid_until: "2026-11-20",
    months: 120,
    title: "Appartement lumineux",
    city: "Savigny-sur-Orge",
  };
  const queued = (id: string, data: Record<string, unknown>): QueuedNotification => ({
    id,
    profileId: "seller-a",
    type: "document.to_refresh",
    data,
    link: "/vendeur/biens/p1/documents",
    groupKey: "document-refresh:p1",
    createdAt: new Date("2026-12-07T06:20:00Z"),
    emailAfter: new Date("2026-12-07T06:20:00Z"),
    readAt: null,
    email: "seller_a@exemple.test",
    firstName: "Alice",
    prefs: {},
    active: true,
    groupLastSentAt: null,
  });
  const planned = (items: QueuedNotification[]): PlannedEmail => ({
    audience: "recipient",
    type: items[0].type,
    groupKey: items[0].groupKey,
    profileId: items[0].profileId,
    email: items[0].email,
    firstName: items[0].firstName,
    items,
    rows: items,
    ids: items.map((entry) => entry.id),
  });

  it("in the panel: the document and its end, or the file to complete", async () => {
    const { describeNotification } = await import("@/leenkey/notifications/catalog");
    const describe = (data: Record<string, unknown>) =>
      describeNotification({
        id: "n1",
        type: "document.to_refresh",
        title: null,
        body: null,
        data,
        link: "/vendeur/biens/p1/documents",
        readAt: null,
        createdAt: "2026-12-07T06:20:00Z",
      });
    expect(describe(facts).title).toBe("Un document de votre dossier est à actualiser");
    expect(plain(describe(facts).detail)).toBe("« DPE 2016 » : valable jusqu'au 20 novembre 2026");
    expect(describe({ ...facts, event: "expiring" }).title).toBe(
      "Un document de votre dossier est à actualiser bientôt",
    );
    expect(describe({ ...facts, event: "incomplete", document_id: null }).title).toBe(
      "Votre dossier de vente est à compléter",
    );
  });

  it("by email: one per property for those found together, always sent", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://leenkey-v2.vercel.app";
    const { emailPolicy, renderNotificationEmail } =
      await import("@/leenkey/notifications/email-catalog");
    expect(emailPolicy("document.to_refresh")).toEqual({
      audience: "recipient",
      throttleMinutes: 60,
    });
    const one = await renderNotificationEmail(planned([queued("n1", facts)]));
    expect(plain(one?.subject)).toBe("Un document de votre dossier est à actualiser");
    const email = await renderNotificationEmail(
      planned([
        queued("n1", facts),
        queued("n2", {
          ...facts,
          document_id: null,
          document_type: "pv_ag",
          document_title: "www.exemple.fr",
          event: "incomplete",
          reason: "minutes_count",
          filed: 1,
          expected: 3,
        }),
        queued("n3", { ...facts, reason: "inconnue" }),
      ]),
    );
    expect(plain(email?.subject)).toBe(
      "2 documents de votre dossier sont à actualiser ou à compléter",
    );
    const text = plain(email?.text);
    expect(text).toContain("Bonjour Alice");
    expect(text).toContain("DPE (« DPE 2016 ») : À actualiser.");
    expect(text).toContain("valable jusqu'au 20 novembre 2026");
    expect(text).toContain("les procès-verbaux des 3 dernières assemblées générales");
    expect(text).not.toContain("www.exemple.fr");
    expect(text).toContain("Appartement lumineux");
  });
});
