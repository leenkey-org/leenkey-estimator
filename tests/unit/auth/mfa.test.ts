import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assuranceOf,
  mfaExemptPath,
  mfaNextPath,
  mfaStep,
  mfaVerifyPath,
  staffMfaMandatory,
  tokenAssuranceLevel,
  verifiedTotpFactorId,
  MFA_RESET_PATH,
  MFA_VERIFY_PATH,
} from "@/core/auth/mfa";
import { ROUTES } from "@/leenkey/navigation/spaces";
import { twoFactorCodeSchema, twoFactorEnrollSchema } from "@/lib/validations/two-factor";

// Two-factor authentication (DECISIONS.md 2026-12-18): what a session still
// owes, decided from the level of its token and the factors of the account.

/** An access token as Supabase Auth signs it; only its payload is read. */
function token(claims: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.signature`;
}

const verified = { id: "f-1", status: "verified", factor_type: "totp" };
const unverified = { id: "f-2", status: "unverified", factor_type: "totp" };

describe("level of a session", () => {
  it("is read in the token", () => {
    expect(tokenAssuranceLevel(token({ sub: "u", aal: "aal1" }))).toBe("aal1");
    expect(tokenAssuranceLevel(token({ sub: "u", aal: "aal2" }))).toBe("aal2");
    // A payload whose base64url needs padding, with characters of the URL alphabet.
    expect(tokenAssuranceLevel(token({ sub: "üñí-?>", aal: "aal2", x: "~~~" }))).toBe("aal2");
  });

  it("is the lowest when the token says nothing readable", () => {
    expect(tokenAssuranceLevel(null)).toBeNull();
    expect(tokenAssuranceLevel("")).toBeNull();
    expect(tokenAssuranceLevel("not-a-token")).toBeNull();
    expect(tokenAssuranceLevel("a.%%%.c")).toBeNull();
    expect(tokenAssuranceLevel(token({ sub: "u" }))).toBeNull();
    expect(tokenAssuranceLevel(token({ aal: "aal3" }))).toBeNull();
    expect(tokenAssuranceLevel(token({ aal: true }))).toBeNull();
  });

  it("an account is enrolled once a factor is verified", () => {
    expect(assuranceOf(token({ aal: "aal1" }), [])).toEqual({ level: "aal1", enrolled: false });
    expect(assuranceOf(token({ aal: "aal1" }), undefined).enrolled).toBe(false);
    expect(assuranceOf(token({ aal: "aal1" }), [unverified]).enrolled).toBe(false);
    expect(assuranceOf(token({ aal: "aal1" }), [unverified, verified])).toEqual({
      level: "aal1",
      enrolled: true,
    });
  });

  it("the authenticator app to challenge is the verified one", () => {
    expect(verifiedTotpFactorId([unverified, verified])).toBe("f-1");
    expect(verifiedTotpFactorId([unverified])).toBeNull();
    expect(
      verifiedTotpFactorId([{ id: "p", status: "verified", factor_type: "phone" }]),
    ).toBeNull();
    expect(verifiedTotpFactorId(null)).toBeNull();
  });
});

describe("what a session still owes", () => {
  const cases: Array<[string, boolean, "aal1" | "aal2" | null, boolean, string]> = [
    // who, enrolled, level, mandatory, step
    ["a seller without a factor", false, "aal1", false, "none"],
    ["a seller without a factor, token without level", false, null, false, "none"],
    ["a seller enrolled, password only", true, "aal1", false, "verify"],
    ["a seller enrolled, token without level", true, null, false, "verify"],
    ["a seller enrolled, code given", true, "aal2", false, "none"],
    ["an admin without a factor", false, "aal1", true, "enroll"],
    ["an admin without a factor, whatever the level", false, "aal2", true, "enroll"],
    ["an admin enrolled, password only", true, "aal1", true, "verify"],
    ["an admin enrolled, code given", true, "aal2", true, "none"],
  ];
  it.each(cases)("%s", (_who, enrolled, level, mandatory, step) => {
    expect(mfaStep({ enrolled, level }, { mandatory })).toBe(step);
  });
});

describe("mandatory for the team", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("always, except on the local stack with ADMIN_2FA_OPTIONAL=1", () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    vi.stubEnv("ADMIN_2FA_OPTIONAL", "");
    expect(staffMfaMandatory()).toBe(true);
    vi.stubEnv("ADMIN_2FA_OPTIONAL", "1");
    expect(staffMfaMandatory()).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_ENV", "staging");
    expect(staffMfaMandatory()).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_ENV", "local");
    expect(staffMfaMandatory()).toBe(false);
    vi.stubEnv("ADMIN_2FA_OPTIONAL", "true");
    expect(staffMfaMandatory()).toBe(true);
  });
});

describe("paths of the verification step", () => {
  it("keeps where the sign-in was going, never another site", () => {
    expect(mfaVerifyPath("/vendeur/biens?tri=date")).toBe(
      `${MFA_VERIFY_PATH}?next=${encodeURIComponent("/vendeur/biens?tri=date")}`,
    );
    expect(mfaVerifyPath(null)).toBe(MFA_VERIFY_PATH);
    expect(mfaVerifyPath("https://evil.example")).toBe(MFA_VERIFY_PATH);
    expect(mfaVerifyPath("//evil.example")).toBe(MFA_VERIFY_PATH);
    // Never back to a page of the sign-in itself.
    expect(mfaVerifyPath("/connexion/verification?next=/admin")).toBe(MFA_VERIFY_PATH);
  });

  it("the new password of a reset link is the only page of the sign-in kept", () => {
    expect(mfaVerifyPath(MFA_RESET_PATH)).toBe(
      `${MFA_VERIFY_PATH}?next=${encodeURIComponent(MFA_RESET_PATH)}`,
    );
    expect(mfaNextPath(MFA_RESET_PATH, "/vendeur")).toBe(MFA_RESET_PATH);
    expect(mfaNextPath("/reinitialiser/autre", "/vendeur")).toBe("/vendeur");
    expect(mfaNextPath("/admin/annonces", "/vendeur")).toBe("/admin/annonces");
    expect(mfaNextPath("https://evil.example/reinitialiser", "/vendeur")).toBe("/vendeur");
    expect(mfaNextPath(undefined, "/acquereur")).toBe("/acquereur");
  });

  it("a session that owes its code opens the step and the email links only", () => {
    for (const path of [
      MFA_VERIFY_PATH,
      "/auth/confirm",
      "/confirmation",
      "/confirmation/adresse",
    ]) {
      expect(mfaExemptPath(path)).toBe(true);
    }
    for (const path of [
      "/",
      "/connexion",
      "/compte",
      "/admin",
      "/recherche",
      "/reinitialiser",
      "/connexion/verification/autre",
      "/authentique",
    ]) {
      expect(mfaExemptPath(path)).toBe(false);
    }
  });

  it("the setup page of the team is the one of the account", async () => {
    vi.doMock("server-only", () => ({}));
    const { MFA_ENROLL_PATH } = await import("@/core/auth/session");
    expect(MFA_ENROLL_PATH).toBe(ROUTES.accountTwoFactor);
  });
});

describe("the code of the authenticator app", () => {
  const code = (value: unknown) => twoFactorCodeSchema.safeParse({ code: value });

  it("is six digits, with or without the spaces the app shows", () => {
    expect(code("123456")).toMatchObject({ success: true, data: { code: "123456" } });
    expect(code("123 456")).toMatchObject({ success: true, data: { code: "123456" } });
    expect(code(" 0 0 0 0 0 0 ")).toMatchObject({ success: true, data: { code: "000000" } });
  });

  it("anything else is refused with its reason", () => {
    const message = (value: unknown) => {
      const parsed = code(value);
      return parsed.success ? null : parsed.error.issues[0]?.message;
    };
    expect(message("")).toBe("Indiquez le code à 6 chiffres.");
    expect(message("   ")).toBe("Indiquez le code à 6 chiffres.");
    expect(message(undefined)).toBe("Indiquez le code à 6 chiffres.");
    expect(message("12345")).toBe("Le code compte 6 chiffres.");
    expect(message("1234567")).toBe("Le code compte 6 chiffres.");
    expect(message("12345a")).toBe("Le code compte 6 chiffres.");
    expect(message("１２３４５６")).toBe("Le code compte 6 chiffres.");
    expect(message("12-34-56")).toBe("Le code compte 6 chiffres.");
  });

  it("the destination never blocks the form", () => {
    expect(twoFactorCodeSchema.safeParse({ code: "123456", next: 42 })).toMatchObject({
      success: true,
      data: { next: undefined },
    });
  });

  it("the setup also names its factor", () => {
    const factorId = "34e770dd-9ff9-416c-87fa-43b31d7ef225";
    expect(twoFactorEnrollSchema.safeParse({ factorId, code: "654321" }).success).toBe(true);
    const bad = twoFactorEnrollSchema.safeParse({ factorId: "x", code: "654321" });
    expect(bad.success).toBe(false);
  });
});
