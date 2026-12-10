import { beforeEach, describe, expect, it, vi } from "vitest";

// L1-21: the actions of the messaging, with a script of answers for the
// Supabase client: the RLS, the limits and the functions of the database are
// tested in supabase/tests/rls_messaging.sql.

type Answer = { data: unknown; error: { code: string; message?: string } | null };
type Call = { target: string; op: string; values?: unknown };

const CONVERSATION = "5eed2000-0000-4000-8000-000000000011";
const LISTING = "623efc8b-97d4-4902-ac43-406417498893";

const mocks = vi.hoisted(() => ({
  profile: null as { id: string; firstName: string | null; roles: string[] } | null,
  answers: [] as Answer[],
  calls: [] as Call[],
  revalidated: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: (path: string) => mocks.revalidated.push(path),
}));
vi.mock("@/core/auth/session", () => ({ getProfile: async () => mocks.profile }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const answer = async (call: Call) => {
      mocks.calls.push(call);
      return mocks.answers.shift() ?? { data: null, error: null };
    };
    return {
      rpc: (name: string, values: unknown) => answer({ target: name, op: "rpc", values }),
      from(table: string) {
        const call: Call = { target: table, op: "select" };
        // Answers when awaited (an insert alone) or at single / maybeSingle.
        const chain = {
          insert(values: unknown) {
            Object.assign(call, { op: "insert", values });
            return chain;
          },
          select: () => chain,
          eq: () => chain,
          single: () => answer(call),
          maybeSingle: () => answer(call),
          then: (resolve: (value: Answer) => unknown, reject: (reason: unknown) => unknown) =>
            answer(call).then(resolve, reject),
        };
        return chain;
      },
    };
  },
}));

const { hideConversation, startConversation } = await import("@/leenkey/messaging/actions");
const { markConversationRead, messagesSince, reportConversation, sendMessage } =
  await import("@/core/messaging/actions");

const buyer = { id: "5eed0000-0000-4000-8000-00000000000c", firstName: "Chloé", roles: ["buyer"] };
const seller = {
  id: "5eed0000-0000-4000-8000-00000000000a",
  firstName: "Alice",
  roles: ["seller"],
};
const ok = (data: unknown): Answer => ({ data, error: null });
const refused = (code: string, message?: string): Answer => ({
  data: null,
  error: { code, message },
});

beforeEach(() => {
  mocks.profile = buyer;
  mocks.answers.length = 0;
  mocks.calls.length = 0;
  mocks.revalidated.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the first message from a listing", () => {
  it("refuses an empty message, then asks for a session", async () => {
    expect(await startConversation({ listingId: LISTING, body: "  " })).toEqual({
      ok: false,
      error: "empty",
    });
    mocks.profile = null;
    expect(await startConversation({ listingId: LISTING, body: "Bonjour" })).toEqual({
      ok: false,
      error: "auth",
    });
    expect(mocks.calls).toEqual([]);
  });

  it("opens the conversation with its message, in one call", async () => {
    mocks.answers.push(ok(CONVERSATION));
    expect(await startConversation({ listingId: LISTING, body: " Bonjour " })).toEqual({
      ok: true,
      data: { conversationId: CONVERSATION },
    });
    expect(mocks.calls).toEqual([
      {
        target: "conversation_open",
        op: "rpc",
        values: { p_listing_id: LISTING, p_body: "Bonjour" },
      },
    ]);
  });

  it("gives the buyer role to an account that only sold, without requiring it", async () => {
    mocks.profile = seller;
    mocks.answers.push(ok(CONVERSATION), refused("42501"));
    expect((await startConversation({ listingId: LISTING, body: "Bonjour" })).ok).toBe(true);
    expect(mocks.calls[1]).toEqual({
      target: "profile_add_role",
      op: "rpc",
      values: { p_role: "buyer" },
    });
  });

  it("says why the database refused it", async () => {
    const cases: [Answer, string][] = [
      [refused("54000", "conversations_per_day"), "conversationsPerDay"],
      [refused("54000", "messages_per_hour"), "messagesPerHour"],
      [refused("22023", "listing not available"), "subjectUnavailable"],
      [refused("42501", "conversation closed"), "closed"],
      [refused("42501", "not authenticated"), "inactive"],
      [refused("08006"), "unavailable"],
    ];
    for (const [answer, error] of cases) {
      mocks.answers.push(answer);
      expect(await startConversation({ listingId: LISTING, body: "Bonjour" }), error).toEqual({
        ok: false,
        error,
      });
    }
  });
});

describe("a message in a conversation", () => {
  const row = {
    id: "m1",
    conversation_id: CONVERSATION,
    sender_id: buyer.id,
    body: "Bonjour",
    kind: "text",
    created_at: "2026-10-19T21:24:22.382911+00:00",
  };

  it("is written with the session of its author and comes back as sent", async () => {
    mocks.answers.push(ok(row));
    expect(await sendMessage({ conversationId: CONVERSATION, body: "Bonjour" })).toEqual({
      ok: true,
      data: {
        id: "m1",
        conversationId: CONVERSATION,
        senderId: buyer.id,
        body: "Bonjour",
        kind: "text",
        createdAt: "2026-10-19T21:24:22.382Z",
      },
    });
    expect(mocks.calls[0]).toEqual({
      target: "messages",
      op: "insert",
      values: {
        conversation_id: CONVERSATION,
        sender_id: buyer.id,
        body: "Bonjour",
        ai_suggested: false,
      },
    });
  });

  it("says when it was written from a reply the assistant suggested (L1-29)", async () => {
    mocks.answers.push(ok(row));
    await sendMessage({ conversationId: CONVERSATION, body: "Bonjour", aiSuggested: true });
    expect(mocks.calls[0]).toMatchObject({ values: { ai_suggested: true } });
    expect(
      await sendMessage({ conversationId: CONVERSATION, body: "Bonjour", aiSuggested: "oui" }),
    ).toEqual({
      ok: false,
      error: "empty",
    });
  });

  it("tells a closed conversation from an account that may no longer write", async () => {
    // An account that may still write: the conversation is closed (by a party,
    // or the adviser's once the plan no longer includes it, L1-34).
    mocks.answers.push(refused("42501", "new row violates row-level security policy"));
    mocks.answers.push(ok(true));
    expect(await sendMessage({ conversationId: CONVERSATION, body: "Bonjour" })).toEqual({
      ok: false,
      error: "closed",
    });
    expect(mocks.calls.at(-1)).toMatchObject({ target: "is_active_user", op: "rpc" });
    mocks.answers.push(refused("42501", "new row violates row-level security policy"));
    mocks.answers.push(ok(false));
    expect(await sendMessage({ conversationId: CONVERSATION, body: "Bonjour" })).toEqual({
      ok: false,
      error: "inactive",
    });
  });

  it("refuses more than 4 000 characters before the database", async () => {
    expect(await sendMessage({ conversationId: CONVERSATION, body: "a".repeat(4001) })).toEqual({
      ok: false,
      error: "tooLong",
    });
    expect(mocks.calls).toEqual([]);
  });
});

describe("read marks, catching up and reports", () => {
  it("marks the conversation read through its function", async () => {
    expect(await markConversationRead("not-a-uuid")).toEqual({ ok: false, error: "invalid" });
    expect(await markConversationRead(CONVERSATION)).toEqual({ ok: true, data: null });
    expect(mocks.calls).toEqual([
      { target: "conversation_mark_read", op: "rpc", values: { p_conversation_id: CONVERSATION } },
    ]);
  });

  it("reads the messages after a date only", async () => {
    expect(await messagesSince(CONVERSATION, "hier")).toEqual({ ok: false, error: "invalid" });
    // Date.parse would take it: an ISO date only.
    expect(await messagesSince(CONVERSATION, "1")).toEqual({ ok: false, error: "invalid" });
    expect(await messagesSince("x", "2026-10-19T21:24:22.382Z")).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("says an open report of the same conversation is already sent", async () => {
    mocks.answers.push(refused("23505", "duplicate key value violates unique constraint"));
    expect(
      await reportConversation({ conversationId: CONVERSATION, reason: "Propos insultants" }),
    ).toEqual({ ok: true, data: null });
  });

  it("asks a reason, then writes the report for its author", async () => {
    expect(await reportConversation({ conversationId: CONVERSATION, reason: "ok" })).toEqual({
      ok: false,
      error: "tooShort",
    });
    mocks.answers.push(ok(null));
    expect(
      await reportConversation({ conversationId: CONVERSATION, reason: " Propos insultants " }),
    ).toEqual({ ok: true, data: null });
    expect(mocks.calls).toEqual([
      {
        target: "reports",
        op: "insert",
        values: {
          conversation_id: CONVERSATION,
          reporter_id: buyer.id,
          reason: "Propos insultants",
        },
      },
    ]);
  });
});

describe("« Supprimer la conversation » (DECISIONS.md 2026-12-09)", () => {
  it("refuses an identifier that is not one, then asks for a session", async () => {
    expect(await hideConversation("not-a-uuid")).toEqual({ ok: false, error: "invalid" });
    mocks.profile = null;
    expect(await hideConversation(CONVERSATION)).toEqual({ ok: false, error: "auth" });
    expect(mocks.calls).toEqual([]);
  });

  it("hides the conversation for the account, then reads the list again", async () => {
    expect(await hideConversation(CONVERSATION)).toEqual({ ok: true, data: null });
    expect(mocks.calls).toEqual([
      { target: "conversation_hide", op: "rpc", values: { p_conversation: CONVERSATION } },
    ]);
    expect(mocks.revalidated).toEqual(["/messages"]);
  });

  it("says the adviser's conversation stays, any other refusal as unavailable", async () => {
    mocks.answers.push(refused("22023"));
    expect(await hideConversation(CONVERSATION)).toEqual({ ok: false, error: "advisor" });
    mocks.answers.push(refused("42501"));
    expect(await hideConversation(CONVERSATION)).toEqual({ ok: false, error: "unavailable" });
    expect(mocks.revalidated).toEqual([]);
  });
});
