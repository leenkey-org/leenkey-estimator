import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// S-15 (docs/SECURITE.md, 2026-12-27): the answers of the model and the
// results of the tools enter the log through ai_message_log, with the key of
// this server; a person inserts only their own messages.

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => {
    throw new Error("the log is written with the session of the person");
  },
}));

type Reply = { error: { code: string } | null };
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<Reply>>();
const insert = vi.fn<(row: Record<string, unknown>) => Promise<Reply>>();
const from = vi.fn((table: string) => {
  if (table !== "ai_messages") throw new Error(`unexpected table ${table}`);
  return { insert };
});
// Only what the log calls.
const supabase = { rpc, from } as never;

const SECRET = "a-secret-of-the-jobs";
const serverKey = createHmac("sha256", SECRET).update("leenkey:rate-limit:server").digest("hex");

const answer = {
  blocks: [{ type: "text" as const, text: "Bonjour." }],
  stopReason: "end_turn",
  model: "model-test",
  usage: {
    input_tokens: 1200,
    output_tokens: 300,
    cache_read_input_tokens: 50,
    cache_creation_input_tokens: 7,
  },
};
const result = {
  type: "tool_result" as const,
  tool_use_id: "toolu_1",
  name: "get_my_properties",
  status: "done" as const,
  result: { properties: [] },
};

beforeEach(() => {
  vi.resetModules();
  rpc.mockReset().mockResolvedValue({ error: null });
  insert.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the log of the assistant", () => {
  it("an answer of the model goes through ai_message_log with the key of the server", async () => {
    const { logAnswer } = await import("@/core/ai/log");
    expect(await logAnswer(supabase, "conv-1", answer as never)).toBe("ok");
    expect(insert).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("ai_message_log", {
      p_server: serverKey,
      p_conversation: "conv-1",
      p_role: "assistant",
      p_content: {
        type: "assistant",
        blocks: answer.blocks,
        stopReason: "end_turn",
        usage: { cacheReadInputTokens: 50, cacheCreationInputTokens: 7 },
      },
      p_model: "model-test",
      p_input_tokens: 1200,
      p_output_tokens: 300,
    });
  });

  it("a result of a tool too, without a model or tokens", async () => {
    const { logResult } = await import("@/core/ai/log");
    expect(await logResult(supabase, "conv-1", result)).toBe("ok");
    expect(insert).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("ai_message_log", {
      p_server: serverKey,
      p_conversation: "conv-1",
      p_role: "tool",
      p_content: result,
    });
  });

  it("a second result for the same call is a duplicate, any other refusal a failure", async () => {
    const { logResult, logAnswer } = await import("@/core/ai/log");
    rpc.mockResolvedValueOnce({ error: { code: "23505" } });
    expect(await logResult(supabase, "conv-1", result)).toBe("duplicate");
    rpc.mockResolvedValueOnce({ error: { code: "42501" } });
    expect(await logAnswer(supabase, "conv-1", answer as never)).toBe("failed");
    expect(insert).not.toHaveBeenCalled();
  });

  it("a message of the person is inserted by them, never through the function", async () => {
    const { logUser, logRequest } = await import("@/core/ai/log");
    expect(
      await logUser(supabase, "conv-1", { type: "user", text: "Bonjour", context: null }),
    ).toBe("ok");
    expect(await logRequest(supabase, "conv-1", "a prompt")).toBe("ok");
    expect(rpc).not.toHaveBeenCalled();
    expect(insert.mock.calls.map(([row]) => row.role)).toEqual(["user", "user"]);
    for (const [row] of insert.mock.calls) {
      expect(Object.keys(row).sort()).toEqual(["content", "conversation_id", "role"]);
    }
  });

  it("a base without the function yet: the insert of before", async () => {
    const { logAnswer } = await import("@/core/ai/log");
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await logAnswer(supabase, "conv-1", answer as never)).toBe("ok");
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0]?.[0]).toMatchObject({ role: "assistant", input_tokens: 1200 });
  });

  it("without the secret: the insert of before, which a migrated base refuses", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const { logAnswer } = await import("@/core/ai/log");
    insert.mockResolvedValueOnce({ error: { code: "42501" } });
    expect(await logAnswer(supabase, "conv-1", answer as never)).toBe("failed");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("the migration of S-15", () => {
  const sql = readFileSync("supabase/migrations/20261230100000_ai_messages_server_log.sql", "utf8");

  it("checks the key of the server before anything, and the owner of the conversation", () => {
    const body = sql.slice(sql.indexOf("create function public.ai_message_log("));
    expect(body.indexOf("perform public.rate_limit_server(p_server);")).toBeGreaterThan(0);
    expect(body.indexOf("perform public.rate_limit_server(p_server);")).toBeLessThan(
      body.indexOf("c.profile_id = uid"),
    );
    expect(body).toContain("from public, anon;");
  });

  it("a client no longer writes a model or tokens", () => {
    expect(sql).toContain(
      "revoke insert (model, input_tokens, output_tokens) on public.ai_messages from authenticated;",
    );
    expect(sql).toContain("and model is null and input_tokens is null and output_tokens is null");
  });

  it("the usage of the month casts only what is a number", () => {
    expect(sql).not.toMatch(/sum\(\(m\.content/);
    expect(sql.match(/~ '\^\[0-9\]\{1,12\}\$'/g)?.length).toBe(4);
  });
});
