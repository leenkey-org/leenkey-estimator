import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Limits of requests per address (L1-38): the same numbers in the code and in
// SQL, the keys derived as the base derives its own, an address known by a
// keyed hash, the security headers of every response.

vi.mock("server-only", () => ({}));

// The base, through the public client only: never the client of the session.
const rpc = vi.fn();
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => {
    throw new Error("the limits never read the session of the visitor");
  },
}));

// The second one adds the bucket « document » (2026-11-26), the third « notary » (2026-12-10),
// the fourth « mfa » (2026-12-18), the fifth « notary_send » (2026-12-30).
const migration = [
  "supabase/migrations/20261108160000_rate_limits.sql",
  "supabase/migrations/20261126150000_billing_documents.sql",
  "supabase/migrations/20261212110000_notary_transmissions.sql",
  "supabase/migrations/20261218100000_two_factor.sql",
  "supabase/migrations/20261230110000_notary_email_throttle.sql",
]
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");

describe("limits of requests", () => {
  it("are the same in the code and in SQL", async () => {
    const { RATE_LIMITS } = await import("@/lib/rate-limit");
    for (const [bucket, { limit, windowSeconds }] of Object.entries(RATE_LIMITS)) {
      expect(migration).toContain(
        `when '${bucket}' then v_limit := ${limit}; v_seconds := ${windowSeconds};`,
      );
    }
  });

  it("the key of the server, derived from the secret of the jobs as the SQL derives its own", async () => {
    const { rateLimitKeys } = await import("@/lib/rate-limit");
    expect(rateLimitKeys("")).toBeNull();
    const keys = rateLimitKeys("a-secret");
    expect(keys?.serverKey).toBe(
      createHmac("sha256", "a-secret").update("leenkey:rate-limit:server").digest("hex"),
    );
    expect(migration).toContain(
      "extensions.hmac('leenkey:rate-limit:server', s.decrypted_secret, 'sha256')",
    );
    expect(keys?.hashKey).not.toBe(keys?.serverKey);
  });

  it("an address by a keyed hash, per bucket, an IPv6 one by its /64", async () => {
    const { rateKey } = await import("@/lib/rate-limit");
    const key = "k".repeat(64);
    const one = rateKey(key, "signup", "203.0.113.7");
    expect(one).toMatch(/^[0-9a-f]{64}$/);
    expect(one).not.toBe(rateKey(key, "contact", "203.0.113.7"));
    expect(one).not.toBe(rateKey("o".repeat(64), "signup", "203.0.113.7"));
    expect(rateKey(key, "signup", "2001:db8:0:1::1")).toBe(
      rateKey(key, "signup", "2001:db8:0:1:ffff::2"),
    );
  });

  it("lets a request through without an address (local, tests)", async () => {
    const { allowRequest } = await import("@/lib/rate-limit");
    await expect(allowRequest("signin", new Headers())).resolves.toBe(true);
  });

  describe("with an address and the secret", () => {
    const from = new Headers({ "x-real-ip": "203.0.113.7" });
    beforeEach(() => {
      vi.stubEnv("CRON_SECRET", "a-secret");
      rpc.mockReset();
    });
    afterEach(() => vi.unstubAllEnvs());

    it("counts through the public client, a cookie of session never in the way", async () => {
      const { allowRequest, rateKey, rateLimitKeys } = await import("@/lib/rate-limit");
      rpc.mockResolvedValueOnce({ data: true, error: null });
      await expect(allowRequest("contact", from)).resolves.toBe(true);
      const keys = rateLimitKeys("a-secret");
      expect(rpc).toHaveBeenCalledWith("rate_limit_hit", {
        p_server: keys?.serverKey,
        p_bucket: "contact",
        p_key: rateKey(keys?.hashKey ?? "", "contact", "203.0.113.7"),
        p_count: true,
      });
      rpc.mockResolvedValueOnce({ data: false, error: null });
      await expect(allowRequest("contact", from)).resolves.toBe(false);
    });

    it("a sign-in is checked without counting", async () => {
      const { allowRequest } = await import("@/lib/rate-limit");
      rpc.mockResolvedValueOnce({ data: true, error: null });
      await allowRequest("signin", from, { count: false });
      expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_bucket: "signin", p_count: false });
    });

    it("lets the request through when the base does not answer", async () => {
      const { allowRequest } = await import("@/lib/rate-limit");
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST301", message: "x" } });
      await expect(allowRequest("signup", from)).resolves.toBe(true);
      expect(log).toHaveBeenCalledWith("[rate-limit] count failed", {
        bucket: "signup",
        code: "PGRST301",
      });
      log.mockRestore();
    });

    // S-18 (docs/SECURITE.md, 2026-12-27): the codes of the two-factor authentication.
    it("an account: lets through when the base does not answer, unless the bucket fails closed", async () => {
      const { allowAccount } = await import("@/lib/rate-limit");
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      rpc.mockResolvedValue({ data: null, error: { code: "PGRST301", message: "x" } });
      await expect(allowAccount("document", "account-1")).resolves.toBe(true);
      await expect(allowAccount("mfa", "account-1", { failClosed: true })).resolves.toBe(false);
      expect(log).toHaveBeenLastCalledWith("[rate-limit] count failed", {
        bucket: "mfa",
        code: "PGRST301",
        closed: true,
      });
      rpc.mockResolvedValue({ data: true, error: null });
      await expect(allowAccount("mfa", "account-1", { failClosed: true })).resolves.toBe(true);
      expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({ p_bucket: "mfa", p_count: true });
      log.mockRestore();
    });

    it("a right code gives its count back, with the session of the account and the key of the server", async () => {
      const { allowAccount, refundAccount, rateLimitKeys } = await import("@/lib/rate-limit");
      rpc.mockResolvedValueOnce({ data: true, error: null });
      await allowAccount("mfa", "account-1", { failClosed: true });
      const counted = rpc.mock.calls[0]?.[1] as { p_key: string };
      const session = { rpc: vi.fn().mockResolvedValue({ error: null }) };
      await refundAccount(session as never, "mfa", "account-1");
      expect(session.rpc).toHaveBeenCalledWith("rate_limit_refund", {
        p_server: rateLimitKeys("a-secret")?.serverKey,
        p_bucket: "mfa",
        // The same key as the count.
        p_key: counted.p_key,
      });
      // Never through the public client: the function is not open to a visitor.
      expect(rpc).toHaveBeenCalledTimes(1);
    });

    it("a refund that fails never throws; a base without the function yet says nothing", async () => {
      const { refundAccount } = await import("@/lib/rate-limit");
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const session = { rpc: vi.fn().mockResolvedValue({ error: { code: "PGRST202" } }) };
      await expect(refundAccount(session as never, "mfa", "account-1")).resolves.toBeUndefined();
      expect(log).not.toHaveBeenCalled();
      session.rpc.mockResolvedValue({ error: { code: "42501" } });
      await expect(refundAccount(session as never, "mfa", "account-1")).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith("[rate-limit] refund failed", {
        bucket: "mfa",
        code: "42501",
      });
      log.mockRestore();
    });
  });

  it("without the secret, nothing is refunded (nothing was counted)", async () => {
    const { refundAccount } = await import("@/lib/rate-limit");
    const session = { rpc: vi.fn() };
    await refundAccount(session as never, "mfa", "account-1");
    expect(session.rpc).not.toHaveBeenCalled();
  });
});

describe("security headers", () => {
  it("are sent with every response", async () => {
    const { default: config, SECURITY_HEADERS } = await import("@/next.config");
    const rules = await config.headers?.();
    // First for every response; the PDF served inline then relax object-src
    // alone (tests/unit/security/pdf-headers.test.ts).
    expect(rules?.[0]).toEqual({ source: "/:path*", headers: [...SECURITY_HEADERS] });
    const byKey = Object.fromEntries(SECURITY_HEADERS.map((header) => [header.key, header.value]));
    expect(byKey["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(byKey["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(byKey["Strict-Transport-Security"]).toMatch(/^max-age=\d+$/);
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(byKey["Permissions-Policy"]).toContain("camera=()");
  });
});
