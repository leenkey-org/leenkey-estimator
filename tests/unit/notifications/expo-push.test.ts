import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EXPO_BATCH_SIZE,
  expoDelivery,
  expoErrorCode,
  expoMessage,
  expoReceipts,
  sendExpoPushes,
} from "@/core/notifications/expo-push";
import { expoTokenOf, isStoredExpoToken, storeExpoToken } from "@/core/notifications/expo-token";
import { pushDeviceSchema } from "@/lib/validations/notifications";

vi.mock("server-only", () => ({}));

// APP-01, DECISIONS.md 2026-12-25: the phones of the Expo shell. Their push
// token is stored without its brackets (the check of push_devices.token
// refuses them, and no migration), and their pushes go through the Expo Push
// Service: one request for up to 100 phones, a ticket each, then a receipt.

const INNER = "abcdefghijklmnopqrstuv";
const TOKEN = `ExponentPushToken[${INNER}]`;
const STORED = `expo:${INNER}`;

type Call = { url: string; init: RequestInit };

function mockFetch(answers: Array<{ status?: number; body: unknown }>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      const next = answers.shift() ?? { body: { data: [] } };
      return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
    }),
  );
  return calls;
}

const headersOf = (call: Call) => call.init.headers as Record<string, string>;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the Expo push token as it is stored", () => {
  it("loses its brackets, and gets them back when a push is sent", () => {
    expect(storeExpoToken(TOKEN)).toBe(STORED);
    expect(expoTokenOf(STORED)).toBe(TOKEN);
    // The other spelling Expo accepts is kept as it came.
    expect(storeExpoToken(`ExpoPushToken[${INNER}]`)).toBe(`expo-alt:${INNER}`);
    expect(expoTokenOf(`expo-alt:${INNER}`)).toBe(`ExpoPushToken[${INNER}]`);
    // What push_devices.token and push_device_register accept (their check).
    for (const stored of [STORED, `expo-alt:${INNER}`]) {
      expect(stored).toMatch(/^[A-Za-z0-9_:.-]+$/);
      expect(stored.length).toBeGreaterThanOrEqual(16);
    }
    expect(TOKEN).not.toMatch(/^[A-Za-z0-9_:.-]+$/);
  });

  it("anything else is not an Expo token", () => {
    for (const token of [
      INNER,
      `ExponentPushToken[${INNER}`,
      `ExponentPushToken[${INNER}]x`,
      `x ExponentPushToken[${INNER}]`,
      "ExponentPushToken[]",
      "ExponentPushToken[abc]",
      `ExponentPushToken[${INNER}:x]`,
      `ExponentPushToken[${"a".repeat(257)}]`,
      "fcm-token-0123456789",
    ]) {
      expect(storeExpoToken(token), token).toBeNull();
    }
    // A Firebase token (other stored tokens) is never taken for an Expo one.
    for (const stored of [
      "fcm-token-0123456789",
      "dQw4:APA91b-x_y.z",
      "expo:",
      "expo:ab",
      "Expo:abcdefgh",
    ]) {
      expect(isStoredExpoToken(stored), stored).toBe(false);
      expect(expoTokenOf(stored), stored).toBeNull();
    }
    expect(isStoredExpoToken(STORED)).toBe(true);
  });
});

describe("registration of a phone (registerPushDevice)", () => {
  it("accepts the Expo token of the shell, and gives what is stored", () => {
    expect(pushDeviceSchema.parse({ token: TOKEN, platform: "ios" })).toEqual({
      token: STORED,
      platform: "ios",
    });
    expect(
      pushDeviceSchema.parse({ token: `ExpoPushToken[${INNER}]`, platform: "android" }),
    ).toEqual({ token: `expo-alt:${INNER}`, platform: "android" });
  });

  it("refuses anything else: a raw token, a stored form, another platform", () => {
    for (const input of [
      { token: "fcm-token-0123456789", platform: "android" },
      { token: STORED, platform: "ios" },
      { token: `${TOKEN} `, platform: "ios" },
      { token: `ExponentPushToken[${INNER}]\n`, platform: "ios" },
      { token: `ExponentPushToken[${"a".repeat(300)}]`, platform: "ios" },
      { token: TOKEN, platform: "web" },
      { token: TOKEN },
      { token: 42, platform: "ios" },
      null,
    ]) {
      expect(pushDeviceSchema.safeParse(input).success, JSON.stringify(input)).toBe(false);
    }
  });
});

describe("expoMessage", () => {
  it("the title, the link, the channel of the shell: never the text of a message", () => {
    expect(
      expoMessage({
        token: STORED,
        title: "Nouveau message de Chloé",
        data: { link: "/messages/c1" },
      }),
    ).toEqual({
      to: TOKEN,
      title: "Nouveau message de Chloé",
      data: { link: "/messages/c1" },
      sound: "default",
      priority: "high",
      channelId: "default",
    });
    // No body, no data: neither key is sent.
    expect(expoMessage({ token: STORED, title: "Titre", body: null, data: {} })).toEqual({
      to: TOKEN,
      title: "Titre",
      sound: "default",
      priority: "high",
      channelId: "default",
    });
  });

  it("a token that is not an Expo one is never sent to Expo", () => {
    expect(expoMessage({ token: "fcm-token-0123456789", title: "Titre" })).toBeNull();
  });
});

describe("sendExpoPushes", () => {
  it("one request for the phones of an account, a ticket each, in order", async () => {
    const calls = mockFetch([
      {
        body: {
          data: [
            { status: "ok", id: "ticket-1" },
            {
              status: "error",
              message: "not a registered push notification recipient",
              details: { error: "DeviceNotRegistered" },
            },
          ],
        },
      },
    ]);
    const results = await sendExpoPushes([
      { token: STORED, title: "Nouveau message de Chloé", data: { link: "/messages/c1" } },
      {
        token: `expo:${INNER}2`,
        title: "Nouveau message de Chloé",
        data: { link: "/messages/c1" },
      },
    ]);
    expect(results).toEqual([
      { delivery: "sent", ticketId: "ticket-1" },
      { delivery: "invalid_token", ticketId: null },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://exp.host/--/api/v2/push/send");
    expect(calls[0].init.method).toBe("POST");
    expect(headersOf(calls[0])).toEqual({
      Accept: "application/json",
      "Content-Type": "application/json",
    });
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toEqual([
      {
        to: TOKEN,
        title: "Nouveau message de Chloé",
        data: { link: "/messages/c1" },
        sound: "default",
        priority: "high",
        channelId: "default",
      },
      {
        to: `ExponentPushToken[${INNER}2]`,
        title: "Nouveau message de Chloé",
        data: { link: "/messages/c1" },
        sound: "default",
        priority: "high",
        channelId: "default",
      },
    ]);
    // Never a stored form on the wire.
    expect(String(calls[0].init.body)).not.toContain("expo:");
  });

  it("EXPO_ACCESS_TOKEN set: sent as a bearer", async () => {
    vi.stubEnv("EXPO_ACCESS_TOKEN", " access-token-for-tests ");
    const calls = mockFetch([{ body: { data: [{ status: "ok", id: "t1" }] } }]);
    await sendExpoPushes([{ token: STORED, title: "Titre" }]);
    expect(headersOf(calls[0]).Authorization).toBe("Bearer access-token-for-tests");
  });

  it("100 messages per request at most", async () => {
    const messages = Array.from({ length: EXPO_BATCH_SIZE + 5 }, (_, index) => ({
      token: `expo:${INNER}${index}`,
      title: "Titre",
    }));
    const tickets = (count: number, from: number) =>
      Array.from({ length: count }, (_, index) => ({ status: "ok", id: `t${from + index}` }));
    const calls = mockFetch([
      { body: { data: tickets(EXPO_BATCH_SIZE, 0) } },
      { body: { data: tickets(5, EXPO_BATCH_SIZE) } },
    ]);
    const results = await sendExpoPushes(messages);
    expect(calls).toHaveLength(2);
    expect(JSON.parse(String(calls[0].init.body))).toHaveLength(EXPO_BATCH_SIZE);
    expect(JSON.parse(String(calls[1].init.body))).toHaveLength(5);
    expect(results.map((result) => result.ticketId)).toEqual(
      messages.map((_, index) => `t${index}`),
    );
  });

  it("a request refused as a whole, or no answer: failed, the devices kept, never an error", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch([
      { status: 429, body: { errors: [{ code: "TOO_MANY_REQUESTS", message: "slow down" }] } },
    ]);
    expect(await sendExpoPushes([{ token: STORED, title: "Titre" }])).toEqual([
      { delivery: "failed", ticketId: null },
    ]);
    expect(error).toHaveBeenCalledWith("[push] request refused by Expo", {
      status: 429,
      codes: ["TOO_MANY_REQUESTS"],
    });
    mockFetch([{ status: 401, body: { errors: [{ code: "UNAUTHORIZED" }] } }]);
    expect((await sendExpoPushes([{ token: STORED, title: "Titre" }]))[0].delivery).toBe("failed");
    // Fewer tickets than messages: the one without a ticket failed.
    mockFetch([{ body: { data: [{ status: "ok", id: "t1" }] } }]);
    expect(
      (
        await sendExpoPushes([
          { token: STORED, title: "Titre" },
          { token: `expo:${INNER}2`, title: "Titre" },
        ])
      ).map((result) => result.delivery),
    ).toEqual(["sent", "failed"]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    expect((await sendExpoPushes([{ token: STORED, title: "Titre" }]))[0].delivery).toBe("failed");
  });

  it("a Firebase token given by mistake: failed, nothing sent for it", async () => {
    const calls = mockFetch([]);
    expect(await sendExpoPushes([{ token: "fcm-token-0123456789", title: "Titre" }])).toEqual([
      { delivery: "failed", ticketId: null },
    ]);
    expect(calls).toHaveLength(0);
  });

  it("PUSH_MOCK=1: nothing leaves, each push counts as sent", async () => {
    vi.stubEnv("PUSH_MOCK", "1");
    vi.stubEnv("NEXT_PUBLIC_ENV", "local");
    vi.spyOn(console, "info").mockImplementation(() => {});
    const calls = mockFetch([]);
    expect(await sendExpoPushes([{ token: STORED, title: "Titre" }])).toEqual([
      { delivery: "sent", ticketId: null },
    ]);
    expect((await expoReceipts(["t1"])).size).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("PUSH_MOCK is ignored in production", async () => {
    vi.stubEnv("PUSH_MOCK", "1");
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    const calls = mockFetch([{ body: { data: [{ status: "ok", id: "t1" }] } }]);
    await sendExpoPushes([{ token: STORED, title: "Titre" }]);
    expect(calls).toHaveLength(1);
  });
});

describe("tickets and receipts of Expo", () => {
  it("DeviceNotRegistered: the device is to disable; any other error: logged, device kept", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(expoDelivery({ status: "ok", id: "t1" }, "ticket")).toBe("sent");
    expect(
      expoDelivery({ status: "error", details: { error: "DeviceNotRegistered" } }, "receipt"),
    ).toBe("invalid_token");
    for (const code of [
      "MessageTooBig",
      "MessageRateExceeded",
      "MismatchSenderId",
      "InvalidCredentials",
    ]) {
      expect(expoDelivery({ status: "error", details: { error: code } }, "receipt")).toBe("failed");
      expect(error).toHaveBeenCalledWith("[push] refused by Expo (receipt)", { code });
    }
    // The message of an error alone never disables a device.
    expect(expoDelivery({ status: "error", message: "DeviceNotRegistered" }, "ticket")).toBe(
      "failed",
    );
    expect(expoDelivery(null, "ticket")).toBe("failed");
    expect(expoErrorCode({ details: { error: 42 } })).toBeNull();
  });

  it("the receipts of the tickets, those that are ready only", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const calls = mockFetch([
      {
        body: {
          data: {
            t1: { status: "ok" },
            t2: { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
            t3: { status: "error", details: { error: "MessageRateExceeded" } },
          },
        },
      },
    ]);
    const receipts = await expoReceipts(["t1", "t2", "t3", "t4"]);
    expect(calls[0].url).toBe("https://exp.host/--/api/v2/push/getReceipts");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ ids: ["t1", "t2", "t3", "t4"] });
    expect([...receipts]).toEqual([
      ["t1", "sent"],
      ["t2", "invalid_token"],
      ["t3", "failed"],
    ]);
  });

  it("the receipts refused or unreachable: none read, never an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch([{ status: 500, body: { errors: [{ code: "INTERNAL_SERVER_ERROR" }] } }]);
    expect((await expoReceipts(["t1"])).size).toBe(0);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    expect((await expoReceipts(["t1"])).size).toBe(0);
  });
});
