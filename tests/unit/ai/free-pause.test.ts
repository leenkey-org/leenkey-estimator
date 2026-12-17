import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";

// The free assistant paused before the cap of Anthropic (Younes,
// DECISIONS.md 2026-12-13): at 85 $ estimated in the month, the
// conversation assistant pauses for the visitors of the site and the
// accounts without a paid property, until the 1st of the next month or the
// team lifting it. Who is paused, the threshold, the task that trips it
// (once, one email), the request paths that refuse a turn without counting
// it, and the texts. What a client may read and call is decided in SQL:
// supabase/tests/rls_ai_free_pause.sql.

const mocks = vi.hoisted(() => ({
  rpc: [] as string[],
  args: [] as unknown[],
  paid: [] as { property_id: string; used: number }[],
  paused: false,
  pausedError: false,
  emails: [] as { to: unknown; subject: string; idempotencyKey?: string }[],
  delivery: "test" as "sent" | "test" | "logged" | "failed",
}));

vi.mock("server-only", () => ({}));
vi.mock("@/core/ai/client", async (original) => ({
  ...(await original<typeof import("@/core/ai/client")>()),
  isAiConfigured: () => true,
  isAiMock: () => true,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => fakeSession(),
}));
vi.mock("@/core/notifications/email", () => ({
  sendEmail: async (email: { to: unknown; subject: string; idempotencyKey?: string }) => {
    mocks.emails.push({
      to: email.to,
      subject: email.subject,
      idempotencyKey: email.idempotencyKey,
    });
    return mocks.delivery;
  },
}));

/** The client of a person or of a visitor: the breaker, the limit of the day, the rest unavailable. */
function fakeSession() {
  return {
    rpc: async (name: string, args?: unknown) => {
      mocks.rpc.push(name);
      if (name === "ai_free_paused") {
        return mocks.pausedError
          ? { data: null, error: { code: "PGRST000" } }
          : { data: mocks.paused, error: null };
      }
      if (name === "ai_quota_consume") {
        mocks.args.push(args);
        return { data: [{ allowed: true }], error: null };
      }
      if (name === "ai_paid_property_quotas") return { data: mocks.paid, error: null };
      return { data: null, error: { code: "42883" } };
    },
    from: () => {
      throw new Error("not read by these tests");
    },
  };
}

const { AI_MONTHLY_BUDGET, freePauseDue, pausedByBreaker } = await import("@/core/ai/budget");
const { checkAiBudget } = await import("@/leenkey/admin/assistant/budget-alerts");
const { consumeQuota, counterFor } = await import("@/leenkey/ai/assistant");
const { prepareVisitorTurn } = await import("@/leenkey/ai/visitor");
const { frAssistant } = await import("@/lib/i18n/sections/assistant");
const { frVisitorAssistant } = await import("@/lib/i18n/sections/visitorAssistant");
const { frEmails } = await import("@/lib/i18n/sections/emails");
const { frAdminAssistant } = await import("@/lib/i18n/sections/adminAssistant");

beforeEach(() => {
  mocks.rpc = [];
  mocks.args = [];
  mocks.paid = [];
  mocks.paused = false;
  mocks.pausedError = false;
  mocks.emails = [];
  mocks.delivery = "test";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const PAUSED =
  "L'assistant est momentanément indisponible. Il revient le 1er du mois prochain, ou plus tôt si nous le rétablissons.";

describe("the breaker: when, and whom", () => {
  it("trips at 85 $ estimated, below the cap of 100 $", () => {
    expect(AI_MONTHLY_BUDGET.freePauseUsd).toBe(85);
    expect(AI_MONTHLY_BUDGET.freePauseUsd).toBeLessThan(AI_MONTHLY_BUDGET.capUsd);
    expect(freePauseDue(84.99)).toBe(false);
    expect(freePauseDue(85)).toBe(true);
    expect(freePauseDue(120)).toBe(true);
  });

  it("pauses the free usage only: visitors and messages on the count of the account", () => {
    // A visitor of the site has no role.
    expect(pausedByBreaker([], { onPaidProperty: false })).toBe(true);
    expect(pausedByBreaker(["buyer"], { onPaidProperty: false })).toBe(true);
    expect(pausedByBreaker(["seller"], { onPaidProperty: false })).toBe(true);
    expect(pausedByBreaker(["seller", "buyer"], { onPaidProperty: false })).toBe(true);
    // A message on a property under a paid plan: never paused (DECISIONS.md 2026-12-17).
    expect(pausedByBreaker(["seller"], { onPaidProperty: true })).toBe(false);
    expect(pausedByBreaker(["seller", "buyer"], { onPaidProperty: true })).toBe(false);
    // The team, never.
    expect(pausedByBreaker(["admin"], { onPaidProperty: false })).toBe(false);
  });
});

describe("the request path", () => {
  const profile = (roles: string[]) => ({ id: "p1", firstName: "Anne", roles });
  const session = () => fakeSession() as unknown as Parameters<typeof consumeQuota>[0];
  const paidProperty = {
    kind: "property",
    propertyId: "0f0e0d0c-0000-4000-a000-000000000001",
  } as const;

  it("a free account is refused while paused, its message not counted", async () => {
    mocks.paused = true;
    expect(await consumeQuota(session(), profile(["seller"]))).toEqual({
      ok: false,
      error: "paused",
    });
    expect(mocks.rpc).toEqual(["ai_free_paused"]);
  });

  it("a free account answers when nothing is paused", async () => {
    expect(await consumeQuota(session(), profile(["buyer"]))).toEqual({ ok: true });
    expect(mocks.rpc).toEqual(["ai_free_paused", "ai_quota_consume"]);
  });

  it("a message on a paid property and the team are never asked about the breaker", async () => {
    mocks.paused = true;
    expect(await consumeQuota(session(), profile(["seller", "buyer"]), paidProperty)).toEqual({
      ok: true,
    });
    expect(await consumeQuota(session(), profile(["admin"]))).toEqual({ ok: true });
    expect(mocks.rpc).toEqual(["ai_quota_consume", "ai_quota_consume"]);
  });

  it("a message on a paid property: its own count of 100, given to the database", async () => {
    await consumeQuota(session(), profile(["seller"]), paidProperty);
    await consumeQuota(session(), profile(["seller", "buyer"]));
    expect(mocks.args).toEqual([
      { p_limit: 100, p_property: paidProperty.propertyId },
      { p_limit: 20 },
    ]);
  });

  it("the count of a message: the paid properties read with the session of the person", async () => {
    const [p1, p2] = [
      "0f0e0d0c-0000-4000-a000-000000000001",
      "0f0e0d0c-0000-4000-a000-000000000002",
    ];
    const seller = profile(["seller"]);
    expect(await counterFor(session(), seller, { context: "seller", about: null })).toEqual({
      kind: "account",
    });
    mocks.paid = [{ property_id: p1, used: 3 }];
    expect(await counterFor(session(), seller, { context: "seller", about: null })).toEqual({
      kind: "property",
      propertyId: p1,
    });
    mocks.paid.push({ property_id: p2, used: 0 });
    expect(await counterFor(session(), seller, { context: "seller", about: null })).toBe("choose");
    expect(
      await counterFor(session(), seller, { context: "seller", about: null, chosen: p2 }),
    ).toEqual({ kind: "property", propertyId: p2 });
    // A buyer and the team: the account, nothing read.
    mocks.rpc = [];
    expect(
      await counterFor(session(), profile(["seller", "buyer"]), { context: "buyer", about: null }),
    ).toEqual({ kind: "account" });
    expect(
      await counterFor(session(), profile(["admin"]), { context: "seller", about: p1 }),
    ).toEqual({ kind: "account" });
    expect(mocks.rpc).toEqual([]);
  });

  it("a base that does not answer pauses nothing (the cap of Anthropic stays the last limit)", async () => {
    mocks.pausedError = true;
    expect(await consumeQuota(session(), profile(["seller"]))).toEqual({ ok: true });
  });

  it("a visitor of the site is refused while paused, the question not counted", async () => {
    mocks.paused = true;
    const turn = await prepareVisitorTurn(
      "server-key",
      { visitorKey: "v".repeat(64), ipKey: "i".repeat(64) },
      { message: "Comment fonctionne Leenkey ?" },
    );
    expect(turn).toEqual({ ok: false, error: "paused" });
    expect(mocks.rpc).toEqual(["ai_free_paused"]);
  });
});

describe("the texts", () => {
  it("the message to the person, in the voice « nous »", () => {
    expect(frAssistant.errors.paused).toBe(PAUSED);
    expect(frVisitorAssistant.errors.paused).toBe(PAUSED);
  });

  it("the email to the team and the back office", () => {
    expect(frEmails.aiFreePause.subject("85 $")).toBe("Assistant gratuit en pause : 85 $ atteints");
    expect(frAdminAssistant.usage.month.pause.lift).toBe("Rétablir pour ce mois");
  });
});

describe("the task trips the breaker", () => {
  type Pause = { id: string; month: string; notified_at: string | null; lifted_at: string | null };

  /** The service client of the task: the tokens of the month, the alerts kept, the pause, the team. */
  function budgetAdmin(usage: unknown[], pauses: Pause[] = []) {
    const alerts: { id: string; threshold_usd: number }[] = [];
    const writes: string[] = [];
    const chain = (result: () => unknown) => {
      const self: Record<string, unknown> = {};
      for (const method of ["is", "lt", "eq"]) self[method] = () => self;
      self.maybeSingle = async () => result();
      self.then = (resolve: (value: unknown) => void) => resolve(result());
      return self;
    };
    const client = {
      rpc: async (name: string) => {
        if (name === "ai_month_usage") return { data: usage, error: null };
        if (name === "team_email_addresses") return { data: ["cedric@leenkey.fr"], error: null };
        return { data: null, error: { code: "42883" } };
      },
      from: (table: string) =>
        table === "ai_free_pauses"
          ? {
              upsert: (row: { month: string }) => ({
                select: async () => {
                  if (pauses.some((pause) => pause.month === row.month)) {
                    return { data: [], error: null };
                  }
                  pauses.push({
                    id: "pause",
                    month: row.month,
                    notified_at: null,
                    lifted_at: null,
                  });
                  writes.push("pause");
                  return { data: [{ id: "pause" }], error: null };
                },
              }),
              select: () => chain(() => ({ data: pauses[0] ?? null, error: null })),
              update: (values: { notified_at: string }) => {
                writes.push("notified");
                if (pauses[0]) pauses[0].notified_at = values.notified_at;
                return chain(() => ({ error: null }));
              },
            }
          : {
              delete: () => chain(() => ({ error: null })),
              select: () =>
                chain(() => ({
                  data: alerts.map((row) => ({ threshold_usd: row.threshold_usd })),
                  error: null,
                })),
              upsert: (row: { threshold_usd: number }) => ({
                select: async () => {
                  const id = `n${row.threshold_usd}`;
                  alerts.push({ id, threshold_usd: row.threshold_usd });
                  return { data: [{ id }], error: null };
                },
              }),
              update: () => chain(() => ({ error: null })),
            },
    };
    return { client: client as unknown as SupabaseClient<Database>, writes, pauses };
  }

  // 1 M tokens read and 1 M written by Opus: 4 + 20 = 24 $.
  const opus = (millions: number) => ({
    model: "claude-opus-5-5",
    answers: 10,
    input_tokens: millions * 1_000_000,
    output_tokens: millions * 1_000_000,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
  });
  const now = new Date("2026-12-20T10:47:00Z");

  it("below 85 $: nothing paused, the table not touched", async () => {
    const admin = budgetAdmin([opus(3)]);
    const run = await checkAiBudget(admin.client, now);
    expect(run).toMatchObject({ estimateUsd: 72, paused: false, pauseEmailed: false });
    expect(admin.writes).toEqual([]);
  });

  it("at 85 $: paused for the month, the team told once; the next hour nothing again", async () => {
    // 3.6 M read and written: 14.4 + 72 = 86.40 $.
    const admin = budgetAdmin([opus(3.6)]);
    const run = await checkAiBudget(admin.client, now);
    expect(run).toMatchObject({ estimateUsd: 86.4, paused: true, pauseEmailed: true });
    expect(admin.writes).toEqual(["pause", "notified"]);
    const pause = mocks.emails.find((email) => email.idempotencyKey === "ai-free-pause-2026-12-01");
    expect(pause).toEqual({
      to: ["cedric@leenkey.fr"],
      subject: "Assistant gratuit en pause : 85 $ atteints",
      idempotencyKey: "ai-free-pause-2026-12-01",
    });
    const count = mocks.emails.length;
    const again = await checkAiBudget(admin.client, now);
    expect(again).toMatchObject({ paused: true, pauseEmailed: false });
    expect(mocks.emails).toHaveLength(count);
  });

  it("an email that does not leave is tried again at the next run", async () => {
    mocks.delivery = "failed";
    const admin = budgetAdmin([opus(3.6)]);
    expect(await checkAiBudget(admin.client, now)).toMatchObject({
      paused: true,
      pauseEmailed: false,
    });
    expect(admin.pauses[0]?.notified_at).toBeNull();
    mocks.delivery = "test";
    expect(await checkAiBudget(admin.client, now)).toMatchObject({ pauseEmailed: true });
  });

  it("lifted by the team: not paused again this month, no email", async () => {
    const admin = budgetAdmin(
      [opus(4)],
      [
        {
          id: "pause",
          month: "2026-12-01",
          notified_at: "2026-12-18T10:47:00Z",
          lifted_at: "2026-12-18T11:00:00Z",
        },
      ],
    );
    const run = await checkAiBudget(admin.client, now);
    expect(run).toMatchObject({ paused: false, pauseEmailed: false });
    expect(mocks.emails.some((email) => email.idempotencyKey?.startsWith("ai-free-pause"))).toBe(
      false,
    );
  });
});
