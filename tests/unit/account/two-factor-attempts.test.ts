import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// S-18 (docs/SECURITE.md, 2026-12-27): a code of the two-factor
// authentication is counted BEFORE it is verified (requests sent together
// never share a count), a count that fails refuses the attempt, a right code
// gives its count back, and the refusal of Supabase Auth's own limit
// (hook_mfa_verification_attempt) reads as the site's.

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
vi.mock("@/core/auth/session", () => ({
  getUser: async () => ({ id: "user-1", email: "a@example.test", factors: [] }),
}));
vi.mock("@/leenkey/account/two-factor-emails", () => ({ emailTwoFactorChanged: vi.fn() }));
// Only its type is read by the module under test.
vi.mock("@/leenkey/auth/actions", () => ({}));

const calls: string[] = [];
let allowed = true;
vi.mock("@/lib/rate-limit", () => ({
  allowAccount: async (bucket: string, account: string, options?: { failClosed?: boolean }) => {
    calls.push(`count ${bucket} ${account} closed=${options?.failClosed === true}`);
    return allowed;
  },
  refundAccount: async (_supabase: unknown, bucket: string, account: string) => {
    calls.push(`refund ${bucket} ${account}`);
  },
}));
let verifyError: { code: string; status?: number } | null = null;
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      mfa: {
        challengeAndVerify: async () => {
          calls.push("verify");
          return { error: verifyError };
        },
      },
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { first_name: "Alice" } }) }),
      }),
    }),
  }),
}));

const form = () => {
  const data = new FormData();
  data.set("factorId", "8f0a3a39-22e8-4a0e-9a7b-0d1f3f0d2a11");
  data.set("code", "123456");
  return data;
};
const confirm = async () =>
  (await import("@/leenkey/account/two-factor-actions")).confirmTwoFactorSetup(null, form());

beforeEach(() => {
  calls.length = 0;
  allowed = true;
  verifyError = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("a code of the two-factor authentication", () => {
  it("is counted before it is verified, and a right one gives its count back", async () => {
    await expect(confirm()).rejects.toBeInstanceOf(Redirect);
    expect(calls).toEqual(["count mfa user-1 closed=true", "verify", "refund mfa user-1"]);
  });

  it("a wrong one stays counted", async () => {
    verifyError = { code: "mfa_verification_failed" };
    const result = await confirm();
    expect(result).toMatchObject({ ok: false, fieldErrors: { code: expect.any(String) } });
    expect(calls).toEqual(["count mfa user-1 closed=true", "verify"]);
  });

  it("beyond the limit (or when the count fails): not verified at all", async () => {
    allowed = false;
    const { frTwoFactor } = await import("@/lib/i18n/sections/twoFactor");
    expect(await confirm()).toEqual({ ok: false, error: frTwoFactor.errors.tooManyAttempts });
    expect(calls).toEqual(["count mfa user-1 closed=true"]);
  });

  it.each(["mfa_verification_rejected", "over_request_rate_limit"])(
    "refused by Supabase Auth (%s): the same words, the count kept",
    async (code) => {
      verifyError = { code };
      const { frTwoFactor } = await import("@/lib/i18n/sections/twoFactor");
      expect(await confirm()).toEqual({ ok: false, error: frTwoFactor.errors.tooManyAttempts });
      expect(calls).toEqual(["count mfa user-1 closed=true", "verify"]);
    },
  );
});

describe("the code after the password (leenkey/auth/actions.ts)", () => {
  const source = readFileSync("leenkey/auth/actions.ts", "utf8");
  const body = source.slice(source.indexOf("export async function verifyTwoFactor("));

  it("counts before it verifies, never checks without counting, refunds a right code", () => {
    const count = body.indexOf('allowAccount("mfa", user.id, { failClosed: true })');
    const verify = body.indexOf("supabase.auth.mfa.challengeAndVerify(");
    const refund = body.indexOf('refundAccount(supabase, "mfa", user.id)');
    expect(count).toBeGreaterThan(-1);
    expect(count).toBeLessThan(verify);
    expect(verify).toBeLessThan(refund);
    expect(source).not.toContain('allowAccount("mfa", user.id, { count: false })');
    expect(body).toContain('error.code === "mfa_verification_rejected"');
  });
});

describe("the migration of S-18", () => {
  const sql = readFileSync("supabase/migrations/20261230130000_mfa_attempt_hook.sql", "utf8");

  it("the hook has the numbers of the site and answers Supabase Auth by a decision", async () => {
    const { RATE_LIMITS } =
      await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
    const { limit, windowSeconds } = RATE_LIMITS.mfa;
    expect(sql).toContain(`interval '${windowSeconds / 60} minutes' and v_failures >= ${limit}`);
    expect(sql).toContain("jsonb_build_object('decision', 'continue')");
    expect(sql).toContain("'decision', 'reject'");
  });

  it("only Supabase Auth calls it; the refund is not open to a visitor", () => {
    expect(sql).toContain(
      "revoke execute on function public.hook_mfa_verification_attempt(jsonb)\n  from public, anon, authenticated, service_role;",
    );
    expect(sql).toContain(
      "grant execute on function public.hook_mfa_verification_attempt(jsonb) to supabase_auth_admin;",
    );
    expect(sql).toContain(
      "revoke execute on function public.rate_limit_refund(text, text, text) from public, anon;",
    );
    expect(sql).toContain(
      "revoke all on table public.mfa_verification_failures from public, anon, authenticated;",
    );
  });

  it("the local stack switches the hook on", () => {
    const stack = readFileSync("scripts/local-stack.sh", "utf8");
    expect(stack).toContain("-e GOTRUE_HOOK_MFA_VERIFICATION_ATTEMPT_ENABLED=true");
    expect(stack).toContain(
      "GOTRUE_HOOK_MFA_VERIFICATION_ATTEMPT_URI=pg-functions://postgres/public/hook_mfa_verification_attempt",
    );
  });
});
