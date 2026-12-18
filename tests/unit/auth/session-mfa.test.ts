import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Two-factor authentication (DECISIONS.md 2026-12-18) in the helpers every
// page and server action reads the session with (core/auth/session.ts): a
// session that owes its code is nobody and reads no table; an admin who has
// not set the mandatory protection up is not an admin yet.

vi.mock("server-only", () => ({}));
// Without memoisation: each test has its own session.
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));

let path = "/admin/annonces";
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-lk-path": path }),
}));

type Factor = { id: string; status: string; factor_type: string };
let session: { aal: string; factors: Factor[] } | null = null;
let roles: string[] = ["seller"];
const tableReads: string[] = [];

const token = (aal: string) =>
  `h.${Buffer.from(JSON.stringify({ sub: "u-1", aal })).toString("base64url")}.s`;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: session ? { id: "u-1", email: "a@b.test", factors: session.factors } : null },
      }),
      getSession: async () => ({
        data: { session: session ? { access_token: token(session.aal) } : null },
      }),
    },
    from: (table: string) => {
      tableReads.push(table);
      const result =
        table === "profiles"
          ? { data: { id: "u-1", first_name: "Cédric", last_name: null, roles, deleted_at: null } }
          : { data: [{ document: "cgu", version: "x" }] };
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ ...result, error: null }),
        then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
      };
      return query;
    },
  }),
}));
// The terms are not the subject: every version accepted.
vi.mock("@/lib/legal/versions", () => ({
  LEGAL_VERSIONS: {},
  missingLegalDocuments: () => [],
  termsExempt: () => true,
}));

const verified: Factor = { id: "f-1", status: "verified", factor_type: "totp" };

async function redirectOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    if (error instanceof Redirect) return error.to;
    throw error;
  }
}

describe("session helpers and two-factor authentication", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    tableReads.length = 0;
    roles = ["seller"];
    path = "/vendeur/biens";
  });
  afterEach(() => vi.unstubAllEnvs());

  it("an account without a factor is signed in with its password", async () => {
    session = { aal: "aal1", factors: [] };
    const { getUser, getProfile, requireProfile } = await import("@/core/auth/session");
    expect((await getUser())?.id).toBe("u-1");
    expect((await getProfile())?.roles).toEqual(["seller"]);
    expect((await requireProfile()).id).toBe("u-1");
  });

  it("an enrolled account with its password alone is nobody, and reads no table", async () => {
    session = { aal: "aal1", factors: [verified] };
    const { getUser, getProfile, getAuthSession, owesMfaCode, requireProfile } =
      await import("@/core/auth/session");
    expect(await getUser()).toBeNull();
    expect(await getProfile()).toBeNull();
    expect(await owesMfaCode()).toBe(true);
    // The verification step still knows who is there.
    expect((await getAuthSession())?.user.id).toBe("u-1");
    expect(await redirectOf(requireProfile)).toBe(
      `/connexion/verification?next=${encodeURIComponent("/vendeur/biens")}`,
    );
    expect(tableReads).toEqual([]);
  });

  it("the same account once its code is given is signed in", async () => {
    session = { aal: "aal2", factors: [verified] };
    const { getUser, owesMfaCode, requireProfile } = await import("@/core/auth/session");
    expect(await owesMfaCode()).toBe(false);
    expect((await getUser())?.id).toBe("u-1");
    expect((await requireProfile()).roles).toEqual(["seller"]);
  });

  it("an admin without a factor is not an admin yet: sent to the setup", async () => {
    session = { aal: "aal1", factors: [] };
    roles = ["admin"];
    path = "/admin/utilisateurs?filtre=vendeurs";
    const { getProfile, requireAdmin } = await import("@/core/auth/session");
    const profile = await getProfile();
    // What the guards of the actions of the back office read.
    expect(profile?.roles).toEqual([]);
    expect(profile?.mfaEnrollmentRequired).toBe(true);
    expect(await redirectOf(requireAdmin)).toBe(
      `/compte/double-authentification?obligatoire=1&next=${encodeURIComponent(path)}`,
    );
  });

  it("an admin who also sells keeps the seller space meanwhile", async () => {
    session = { aal: "aal1", factors: [] };
    roles = ["seller", "admin"];
    const { getProfile } = await import("@/core/auth/session");
    expect((await getProfile())?.roles).toEqual(["seller"]);
  });

  it("an enrolled admin with the password alone gives the code first", async () => {
    session = { aal: "aal1", factors: [verified] };
    roles = ["admin"];
    path = "/admin";
    const { requireAdmin } = await import("@/core/auth/session");
    expect(await redirectOf(requireAdmin)).toBe("/connexion/verification?next=%2Fadmin");
  });

  it("an enrolled admin at aal2 opens the back office", async () => {
    session = { aal: "aal2", factors: [verified] };
    roles = ["admin"];
    path = "/admin";
    const { requireAdmin } = await import("@/core/auth/session");
    const profile = await requireAdmin();
    expect(profile.roles).toEqual(["admin"]);
    expect(profile.mfaEnrollmentRequired).toBeUndefined();
  });

  it("a seller is never asked to set it up, and never opens the back office", async () => {
    session = { aal: "aal1", factors: [] };
    path = "/admin";
    const { requireAdmin } = await import("@/core/auth/session");
    await expect(requireAdmin()).rejects.toThrow("not found");
  });

  it("on the local stack, ADMIN_2FA_OPTIONAL=1 lets the admin of the seed in", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "local");
    vi.stubEnv("ADMIN_2FA_OPTIONAL", "1");
    session = { aal: "aal1", factors: [] };
    roles = ["admin"];
    path = "/admin";
    const { requireAdmin } = await import("@/core/auth/session");
    expect((await requireAdmin()).roles).toEqual(["admin"]);
  });

  it("nobody signed in", async () => {
    session = null;
    const { getUser, owesMfaCode, requireProfile } = await import("@/core/auth/session");
    expect(await getUser()).toBeNull();
    expect(await owesMfaCode()).toBe(false);
    expect(await redirectOf(requireProfile)).toBe(
      `/connexion?next=${encodeURIComponent("/vendeur/biens")}`,
    );
  });
});
