import { afterEach, describe, expect, it, vi } from "vitest";
import config from "@/capacitor.config";
import { GET as appleRoute } from "@/app/.well-known/apple-app-site-association/route";
import { GET as androidRoute } from "@/app/.well-known/assetlinks.json/route";
import { appLinkPath, pushLinkPath } from "@/core/native/links";
import { isNativeApp, nativePlatform } from "@/core/native/platform";
import { consentHeadScript } from "@/lib/consent";
import {
  APP_ID,
  APP_LINK_HOSTS,
  APP_PUSH_USER_AGENT,
  APP_USER_AGENT,
  appCanPush,
  isAppUserAgent,
} from "@/lib/native-app";

// APP-01 (DECISIONS.md 2026-11-29): the mobile application, the site in a
// Capacitor shell. Its configuration, the links it opens, the files that tie
// leenkey.fr to it, and Google Analytics left out of it.

const FINGERPRINT = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0"))
  .join(":")
  .toUpperCase();

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("capacitor.config", () => {
  it("one application, the site of leenkey.fr, Stripe Checkout inside", () => {
    expect(config.appId).toBe(APP_ID);
    expect(config.appName).toBe("Leenkey");
    expect(config.server?.url).toBe("https://leenkey.fr");
    expect(config.server?.allowNavigation).toEqual(["leenkey.fr", "checkout.stripe.com"]);
    expect(config.server?.cleartext).toBe(false);
  });

  it("its user agent carries the marker the site reads", () => {
    for (const userAgent of [config.android?.appendUserAgent, config.ios?.appendUserAgent]) {
      expect(isAppUserAgent(`Mozilla/5.0 (iPhone) Safari/604.1 ${userAgent}`)).toBe(true);
    }
  });
});

describe("user agent of the application", () => {
  it("is recognised by its own word only", () => {
    const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148";
    expect(isAppUserAgent(safari)).toBe(false);
    expect(isAppUserAgent(`${safari} ${APP_USER_AGENT}`)).toBe(true);
    expect(isAppUserAgent(`${safari} NotLeenkeyAppAtAll`)).toBe(false);
    expect(isAppUserAgent(null)).toBe(false);
    expect(appCanPush(`${safari} ${APP_USER_AGENT}`)).toBe(false);
    expect(appCanPush(`${safari} ${APP_USER_AGENT} ${APP_PUSH_USER_AGENT}`)).toBe(true);
    expect(appCanPush(`${safari} ${APP_PUSH_USER_AGENT}`)).toBe(false);
  });

  it("hides the cookie banner before the first paint: no measurement in the application", () => {
    const run = (userAgent: string) => {
      const attributes: Record<string, string> = {};
      const document = {
        cookie: "",
        documentElement: {
          setAttribute: (name: string, value: string) => (attributes[name] = value),
        },
      };
      new Function("document", "navigator", consentHeadScript())(document, { userAgent });
      return attributes["data-consent"] ?? null;
    };
    expect(run(`Mozilla/5.0 (Linux; Android 15) ${APP_USER_AGENT}`)).toBe("set");
    expect(run("Mozilla/5.0 (Linux; Android 15) Chrome/131")).toBeNull();
  });
});

describe("links opened by the application", () => {
  it("a page of leenkey.fr, never another host nor an API route", () => {
    const hosts = [...APP_LINK_HOSTS];
    expect(appLinkPath("https://leenkey.fr/annonce/maison-91?photo=2#plan", hosts)).toBe(
      "/annonce/maison-91?photo=2#plan",
    );
    // www.leenkey.fr redirects to leenkey.fr: it is not declared to the phones.
    expect(appLinkPath("https://www.leenkey.fr/messages/c1", hosts)).toBeNull();
    expect(appLinkPath("https://LEENKEY.FR/acheter", hosts)).toBe("/acheter");
    expect(appLinkPath("https://leenkey.fr", hosts)).toBe("/");
    expect(appLinkPath("https://evil.example/messages", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr.evil.example/messages", hosts)).toBeNull();
    expect(appLinkPath("http://leenkey.fr/messages", hosts)).toBeNull();
    expect(appLinkPath("https://user:pass@leenkey.fr/messages", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr:8443/messages", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr/api/cron/send-push", hosts)).toBeNull();
    expect(appLinkPath("fr.leenkey.app://messages", hosts)).toBeNull();
    expect(appLinkPath("javascript:alert(1)", hosts)).toBeNull();
    expect(appLinkPath("pas une adresse", hosts)).toBeNull();
  });

  it("a push tapped: its link inside the site only", () => {
    expect(pushLinkPath({ link: "/messages/c1" })).toBe("/messages/c1");
    expect(pushLinkPath({ link: "https://evil.example" })).toBeNull();
    expect(pushLinkPath({ link: "//evil.example/x" })).toBeNull();
    expect(pushLinkPath({ link: "/\\evil.example" })).toBeNull();
    expect(pushLinkPath({ link: "/api/webhooks/stripe" })).toBeNull();
    expect(pushLinkPath({ link: 42 })).toBeNull();
    expect(pushLinkPath(null)).toBeNull();
    expect(pushLinkPath({})).toBeNull();
  });

  it("the website is never taken for the application", () => {
    expect(isNativeApp()).toBe(false);
    vi.stubGlobal("window", {});
    expect(isNativeApp()).toBe(false);
    vi.stubGlobal("window", {
      Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    });
    expect(isNativeApp()).toBe(true);
    expect(nativePlatform()).toBe("android");
    vi.stubGlobal("window", {
      Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" },
    });
    expect(nativePlatform()).toBeNull();
  });
});

describe("/.well-known/apple-app-site-association", () => {
  it("404 without APPLE_TEAM_ID, or with a malformed one", async () => {
    vi.stubEnv("APPLE_TEAM_ID", "");
    expect(appleRoute().status).toBe(404);
    vi.stubEnv("APPLE_TEAM_ID", "pas-un-id");
    expect(appleRoute().status).toBe(404);
  });

  it("the application of the team, every page except /api/*", async () => {
    vi.stubEnv("APPLE_TEAM_ID", "ab12cd34ef");
    const response = appleRoute();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = await response.json();
    const details = body.applinks.details[0];
    expect(details.appIDs).toEqual(["AB12CD34EF.fr.leenkey.app"]);
    expect(details.components).toEqual([{ "/": "/api/*", exclude: true }, { "/": "*" }]);
    expect(details.paths).toEqual(["NOT /api/*", "*"]);
  });
});

describe("/.well-known/assetlinks.json", () => {
  it("404 without a valid fingerprint", () => {
    vi.stubEnv("ANDROID_CERT_SHA256", "");
    expect(androidRoute().status).toBe(404);
    vi.stubEnv("ANDROID_CERT_SHA256", "AA:BB");
    expect(androidRoute().status).toBe(404);
  });

  it("the package, signed by the certificates given", async () => {
    const other = FINGERPRINT.replace(/^00/, "FF");
    vi.stubEnv("ANDROID_CERT_SHA256", `${FINGERPRINT.toLowerCase()}, ${other} ${FINGERPRINT}`);
    const response = androidRoute();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "fr.leenkey.app",
          sha256_cert_fingerprints: [FINGERPRINT, other],
        },
      },
    ]);
  });
});
