import { describe, expect, it, vi } from "vitest";
import { createRegistrationGate, setUpPush, type PushPlugin } from "@/core/native/push-setup";

// APP-01: the permission and the token of the phone, and when the token is
// given again (another account, the same account signed in again).

type Handler = ((token: { value: string }) => void) | ((failure: { error: string }) => void);

function plugin(receive: string, afterRequest = receive) {
  const handlers = new Map<string, Handler>();
  const fake = {
    checkPermissions: vi.fn(async () => ({ receive })),
    requestPermissions: vi.fn(async () => ({ receive: afterRequest })),
    addListener: vi.fn(async (event: "registration" | "registrationError", handler: Handler) => {
      handlers.set(event, handler);
      return { remove: async () => {} };
    }),
    register: vi.fn(async () => {
      const handler = handlers.get("registration") as
        | ((token: { value: string }) => void)
        | undefined;
      handler?.({ value: "fcm-token-0123456789" });
    }),
  };
  const typed: PushPlugin = fake;
  return { fake, typed };
}

describe("createRegistrationGate", () => {
  it("once per account while the signed-in layout stays; again after a sign-out", () => {
    const gate = createRegistrationGate();
    expect(gate.begin("alice")).toBe(true);
    expect(gate.begin("alice")).toBe(false);
    // Sign-out: the signed-in layout goes.
    gate.end("alice");
    expect(gate.begin("alice")).toBe(true);
    // Another account on the same phone.
    expect(gate.begin("bruno")).toBe(true);
    // The end of a layout of an earlier account does not clear the current one.
    gate.end("alice");
    expect(gate.begin("bruno")).toBe(false);
  });
});

describe("setUpPush", () => {
  it("asks the permission when the phone has not been asked, then gives the token", async () => {
    const { fake, typed } = plugin("prompt", "granted");
    const tokens: string[] = [];
    expect(await setUpPush(typed, { listening: false }, (t) => tokens.push(t), vi.fn())).toBe(true);
    expect(fake.requestPermissions).toHaveBeenCalledTimes(1);
    expect(tokens).toEqual(["fcm-token-0123456789"]);
  });

  it("refused: neither listener nor registration", async () => {
    const { fake, typed } = plugin("prompt", "denied");
    expect(await setUpPush(typed, { listening: false }, vi.fn(), vi.fn())).toBe(false);
    expect(fake.addListener).not.toHaveBeenCalled();
    expect(fake.register).not.toHaveBeenCalled();
  });

  it("already granted: no question; the listeners once, the token at each registration", async () => {
    const { fake, typed } = plugin("granted");
    const state = { listening: false };
    const tokens: string[] = [];
    await setUpPush(typed, state, (t) => tokens.push(t), vi.fn());
    await setUpPush(typed, state, (t) => tokens.push(t), vi.fn());
    expect(fake.requestPermissions).not.toHaveBeenCalled();
    expect(fake.addListener).toHaveBeenCalledTimes(2);
    expect(fake.register).toHaveBeenCalledTimes(2);
    expect(tokens).toHaveLength(2);
  });
});
