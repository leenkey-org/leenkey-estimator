import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Security audit of 2026-12-10, finding S-04: the session cookies of Supabase
// Auth were set without Secure (@supabase/ssr does not set it). Secure now
// outside the local stack, for the server, the middleware and the browser.

vi.mock("server-only", () => ({}));

const created: Array<{ kind: string; options: { cookieOptions?: Record<string, unknown> } }> = [];
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: never) => {
    created.push({ kind: "server", options });
    return { auth: { getUser: async () => ({ data: { user: null } }) } };
  },
  createBrowserClient: (_url: string, _key: string, options: never) => {
    created.push({ kind: "browser", options });
    return {};
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

describe("session cookies", () => {
  beforeEach(() => {
    created.length = 0;
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("are Secure outside the local stack, never on it", async () => {
    const { sessionCookieOptions } = await import("@/lib/supabase/config");
    expect(sessionCookieOptions("production").secure).toBe(true);
    expect(sessionCookieOptions("staging").secure).toBe(true);
    expect(sessionCookieOptions("local").secure).toBe(false);
    expect(sessionCookieOptions("production").sameSite).toBe("lax");
  });

  it("the three clients of the session use them", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    const { createClient: serverClient } = await import("@/lib/supabase/server");
    const { createClient: browserClient } = await import("@/lib/supabase/client");
    const { updateSession } = await import("@/lib/supabase/middleware");
    await serverClient();
    browserClient();
    const request = {
      cookies: { getAll: () => [{ name: "sb-x-auth-token", value: "v" }], set: () => {} },
      headers: new Headers(),
    };
    await updateSession(request as never, () => new Headers());
    expect(created.map((c) => c.kind).sort()).toEqual(["browser", "server", "server"]);
    for (const client of created) expect(client.options.cookieOptions?.secure).toBe(true);
  });
});
