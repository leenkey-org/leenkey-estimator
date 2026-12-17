import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isAuthorized, isExemptPath, safeEqual } from "@/core/auth/basic-auth";
import { middleware } from "@/middleware";

const basic = (user: string, password: string) => `Basic ${btoa(`${user}:${password}`)}`;
const request = (path: string, authorization?: string) =>
  new NextRequest(`https://leenkey-v2.vercel.app${path}`, {
    headers: authorization ? { authorization } : {},
  });

describe("basic auth helpers", () => {
  it("compares strings exactly", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });

  it("accepts only the right user and password", () => {
    expect(
      isAuthorized(basic("leenkey", "s3cret:with:colons"), "leenkey", "s3cret:with:colons"),
    ).toBe(true);
    expect(isAuthorized(basic("leenkey", "wrong"), "leenkey", "s3cret")).toBe(false);
    expect(isAuthorized(basic("other", "s3cret"), "leenkey", "s3cret")).toBe(false);
    expect(isAuthorized("Bearer token", "leenkey", "s3cret")).toBe(false);
    expect(isAuthorized("Basic %%%", "leenkey", "s3cret")).toBe(false);
    expect(isAuthorized(null, "leenkey", "s3cret")).toBe(false);
  });

  it("exempts only webhooks, crons, the files of the mobile application and the email logo", () => {
    // A mail client fetches the logo of the emails without the password.
    expect(isExemptPath("/brand/logo-email.png")).toBe(true);
    expect(isExemptPath("/brand/logo.svg")).toBe(false);
    expect(isExemptPath("/brand/logo-email.png/x")).toBe(false);
    // And the icons of the email to the notary, nothing else of public/emails.
    expect(isExemptPath("/emails/icon-lock.png")).toBe(true);
    expect(isExemptPath("/emails/other.png")).toBe(false);
    expect(isExemptPath("/api/webhooks/stripe")).toBe(true);
    expect(isExemptPath("/api/cron/ping-db")).toBe(true);
    expect(isExemptPath("/.well-known/apple-app-site-association")).toBe(true);
    expect(isExemptPath("/.well-known/assetlinks.json")).toBe(true);
    expect(isExemptPath("/api/estimate")).toBe(false);
    expect(isExemptPath("/api/cronjob")).toBe(false);
    expect(isExemptPath("/well-known/assetlinks.json")).toBe(false);
    expect(isExemptPath("/.well-known/security.txt")).toBe(false);
    expect(isExemptPath("/.well-known/assetlinks.json/x")).toBe(false);
    expect(isExemptPath("/.well-known/")).toBe(false);
  });
});

describe("middleware", () => {
  afterEach(() => vi.unstubAllEnvs());

  const staging = () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "staging");
    vi.stubEnv("PREPROD_USER", "leenkey");
    vi.stubEnv("PREPROD_PASSWORD", "s3cret");
  };

  it("asks for credentials on the preprod", async () => {
    staging();
    const res = await middleware(request("/estimer"));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Basic");
  });

  it("lets the right credentials through, with noindex", async () => {
    staging();
    const res = await middleware(request("/estimer", basic("leenkey", "s3cret")));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("never blocks webhooks and crons", async () => {
    staging();
    expect((await middleware(request("/api/webhooks/stripe"))).status).toBe(200);
    expect((await middleware(request("/api/cron/ping-db"))).status).toBe(200);
  });

  it("lets Apple and Android read the files of the mobile application (APP-01)", async () => {
    staging();
    for (const path of [
      "/.well-known/apple-app-site-association",
      "/.well-known/assetlinks.json",
    ]) {
      expect((await middleware(request(path))).status).toBe(200);
    }
  });

  it("stays open on the preprod while the credentials are not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "staging");
    vi.stubEnv("PREPROD_USER", "");
    vi.stubEnv("PREPROD_PASSWORD", "");
    expect((await middleware(request("/"))).status).toBe(200);
  });

  it("is open and indexable in production", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    vi.stubEnv("PREPROD_USER", "leenkey");
    vi.stubEnv("PREPROD_PASSWORD", "s3cret");
    const res = await middleware(request("/"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBeNull();
  });

  it("sends signed-out visitors of a protected area to the login page", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    const res = await middleware(request("/vendeur/biens?onglet=photos"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://leenkey-v2.vercel.app/connexion?next=%2Fvendeur%2Fbiens%3Fonglet%3Dphotos",
    );
  });

  it("leaves public pages to signed-out visitors", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    expect((await middleware(request("/acheter"))).status).toBe(200);
    expect((await middleware(request("/vendre"))).status).toBe(200);
  });
});
