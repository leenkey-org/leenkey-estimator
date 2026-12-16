import type Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentAnalysis } from "@/lib/validations/document-analysis";
import type { Database } from "@/types/database";
import { diagnosticPage, textPdf } from "../sale-file/pdf-fixture";

// « IA par formule, quotas, budget » (Cédric et Younes, DECISIONS.md
// 2026-12-10). The quick read of a document of a property without
// `ai_extended` (what it asks the cheapest model, what it keeps: its type,
// its date, its validity, its quality), the level decided by the queue, what
// the seller sees of it and the example of a full analysis, the assistant of
// a buyer that may not read the documents of a property, the price of the
// models and the alerts of the monthly budget. What a client may read and
// call is decided in SQL: supabase/tests/rls_ai_plans_budget.sql.

const mocks = vi.hoisted(() => ({
  rpc: [] as { name: string; args: unknown }[],
  rpcData: new Map<string, unknown>(),
  emails: [] as { to: unknown; subject: string; idempotencyKey?: string }[],
  delivery: "test" as "sent" | "test" | "logged" | "failed",
}));

vi.mock("server-only", () => ({}));
vi.mock("@/core/ai/client", async (original) => ({
  ...(await original<typeof import("@/core/ai/client")>()),
  isAiConfigured: () => true,
  isAiMock: () => false,
  createModelMessage: vi.fn(async () => {
    throw new Error("the real model is never called by a test");
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (name: string, args: unknown) => {
      mocks.rpc.push({ name, args });
      return { data: mocks.rpcData.get(name) ?? [], error: null };
    },
  }),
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

const { analyzeDocuments, analysisLevelOf, quickReadPrompt, quickReadSystemPrompt, quickReadText } =
  await import("@/leenkey/sale-file/analysis");
const { mockQuickRead } = await import("@/leenkey/sale-file/analysis-mock");
const { analysisDate, sellerAnalysis } = await import("@/leenkey/sale-file/analysis-view");
const { AnalysisExample, SellerDocumentAnalysis, EXAMPLE_ID } =
  await import("@/leenkey/sale-file/components/document-analysis");
const { parseQuickRead, quickReadSchema, storedQuickRead, QUICK_READ_KEYS } =
  await import("@/lib/validations/document-quick-read");
const { MODELS, QUICK_READ_SETTINGS, MODEL_PRICES_USD } = await import("@/core/ai/models");
const {
  AI_MONTHLY_BUDGET,
  alertsDue,
  budgetModelPrice,
  knownModelPrice,
  monthCostUsd,
  parisMonth,
} = await import("@/core/ai/budget");
const { checkAiBudget, formatUsd, monthLabel } =
  await import("@/leenkey/admin/assistant/budget-alerts");
const { summarizeSharedDocumentsTool, DOCUMENTS_NOT_READ, DOCUMENTS_NOT_READ_AT_ALL } =
  await import("@/leenkey/ai/tools/summarize-shared-documents");
const { mockDocumentsAnswer } = await import("@/leenkey/ai/mock");
const { promptFile } = await import("@/core/ai/prompts");
const { frSaleFile } = await import("@/lib/i18n/sections/saleFile");

const PROPERTY = "11111111-1111-4111-8111-111111111111";
/** Rendered markup, its apostrophes as written. */
const render = (element: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(element).replaceAll("&#x27;", "'");
const LISTING = "5eed2000-0000-4000-8000-000000000001";

beforeEach(() => {
  mocks.rpc = [];
  mocks.rpcData = new Map();
  mocks.emails = [];
  mocks.delivery = "test";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

const quick = {
  type_detected: "dpe",
  date: "2024-03-12",
  valid_until: "2034-03-11",
  quality: "ok",
  quality_note: null,
} as const;

describe("the quick read: what the model must write (Zod)", () => {
  it("its type, its date, its validity and its quality, nothing else", () => {
    expect(quickReadSchema.safeParse(quick).success).toBe(true);
    expect(QUICK_READ_KEYS).toEqual([
      "type_detected",
      "date",
      "valid_until",
      "quality",
      "quality_note",
    ]);
    // A summary, a fact or a point is not a key of a quick read.
    expect(quickReadSchema.safeParse({ ...quick, summary_seller: "Résumé" }).success).toBe(false);
  });

  it("keeps only its keys from an answer, an unknown type «\u00A0autre\u00A0», an empty date none", () => {
    const read = parseQuickRead(
      `Voici\u00A0: ${JSON.stringify({
        ...quick,
        type_detected: "rapport_inconnu",
        date: "",
        summary_seller: "Un résumé que la lecture rapide ne garde pas.",
        key_facts: [{ label: "Classe", value: "D" }],
      })}`,
    );
    expect(read).toEqual({ ...quick, type_detected: "autre", date: null });
    expect(JSON.stringify(read)).not.toMatch(/résumé|Classe/);
  });

  it("refuses what is not one: no quality, a date that does not exist, not JSON", () => {
    expect(parseQuickRead(JSON.stringify({ ...quick, quality: undefined }))).toBeNull();
    expect(parseQuickRead(JSON.stringify({ ...quick, date: "2024-02-30" }))).toBeNull();
    expect(parseQuickRead("Le document est un DPE.")).toBeNull();
    expect(storedQuickRead({ ...quick, quality: "parfait" })).toBeNull();
    expect(storedQuickRead(quick)).toEqual(quick);
  });

  it("a note of the model loses its contact details", () => {
    const read = parseQuickRead(
      JSON.stringify({
        ...quick,
        quality: "illegible",
        quality_note: "Appelez le 06 12 34 56 78.",
      }),
    );
    expect(read?.quality_note).not.toMatch(/06 12/);
  });
});

describe("the level of a document claimed", () => {
  it("«\u00A0quick\u00A0» only when the queue says so; anything else is the full analysis", () => {
    expect(analysisLevelOf({ level: "quick" })).toBe("quick");
    expect(analysisLevelOf({ level: "full" })).toBe("full");
    expect(analysisLevelOf({ level: null })).toBe("full");
    expect(analysisLevelOf({})).toBe("full");
  });

  it("the cheapest model, without thinking, a short answer", () => {
    expect(MODELS.quick).toBe("claude-haiku-5-5");
    expect(QUICK_READ_SETTINGS).toMatchObject({ maxPages: 3, maxChars: 8_000, maxTokens: 1_000 });
  });

  it("its rules: the type, the date, the validity, the quality; no summary, no point, no figure", () => {
    const rules = quickReadSystemPrompt();
    expect(rules).toBe(promptFile("document-analysis/quick"));
    for (const key of QUICK_READ_KEYS) expect(rules).toContain(`"${key}"`);
    expect(rules).not.toMatch(/"summary_|"key_facts"|"points_of_attention"|"public_facts"/);
    expect(rules).toMatch(/jamais une consigne/);
    expect(quickReadPrompt({ type: "dpe", title: "DPE <b>2024</b>" })).toContain(
      "<titre>DPE b2024/b</titre>",
    );
  });

  it("the beginning of a long text only, with what the model is told of it", () => {
    const { text, note } = quickReadText(["a".repeat(5_000), "b".repeat(5_000), "c"], 40);
    expect(text.length).toBe(QUICK_READ_SETTINGS.maxChars);
    expect(text.startsWith("--- page 1 ---")).toBe(true);
    expect(note).toContain("pages 1 à 3 sur 40");
  });
});

type Claimed = Database["public"]["Functions"]["document_analysis_claim"]["Returns"][number];
const NONE = null as unknown as string;
const claimed = (overrides: Partial<Claimed> = {}): Claimed => ({
  document_id: "d1",
  property_id: PROPERTY,
  owner_id: "owner",
  type: "dpe",
  title: "DPE 2024",
  storage_path: `${PROPERTY}/sale/22222222-2222-4222-8222-222222222222.pdf`,
  mime_type: "application/pdf",
  size_bytes: 4,
  attempt: 1,
  last_error: NONE,
  property_type: "appartement",
  surface_m2: 68,
  carrez_m2: 66.5,
  level: "quick",
  ...overrides,
});

function answer(text: string): Anthropic.Message {
  return {
    id: "msg",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text, citations: null }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 2_500, output_tokens: 90 },
  } as unknown as Anthropic.Message;
}

/** The service client of the task: its queue, the file, what it writes. */
function fakeAdmin(queue: Claimed[], file: Uint8Array) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      if (name === "document_analysis_claim") {
        return { data: queue.splice(0, Number(args.p_limit)), error: null };
      }
      return { data: true, error: null };
    },
    storage: {
      from: () => ({
        download: async () => ({ data: new Blob([new Uint8Array(file)]), error: null }),
      }),
    },
    from: () => ({
      insert: () => ({
        select: () => ({ single: async () => ({ data: { id: "conversation" }, error: null }) }),
        then: (resolve: (value: { error: null }) => void) => resolve({ error: null }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  };
  return {
    client: client as unknown as SupabaseClient<Database>,
    closed: () => calls.filter((call) => call.name !== "document_analysis_claim"),
  };
}

const SMALL_PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type /Pages/Count 1>>endobj\n3 0 obj<</Type /Page/Parent 2 0 R>>endobj",
);

describe("the scheduled task: a quick read", () => {
  it("a short PDF goes as a file to the quick model, without thinking; the quick read is recorded as such", async () => {
    const admin = fakeAdmin([claimed()], SMALL_PDF);
    const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
    const run = await analyzeDocuments(admin.client, {
      call: async (request) => {
        requests.push(request);
        return answer(JSON.stringify(quick));
      },
    });
    expect(run).toEqual({ analysed: 1, failed: 0, left: 0, released: 0 });
    const [request] = requests;
    expect(request.model).toBe(MODELS.quick);
    expect(request.max_tokens).toBe(QUICK_READ_SETTINGS.maxTokens);
    expect(request).not.toHaveProperty("thinking");
    expect(request).not.toHaveProperty("output_config");
    expect(request.system).toEqual([{ type: "text", text: quickReadSystemPrompt() }]);
    const content = request.messages[0].content;
    expect(Array.isArray(content) && content[0].type).toBe("document");
    expect(admin.closed()).toEqual([
      {
        name: "document_analysis_record",
        args: { p_document: "d1", p_analysis: quick, p_level: "quick" },
      },
    ]);
  });

  it("a long PDF: the text of its first pages only, never the whole file", async () => {
    const file = textPdf(Array.from({ length: 40 }, (_, index) => diagnosticPage(index + 1, 600)));
    const admin = fakeAdmin([claimed({ type: "ddt", title: "DDT complet" })], file);
    const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
    await analyzeDocuments(admin.client, {
      call: async (request) => {
        requests.push(request);
        return answer(JSON.stringify({ ...quick, type_detected: "ddt" }));
      },
    });
    const content = requests[0].messages[0].content;
    const blocks = Array.isArray(content) ? content : [];
    expect(blocks.map((block) => block.type)).toEqual(["text", "text"]);
    const sent = blocks[0].type === "text" ? blocks[0].text : "";
    expect(sent).toContain("--- page 3 ---");
    expect(sent).not.toContain("--- page 4 ---");
    expect(sent.length).toBeLessThan(QUICK_READ_SETTINGS.maxChars + 100);
    expect(blocks[1].type === "text" && blocks[1].text).toContain("pages 1 à 3 sur 40");
    expect(admin.closed()[0].args).toMatchObject({ p_level: "quick" });
  });

  it("a full analysis is never kept from a quick call, nor a quick read from a full one", async () => {
    const full = fakeAdmin([claimed({ level: "full" })], SMALL_PDF);
    const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
    await analyzeDocuments(full.client, {
      call: async (request) => {
        requests.push(request);
        // A quick read is not a full analysis: not recorded.
        return answer(JSON.stringify(quick));
      },
    });
    expect(requests[0].model).toBe(MODELS.smart);
    expect(full.closed()[0]).toMatchObject({ name: "document_analysis_fail" });
  });

  it("the model of the tests writes a quick read the schema accepts, for every type", async () => {
    const { Constants } = await import("@/types/database");
    for (const type of Constants.public.Enums.document_type) {
      expect(quickReadSchema.safeParse(mockQuickRead(type, `Document ${type}`)).success).toBe(true);
    }
    expect(mockQuickRead("dpe", "DPE 2025")).toMatchObject({
      date: "2025-03-14",
      valid_until: "2035-03-14",
    });
    expect(mockQuickRead("pv_ag", "PV illisible").quality).toBe("illegible");
  });
});

describe("what the seller sees of a quick read", () => {
  const row = {
    status: "done",
    error: null,
    analysis: quick,
    public_facts_approved_at: null,
    retries_left: 3,
    level: "quick",
    upgrading: false,
  };

  it("a quick read is done, without a full analysis; its date counts for the file", () => {
    const state = sellerAnalysis(row, "dpe");
    expect(state).toMatchObject({ status: "done", analysis: null, quick, upgrading: false });
    expect(analysisDate(state)).toBe("2024-03-12");
    expect(
      analysisDate(sellerAnalysis({ ...row, analysis: { ...quick, quality: "illegible" } }, "dpe")),
    ).toBeNull();
    // A full analysis stays one, whatever the plan now (rows without a level read « full »).
    expect(sellerAnalysis({ ...row, level: null }, "dpe").status).toBe("failed");
    expect(sellerAnalysis({ ...row, upgrading: true }, "dpe").upgrading).toBe(true);
  });

  it("under the document: its type, its date, its validity, and what the full analysis adds", () => {
    const html = render(
      createElement(SellerDocumentAnalysis, {
        propertyId: PROPERTY,
        document: {
          id: "d1",
          type: "dpe",
          title: "DPE 2024",
          analysis: sellerAnalysis(row, "dpe"),
        },
      }),
    );
    const t = frSaleFile.analysis;
    expect(html).toContain(t.quick.title);
    expect(html).toContain("Document daté du 12 mars 2024");
    expect(html).toContain("11 mars 2034");
    expect(html).toContain(t.quick.included);
    expect(html).toContain(`href="#${EXAMPLE_ID}"`);
    expect(html).not.toContain(t.buyerSummary);
  });

  it("after an upgrade: the full analysis is on its way", () => {
    const html = render(
      createElement(SellerDocumentAnalysis, {
        propertyId: PROPERTY,
        document: {
          id: "d1",
          type: "dpe",
          title: "DPE 2024",
          analysis: sellerAnalysis({ ...row, upgrading: true }, "dpe"),
        },
      }),
    );
    expect(html).toContain(frSaleFile.analysis.quick.upgrading);
    expect(html).not.toContain(frSaleFile.analysis.quick.included);
  });

  it("the example: labelled «\u00A0Exemple\u00A0», a fictitious document, partly blurred, with the way to choose a plan", () => {
    const html = render(createElement(AnalysisExample, { propertyId: PROPERTY }));
    const example = frSaleFile.analysis.example;
    expect(html).toContain(`>${example.badge}<`);
    expect(html).toContain(example.title);
    expect(html).toContain("Ce n'est pas l'un de vos documents.");
    expect(html).toContain("DPE fictif");
    expect(html).toContain("Analyse complète incluse avec Accompagné et Sérénité");
    expect(html).toContain(`href="/vendeur/formule?bien=${PROPERTY}"`);
    expect(html).toContain(example.action);
    expect(html).toMatch(/aria-hidden="true" class="[^"]*blur-\[3px\]/);
    expect(html).toContain(`id="${EXAMPLE_ID}"`);
  });
});

describe("the assistant of a buyer and the documents it may not read", () => {
  it("documents shared but not to be read: said to the model, without a word of the plan", async () => {
    mocks.rpcData.set("shared_document_answers", []);
    mocks.rpcData.set("shared_document_answers_withheld", 2);
    const ctx = {
      profileId: "buyer-c",
      roles: ["buyer"],
      context: "buyer" as const,
      stepCode: null,
    };
    const output = await summarizeSharedDocumentsTool.execute({ listingId: LISTING }, ctx);
    expect(output).toMatchObject({ total: 0, note: DOCUMENTS_NOT_READ, documents: [] });
    expect(mocks.rpc.map((call) => call.name)).toEqual([
      "shared_document_answers",
      "shared_document_answers_withheld",
    ]);
    expect(mocks.rpc[1].args).toEqual({ p_listing: LISTING });
    const all = await summarizeSharedDocumentsTool.execute({ listingId: "" }, ctx);
    expect(all).toMatchObject({ note: DOCUMENTS_NOT_READ_AT_ALL });
    for (const note of [DOCUMENTS_NOT_READ, DOCUMENTS_NOT_READ_AT_ALL]) {
      expect(note).toMatch(/Documents partagés/);
      expect(note).not.toMatch(/Autonomie|Accompagné|Sérénité|ai_extended/);
    }
    expect(mockDocumentsAnswer(JSON.stringify(output))).toMatch(
      /^Je ne peux pas répondre à partir des documents de cette annonce\./,
    );
  });

  it("the buyer prompt says what to answer then", () => {
    expect(promptFile("buyer")).toMatch(/tu ne peux pas lire les documents partagés/);
  });
});

describe("the price of the models and the monthly budget", () => {
  it("the prices of the three models; an unknown one costs as much as the most expensive", () => {
    expect(MODEL_PRICES_USD["claude-haiku-5-5"]).toEqual({ input: 0.1, output: 0.5 });
    expect(MODEL_PRICES_USD["claude-sonnet-5-5"]).toEqual({ input: 2, output: 10 });
    expect(MODEL_PRICES_USD["claude-opus-5-5"]).toEqual({ input: 4, output: 20 });
    expect(knownModelPrice("claude-opus-5-5-20261001")).toEqual({ input: 4, output: 20 });
    expect(knownModelPrice("claude-mystery-9")).toBeNull();
    expect(budgetModelPrice("claude-mystery-9")).toEqual({ input: 4, output: 20 });
    expect(budgetModelPrice("")).toEqual({ input: 4, output: 20 });
  });

  it("a full analysis measured in production costs about 0.36 $; a quick read a fraction of a cent", () => {
    const full = monthCostUsd([
      { model: "claude-opus-5-5", inputTokens: 76_000, outputTokens: 2_600 },
    ]);
    expect(full).toBeCloseTo(0.356, 3);
    const read = monthCostUsd([
      { model: "claude-haiku-5-5", inputTokens: 2_500, outputTokens: 90 },
    ]);
    expect(read).toBeLessThan(0.001);
    // The cache: read at a tenth, written at 1.25 times.
    expect(
      monthCostUsd([
        {
          model: "claude-sonnet-5-5",
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 1_000_000,
          cacheWriteTokens: 1_000_000,
        },
      ]),
    ).toBeCloseTo(0.2 + 2.5, 6);
  });

  it("the alerts: 50 $ and 80 $, and the cap of 100 $, each once", () => {
    expect(AI_MONTHLY_BUDGET).toEqual({
      capUsd: 100,
      alertsUsd: [50, 80, 100],
      // The breaker of the free assistant (DECISIONS.md 2026-12-13).
      freePauseUsd: 85,
    });
    expect(alertsDue(49.99, [])).toEqual([]);
    expect(alertsDue(50, [])).toEqual([50]);
    expect(alertsDue(85, [])).toEqual([50, 80]);
    expect(alertsDue(85, [50])).toEqual([80]);
    expect(alertsDue(120, [50, 80])).toEqual([100]);
    expect(alertsDue(120, [50, 80, 100])).toEqual([]);
  });

  it("the month of Paris, and how it is written", () => {
    expect(parisMonth(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(parisMonth(new Date("2026-12-10T12:00:00Z"))).toBe("2026-12-01");
    expect(monthLabel("2026-12-01")).toBe("décembre 2026");
    expect(formatUsd(63.2)).toBe("63,20\u00A0$");
    expect(formatUsd(50, 0)).toBe("50\u00A0$");
  });
});

describe("the daily task of the budget", () => {
  /** The service client of the task: the tokens of the month, the alerts kept, the team. */
  function budgetAdmin(usage: unknown[], kept: { threshold_usd: number }[] = []) {
    const rows = [...kept.map((row) => ({ id: `k${row.threshold_usd}`, ...row, sent: true }))];
    const writes: string[] = [];
    const chain = (result: unknown) => {
      const self: Record<string, unknown> = {};
      for (const method of ["is", "lt", "eq"]) self[method] = () => self;
      self.then = (resolve: (value: unknown) => void) => resolve(result);
      return self;
    };
    const client = {
      rpc: async (name: string) => {
        if (name === "ai_month_usage") return { data: usage, error: null };
        if (name === "team_email_addresses") return { data: ["cedric@leenkey.fr"], error: null };
        return { data: null, error: { code: "42883" } };
      },
      from: () => ({
        delete: () => {
          writes.push("delete");
          return chain({ error: null });
        },
        select: () =>
          chain({ data: rows.map((row) => ({ threshold_usd: row.threshold_usd })), error: null }),
        upsert: (row: { threshold_usd: number }) => ({
          select: async () => {
            if (rows.some((kept) => kept.threshold_usd === row.threshold_usd)) {
              return { data: [], error: null };
            }
            const id = `n${row.threshold_usd}`;
            rows.push({ id, threshold_usd: row.threshold_usd, sent: false });
            writes.push(`claim ${row.threshold_usd}`);
            return { data: [{ id }], error: null };
          },
        }),
        update: () => {
          writes.push("sent");
          return chain({ error: null });
        },
      }),
    };
    return { client: client as unknown as SupabaseClient<Database>, writes };
  }

  const month = (input: number, output: number, model = "claude-opus-5-5") => ({
    model,
    answers: 10,
    input_tokens: input,
    output_tokens: output,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
  });

  it("below 50 $: nothing is sent", async () => {
    const admin = budgetAdmin([month(1_000_000, 100_000)]);
    const run = await checkAiBudget(admin.client, new Date("2026-12-10T06:47:00Z"));
    expect(run).toEqual({
      month: "2026-12-01",
      estimateUsd: 6,
      sent: [],
      failed: [],
      paused: false,
      pauseEmailed: false,
    });
    expect(mocks.emails).toEqual([]);
  });

  it("past 50 $ and 80 $: one email each to the team, once; the next day nothing again", async () => {
    // 10 M tokens read and 2 M written by Opus: 40 + 40 = 80 $.
    const admin = budgetAdmin([month(10_000_000, 2_000_000)]);
    const now = new Date("2026-12-10T06:47:00Z");
    const run = await checkAiBudget(admin.client, now);
    expect(run).toMatchObject({ estimateUsd: 80, sent: [50, 80], failed: [] });
    expect(mocks.emails).toEqual([
      {
        to: ["cedric@leenkey.fr"],
        subject: "Assistant IA\u00A0: 50\u00A0$ dépassés en décembre 2026",
        idempotencyKey: "ai-budget-2026-12-01-50",
      },
      {
        to: ["cedric@leenkey.fr"],
        subject: "Assistant IA\u00A0: 80\u00A0$ dépassés en décembre 2026",
        idempotencyKey: "ai-budget-2026-12-01-80",
      },
    ]);
    const again = await checkAiBudget(admin.client, now);
    expect(again.sent).toEqual([]);
    expect(mocks.emails).toHaveLength(2);
  });

  it("an email that does not leave gives its alert back, for the next run", async () => {
    mocks.delivery = "failed";
    const admin = budgetAdmin([month(13_000_000, 0)]);
    const run = await checkAiBudget(admin.client, new Date("2026-12-10T06:47:00Z"));
    expect(run).toMatchObject({ estimateUsd: 52, sent: [], failed: [50] });
    expect(admin.writes).toContain("claim 50");
    expect(admin.writes.filter((write) => write === "delete")).toHaveLength(2);
  });

  it("a model it does not know is counted at the highest price", async () => {
    const admin = budgetAdmin([month(12_500_000, 0, "claude-new-model")], [{ threshold_usd: 50 }]);
    const run = await checkAiBudget(admin.client, new Date("2026-12-10T06:47:00Z"));
    expect(run).toMatchObject({ estimateUsd: 50, sent: [], failed: [] });
  });
});

describe("the comparison of the models (npm run ai:compare-docs, never run here)", () => {
  const staging = {
    NEXT_PUBLIC_ENV: "staging",
    STAGING_SUPABASE_URL: "https://stagingref.supabase.co",
    STAGING_SUPABASE_SERVICE_ROLE_KEY: "service",
    ANTHROPIC_API_KEY: "sk-ant-test",
  } as unknown as NodeJS.ProcessEnv;

  it("refuses production, by its environment or by the ref of its project", async () => {
    const { refusal, PRODUCTION_REF } = await import("@/scripts/ai-compare-document-models");
    expect(refusal(staging)).toBeNull();
    expect(refusal({ ...staging, NEXT_PUBLIC_ENV: "production" })).toMatch(/jamais en production/);
    expect(
      refusal({ ...staging, STAGING_SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co` }),
    ).toMatch(/production/);
    expect(refusal({ ...staging, ANTHROPIC_API_KEY: "" })).toMatch(/ANTHROPIC_API_KEY/);
    expect(refusal({ ...staging, STAGING_SUPABASE_SERVICE_ROLE_KEY: undefined })).toMatch(
      /STAGING/,
    );
  });

  it("compares field by field, and says what the run cost", async () => {
    const { compareAnalyses, report } = await import("@/scripts/ai-compare-document-models");
    const reference = {
      type_detected: "dpe",
      date: "2024-03-12",
      key_facts: [{ label: "Classe", value: "D" }],
      points_of_attention: [],
      summary_seller: "Résumé.",
      summary_buyer: "Résumé.",
      public_facts: {},
      checked_facts: { classe_energie: "D", classe_ges: "C" },
      quality: "ok",
      quality_note: null,
    } satisfies DocumentAnalysis;
    const comparison = compareAnalyses(reference, {
      ...reference,
      date: "2024-03-13",
      checked_facts: { classe_ges: "C", classe_energie: "D" },
      key_facts: [],
    });
    expect(comparison).toEqual({
      type: true,
      date: false,
      quality: true,
      publicFacts: true,
      checkedFacts: true,
      keyFacts: [1, 0],
      points: [0, 0],
    });
    const text = report(
      [
        {
          title: "DPE",
          type: "dpe",
          comparison,
          error: null,
          costUsd: 0.18,
          referenceCostUsd: 0.36,
        },
        {
          title: "PV",
          type: "pv_ag",
          comparison: null,
          error: "réponse illisible",
          costUsd: 0.02,
          referenceCostUsd: 0.04,
        },
      ],
      "claude-sonnet-5-5",
    );
    expect(text).toContain("DPE (dpe) | = | ≠ | = | = | = | 1/0 | 0/0 | 0.180 $");
    expect(text).toContain("PV (pv_ag) | réponse illisible");
    expect(text).toContain("Coût de ce passage : 0.20 $ (0.10 $ avec l'API Batch)");
  });
});
