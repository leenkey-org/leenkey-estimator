import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// S-17 and S-19 (docs/SECURITE.md, 2026-12-27): « Retirer la double
// authentification » never touches an account of the team, writes its
// request in audit_log before it removes anything, removes nothing when the
// request is refused, and confirms only a removal that is complete. The
// database is tested in supabase/tests/rls_two_factor.sql.

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/auth/session", () => ({
  getProfile: async () => ({ id: ADMIN, firstName: "Cédric", roles: ["admin"] }),
}));
const emailTwoFactorChanged = vi.fn(async () => "sent");
vi.mock("@/leenkey/account/two-factor-emails", () => ({ emailTwoFactorChanged }));
// The rest of the back office actions: not called here.
vi.mock("@/leenkey/billing/credit-notes", () => ({ recordCreditNotes: vi.fn() }));
vi.mock("@/leenkey/billing/refund-emails", () => ({ emailCreditNotes: vi.fn() }));
vi.mock("@/leenkey/billing/withdrawal-open", () => ({ openWithdrawal: vi.fn() }));
vi.mock("@/leenkey/admin/listing-emails", () => ({ emailSellerAboutDecision: vi.fn() }));
vi.mock("@/leenkey/admin/rejection-draft", () => ({ draftRejectionReason: vi.fn() }));

const ADMIN = "00000000-0000-4000-a000-0000000000ad";
const TARGET = "00000000-0000-4000-a000-00000000000a";

/** Every call, in order: what was written before what. */
const calls: string[] = [];
let targetRoles: string[] = ["seller"];
let beginError: { code: string } | null = null;
let confirmError: { code: string } | null = null;
let deleteFails: string[] = [];
let factors = [
  { id: "f-verified", status: "verified" },
  { id: "f-pending", status: "unverified" },
];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (name: string) => {
      calls.push(name);
      if (name === "admin_user_contact") {
        return { data: [{ email: "alice@example.test" }], error: null };
      }
      if (name === "admin_mfa_removal_begin") return { data: 1, error: beginError };
      if (name === "admin_mfa_removed") return { data: null, error: confirmError };
      throw new Error(`unexpected rpc ${name}`);
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { first_name: "Alice", roles: targetRoles },
            error: null,
          }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        mfa: {
          listFactors: async () => {
            calls.push("listFactors");
            return { data: { factors }, error: null };
          },
          deleteFactor: async ({ id }: { id: string }) => {
            calls.push(`deleteFactor ${id}`);
            return { error: deleteFails.includes(id) ? { code: "unexpected_failure" } : null };
          },
        },
      },
    },
  }),
}));

beforeEach(() => {
  calls.length = 0;
  targetRoles = ["seller"];
  beginError = null;
  confirmError = null;
  deleteFails = [];
  factors = [
    { id: "f-verified", status: "verified" },
    { id: "f-pending", status: "unverified" },
  ];
  emailTwoFactorChanged.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const remove = async () =>
  (await import("@/leenkey/admin/actions")).removeTwoFactor({ profileId: TARGET });

describe("« Retirer la double authentification »", () => {
  it("the request is written before the factors go, the removal confirmed after", async () => {
    expect(await remove()).toEqual({ ok: true, data: { removed: 1, email: "sent" } });
    const begin = calls.indexOf("admin_mfa_removal_begin");
    const firstDelete = calls.findIndex((call) => call.startsWith("deleteFactor"));
    expect(begin).toBeGreaterThan(-1);
    expect(begin).toBeLessThan(firstDelete);
    expect(calls.slice(firstDelete)).toEqual([
      "deleteFactor f-verified",
      "deleteFactor f-pending",
      "admin_mfa_removed",
    ]);
    expect(emailTwoFactorChanged).toHaveBeenCalledTimes(1);
  });

  it("an account of the team: refused before any call to Supabase Auth", async () => {
    targetRoles = ["buyer", "admin"];
    expect(await remove()).toEqual({ ok: false, error: "team" });
    expect(calls).not.toContain("listFactors");
    expect(calls.some((call) => call.startsWith("deleteFactor"))).toBe(false);
  });

  it("an account of the team for the database only (roles changed meanwhile): nothing removed", async () => {
    beginError = { code: "LKM01" };
    expect(await remove()).toEqual({ ok: false, error: "team" });
    expect(calls.some((call) => call.startsWith("deleteFactor"))).toBe(false);
    expect(calls).not.toContain("admin_mfa_removed");
  });

  it.each([
    ["42501", "forbidden"],
    ["LKM02", "none"],
    ["57014", "unavailable"],
  ])("the request refused (%s): nothing removed, nobody told", async (code, error) => {
    beginError = { code };
    expect(await remove()).toEqual({ ok: false, error });
    expect(calls.some((call) => call.startsWith("deleteFactor"))).toBe(false);
    expect(calls).not.toContain("admin_mfa_removed");
    expect(emailTwoFactorChanged).not.toHaveBeenCalled();
  });

  it("a removal that stopped halfway is not confirmed", async () => {
    deleteFails = ["f-verified"];
    expect(await remove()).toEqual({ ok: false, error: "unavailable" });
    expect(calls).toContain("admin_mfa_removal_begin");
    expect(calls).not.toContain("admin_mfa_removed");
    expect(emailTwoFactorChanged).not.toHaveBeenCalled();
  });

  it("no verified factor: nothing requested", async () => {
    factors = [{ id: "f-pending", status: "unverified" }];
    expect(await remove()).toEqual({ ok: false, error: "none" });
    expect(calls).not.toContain("admin_mfa_removal_begin");
  });

  it("a base without the request yet: the order of before, written afterwards", async () => {
    beginError = { code: "PGRST202" };
    expect(await remove()).toEqual({ ok: true, data: { removed: 1, email: "sent" } });
    expect(calls.at(-1)).toBe("admin_mfa_removed");
  });
});

describe("the migration of S-17 and S-19", () => {
  const sql = readFileSync("supabase/migrations/20261230120000_admin_requires_aal2.sql", "utf8");

  it("the obligation is on by default and open to no role", () => {
    expect(sql).toContain("required boolean not null default true");
    expect(sql).toContain(
      "insert into public.staff_mfa_settings (id, required) values (true, true);",
    );
    expect(sql).toContain(
      "revoke all on table public.staff_mfa_settings from public, anon, authenticated, service_role;",
    );
    expect(sql).not.toMatch(/set required = false/);
  });

  it("only the scripts of a local database lift it", () => {
    for (const script of ["scripts/db-seed.sh", "scripts/db-rls-test.sh"]) {
      expect(readFileSync(script, "utf8")).toContain(
        "update public.staff_mfa_settings set required = false",
      );
    }
    const seed = readFileSync("scripts/db-seed.sh", "utf8");
    const lift = seed.indexOf("update public.staff_mfa_settings set required = false");
    const guard = seed.lastIndexOf('if [ "$target" = local ]; then', lift);
    expect(guard).toBeGreaterThan(-1);
    expect(seed.slice(guard, lift)).toContain("*@127.0.0.1*|*@localhost*|*@postgres:*)");
    // Refuses any database that is not local before anything else.
    expect(readFileSync("scripts/db-rls-test.sh", "utf8")).toContain(
      'echo "db:rls-test only runs against a local database."; exit 1',
    );
  });

  it("is_admin() asks for a session at aal2 unless the obligation is lifted", () => {
    const body = sql.slice(sql.indexOf("create or replace function public.is_admin()"));
    expect(body.slice(0, body.indexOf("$$;"))).toContain(
      "->> 'aal', '') = 'aal2'\n         or not public.staff_mfa_required());",
    );
  });
});
