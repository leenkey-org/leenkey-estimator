import { describe, expect, it, vi } from "vitest";
import { NATIVE_EVENT, shellMessageScript } from "@/core/native/bridge";
import { createRegistrationGate, listenToShell, setUpPush } from "@/core/native/push-setup";

// APP-01: when the page asks the shell for the push token of the phone
// (another account, the same account signed in again), and what it keeps of
// the answers of the shell.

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

/** A window of the bare minimum: listeners, and events dispatched by hand. */
function fakeWindow() {
  const listeners = new Set<(event: Event) => void>();
  return {
    target: {
      addEventListener: (type: string, listener: (event: Event) => void) => {
        if (type === NATIVE_EVENT) listeners.add(listener);
      },
      removeEventListener: (_type: string, listener: (event: Event) => void) => {
        listeners.delete(listener);
      },
    },
    listeners,
    /** Dispatches a detail as the shell does; true when a listener cancelled the event. */
    dispatch(detail: unknown): boolean {
      let prevented = false;
      const event = { detail, preventDefault: () => (prevented = true) };
      // @ts-expect-error: only what the listener reads of an event.
      for (const listener of listeners) listener(event);
      return prevented;
    },
  };
}

const TOKEN = "ExponentPushToken[abcdefghijklmnopqrstuv]";

describe("setUpPush", () => {
  it("announces the sign-in, then keeps each token the shell answers with", () => {
    const page = fakeWindow();
    const announce = vi.fn(() => true);
    const tokens: string[] = [];
    const stop = setUpPush(page.target, announce, (token) => tokens.push(token));
    expect(announce).toHaveBeenCalledTimes(1);
    expect(page.dispatch(JSON.stringify({ type: "push-token", token: TOKEN }))).toBe(true);
    // The same token again (the shell answered twice): given once.
    page.dispatch(JSON.stringify({ type: "push-token", token: TOKEN }));
    page.dispatch(JSON.stringify({ type: "push-token", token: TOKEN.replace("abc", "xyz") }));
    expect(tokens).toEqual([TOKEN, TOKEN.replace("abc", "xyz")]);
    stop?.();
    expect(page.listeners.size).toBe(0);
  });

  it("the shell cannot be reached: nothing listens, the gate can open again", () => {
    const page = fakeWindow();
    expect(setUpPush(page.target, () => false, vi.fn())).toBeNull();
    expect(page.listeners.size).toBe(0);
  });

  it("anything that is not a push token of the contract is ignored", () => {
    const page = fakeWindow();
    const onToken = vi.fn();
    setUpPush(page.target, () => true, onToken);
    for (const detail of [
      JSON.stringify({ type: "push-token", token: "fcm-token-0123456789" }),
      JSON.stringify({ type: "push-token", token: `${TOKEN}<script>` }),
      JSON.stringify({ type: "push-token" }),
      JSON.stringify({ type: "open", path: "/messages" }),
      { type: "push-token", token: TOKEN },
      "pas du JSON",
      null,
    ]) {
      expect(page.dispatch(detail)).toBe(false);
    }
    expect(onToken).not.toHaveBeenCalled();
  });
});

describe("listenToShell", () => {
  it("cancels the event only when the page handled the message", () => {
    const page = fakeWindow();
    const seen: string[] = [];
    listenToShell(page.target, (message) => {
      seen.push(message.type);
      return message.type === "open";
    });
    expect(page.dispatch(JSON.stringify({ type: "open", path: "/messages/c1" }))).toBe(true);
    expect(page.dispatch(JSON.stringify({ type: "push-token", token: TOKEN }))).toBe(false);
    expect(page.dispatch(JSON.stringify({ type: "open", path: "//evil.example" }))).toBe(false);
    expect(seen).toEqual(["open", "push-token"]);
  });

  it("the script of the shell reaches the listener, and loads the page itself when nobody handles it", () => {
    const run = (handled: boolean) => {
      const assigned: string[] = [];
      const fake = {
        dispatchEvent: (event: { detail: string; defaultPrevented: boolean }) => {
          expect(JSON.parse(event.detail)).toEqual({
            type: "open",
            path: "/messages/c1?x=</script>",
          });
          return !handled;
        },
        location: { assign: (path: string) => assigned.push(path) },
      };
      class FakeEvent {
        detail: string;
        constructor(
          public type: string,
          init: { detail: string },
        ) {
          this.detail = init.detail;
        }
      }
      const script = shellMessageScript({ type: "open", path: "/messages/c1?x=</script>" });
      // Never a closing tag in what the shell injects.
      expect(script).not.toContain("</script>");
      new Function("window", "CustomEvent", script)(fake, FakeEvent);
      return assigned;
    };
    expect(run(true)).toEqual([]);
    expect(run(false)).toEqual(["/messages/c1?x=</script>"]);
  });
});
