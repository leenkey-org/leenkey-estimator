import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as appleRoute } from "@/app/.well-known/apple-app-site-association/route";
import { GET as androidRoute } from "@/app/.well-known/assetlinks.json/route";
import { appleAppSiteAssociation } from "@/core/native/app-links";
import {
  NATIVE_GLOBAL,
  nativeInfoScript,
  parseNativeInfo,
  parsePageMessage,
  parseShellMessage,
  serializePageMessage,
} from "@/core/native/bridge";
import { appLinkPath, navigationTarget, pushLinkPath } from "@/core/native/links";
import { isNativeApp, nativeInfo, nativePlatform, postToShell } from "@/core/native/platform";
import { consentHeadScript } from "@/lib/consent";
import {
  APP_ID,
  APP_LINK_HOSTS,
  APP_LINK_PATH_PREFIXES,
  APP_PUSH_USER_AGENT,
  APP_USER_AGENT,
  APP_WEB_ONLY_PATHS,
  appCanPush,
  appUserAgentSuffix,
  isAppUserAgent,
} from "@/lib/native-app";

// APP-01 (DECISIONS.md 2026-11-29 and 2026-12-25): the mobile application,
// the site in an Expo shell (mobile-app/). What the site shares with it, the
// contract of their bridge, the links it opens, the files that tie leenkey.fr
// to it, and Google Analytics left out of it.

const FINGERPRINT = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0"))
  .join(":")
  .toUpperCase();

const request = vi.hoisted(() => ({ userAgent: null as string | null }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(request.userAgent ? { "user-agent": request.userAgent } : {}),
}));

afterEach(() => {
  request.userAgent = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("what the site shares with the Expo shell", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const read = (path: string) => readFileSync(`${root}${path}`, "utf8");

  // `npm run mobile:sync` writes them; the shell imports nothing outside mobile-app/.
  it("the copies of mobile-app/shared/ are those of the site", async () => {
    const { SHARED_FILES, sharedCopy, sharedConfigJson } = await import(
      // @ts-expect-error: a script of the repository, without types.
      "../../../scripts/sync-mobile-shared.mjs"
    );
    expect(SHARED_FILES.map(([source]: [string, string]) => source)).toEqual([
      "lib/native-app.ts",
      "core/native/links.ts",
      "core/native/bridge.ts",
    ]);
    for (const [source, target] of SHARED_FILES as [string, string][]) {
      expect(read(`mobile-app/shared/${target}`), `${target}: run npm run mobile:sync`).toBe(
        sharedCopy(source),
      );
      // A shared file stands alone: the shell could not resolve an import of the site.
      expect(read(source)).not.toMatch(/^import /m);
    }
    expect(read("mobile-app/shared/app-config.json")).toBe(await sharedConfigJson());
  });

  // DECISIONS.md 2026-12-23: no payment page inside the application.
  it("one application, the site of leenkey.fr, no payment page inside", () => {
    const shared = JSON.parse(read("mobile-app/shared/app-config.json"));
    expect(shared).toEqual({
      appId: APP_ID,
      linkHosts: [...APP_LINK_HOSTS],
      linkPathPrefixes: [...APP_LINK_PATH_PREFIXES],
      webOnlyPaths: [...APP_WEB_ONLY_PATHS],
    });
    expect(APP_ID).toBe("fr.leenkey.app");
    const config = read("mobile-app/app.config.ts");
    expect(config).toContain('"https://leenkey.fr"');
    expect(config).toContain("autoVerify: true");
    expect(`${config}${read("mobile-app/App.tsx")}${read("mobile-app/eas.json")}`).not.toMatch(
      /stripe/i,
    );
  });

  it("no secret in the folder of the application", () => {
    const files = readdirSync(`${root}mobile-app`, { recursive: true, encoding: "utf8" }).filter(
      (file) => !file.startsWith("node_modules") && !file.includes("/node_modules/"),
    );
    expect(files).toContain("eas.json");
    for (const file of files) {
      expect(file, file).not.toMatch(
        /google-services\.json$|GoogleService-Info\.plist$|\.p8$|\.p12$|\.jks$|\.keystore$|\.pem$|(^|\/)\.env/,
      );
    }
    const eas = read("mobile-app/eas.json");
    expect(eas).not.toMatch(/-----BEGIN|"appleId"|ExponentPushToken/);
    // The key of App Store Connect is named by variables, never written.
    expect(JSON.parse(eas).submit.production.ios).toEqual({
      ascApiKeyPath: "$EXPO_ASC_API_KEY_PATH",
      ascApiKeyId: "$EXPO_ASC_KEY_ID",
      ascApiKeyIssuerId: "$EXPO_ASC_ISSUER_ID",
      language: "fr-FR",
    });
  });

  it("its user agent carries the markers the site reads", () => {
    const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148";
    expect(appUserAgentSuffix(false)).toBe("LeenkeyApp");
    expect(appUserAgentSuffix(true)).toBe("LeenkeyApp LeenkeyPush");
    expect(isAppUserAgent(`${safari} ${appUserAgentSuffix(false)}`)).toBe(true);
    expect(appCanPush(`${safari} ${appUserAgentSuffix(false)}`)).toBe(false);
    expect(appCanPush(`${safari} ${appUserAgentSuffix(true)}`)).toBe(true);
  });
});

describe("the bridge between the site and the shell", () => {
  const info = { platform: "android", version: "1.0.0", push: true } as const;

  it("window.LeenkeyNative: checked, never taken from anything else", () => {
    expect(parseNativeInfo(info)).toEqual(info);
    expect(parseNativeInfo({ platform: "ios", version: "1.2.3" })).toEqual({
      platform: "ios",
      version: "1.2.3",
      push: false,
    });
    expect(parseNativeInfo({ platform: "web", version: "1.0.0" })).toBeNull();
    expect(parseNativeInfo({ platform: "ios", version: "<script>" })).toBeNull();
    expect(parseNativeInfo({ platform: "ios" })).toBeNull();
    expect(parseNativeInfo("ios")).toBeNull();
    expect(parseNativeInfo(null)).toBeNull();
    expect(parseNativeInfo([])).toBeNull();
  });

  it("the script of the shell sets the global once, read-only", () => {
    const fake: Record<string, unknown> = {};
    new Function("window", nativeInfoScript(info))(fake);
    expect(fake[NATIVE_GLOBAL]).toEqual(info);
    expect(() => {
      "use strict";
      fake[NATIVE_GLOBAL] = { platform: "ios" };
    }).toThrow();
    expect(parseNativeInfo(fake[NATIVE_GLOBAL])).toEqual(info);
    expect(nativeInfoScript(info)).not.toContain("<");
  });

  it("page to shell: « signed-in » and « signed-out », nothing else", () => {
    expect(parsePageMessage(serializePageMessage({ type: "signed-in" }))).toEqual({
      type: "signed-in",
    });
    expect(parsePageMessage('{"type":"signed-out","extra":1}')).toEqual({ type: "signed-out" });
    expect(parsePageMessage('{"type":"open","path":"/x"}')).toBeNull();
    expect(parsePageMessage('{"type":"exit"}')).toBeNull();
    expect(parsePageMessage("signed-in")).toBeNull();
    expect(parsePageMessage({ type: "signed-in" })).toBeNull();
    expect(parsePageMessage(`{"type":"signed-in","pad":"${"x".repeat(3000)}"}`)).toBeNull();
    expect(parsePageMessage("")).toBeNull();
  });

  it("shell to page: an Expo push token, or a path of the site", () => {
    const token = "ExponentPushToken[abcdefghijklmnopqrstuv]";
    expect(parseShellMessage(JSON.stringify({ type: "push-token", token }))).toEqual({
      type: "push-token",
      token,
    });
    expect(parseShellMessage(JSON.stringify({ type: "push-token", token: "abc" }))).toBeNull();
    expect(parseShellMessage(JSON.stringify({ type: "open", path: "/messages/c1?a=1#b" }))).toEqual(
      {
        type: "open",
        path: "/messages/c1?a=1#b",
      },
    );
    for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", "/a b", ""]) {
      expect(parseShellMessage(JSON.stringify({ type: "open", path })), path).toBeNull();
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
    expect(appLinkPath("https://leenkey.fr?bien=1", hosts)).toBe("/?bien=1");
    // What a browser would resolve or decode after the check is refused before it.
    expect(appLinkPath("https://leenkey.fr/acheter/../api/cron/send-push", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr/acheter/%2e%2e/api/x", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr/%61pi/cron/send-push", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr/api#x", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr/\\evil.example", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr/a b", hosts)).toBeNull();
    expect(appLinkPath("https://leenkey.fr@evil.example/messages", hosts)).toBeNull();
    expect(appLinkPath("https://evil.example#@leenkey.fr/messages", hosts)).toBeNull();
    expect(appLinkPath("https://evil.example?https://leenkey.fr/messages", hosts)).toBeNull();
  });

  // DECISIONS.md 2026-11-29 and 2026-12-23: what the web view of the shell keeps.
  it("in the web view: the pages of leenkey.fr; to the phone: everything else", () => {
    const hosts = [...APP_LINK_HOSTS];
    const target = (url: string) => navigationTarget(url, hosts, APP_WEB_ONLY_PATHS);
    expect(target("https://leenkey.fr/")).toBe("inside");
    expect(target("https://leenkey.fr/vendeur/formule?bien=p1")).toBe("inside");
    expect(target("https://leenkey.fr/offres/o1/pdf")).toBe("inside");
    for (const url of [
      "https://leenkey.fr/souscrire",
      "https://leenkey.fr/souscrire?bien=p1&formule=serenite",
      "https://leenkey.fr/souscrire/retour",
      "https://leenkey.fr/%73ouscrire",
      "https://checkout.stripe.com/c/pay/cs_test_1",
      "https://www.google.com/maps/dir/?api=1&destination=48.6,2.3",
      "https://www.leenkey.fr/acheter",
      "http://leenkey.fr/acheter",
      "https://leenkey.fr.evil.example/",
      "https://leenkey.fr@evil.example/",
      "mailto:bonjour@leenkey.fr",
      "tel:+33100000000",
      "fr.leenkey.app://messages",
    ]) {
      expect(target(url), url).toBe("outside");
    }
    for (const url of ["about:blank", "javascript:alert(1)", "data:text/html,x", "blob:x", ""]) {
      expect(target(url), url).toBe("ignore");
    }
  });

  // DECISIONS.md 2026-12-23: « /souscrire », where a plan is ordered, is a
  // page of the website only.
  it("never a page kept for the browser, whatever opened the application", () => {
    const hosts = [...APP_LINK_HOSTS];
    expect(APP_WEB_ONLY_PATHS).toEqual(["/souscrire"]);
    for (const path of [
      "/souscrire",
      "/souscrire?bien=5eed1000-0000-4000-8000-000000000003&formule=serenite",
      "/souscrire/retour",
      "/souscrire#x",
      "/%73ouscrire",
      "/acheter/../souscrire",
    ]) {
      expect(appLinkPath(`https://leenkey.fr${path}`, hosts, APP_WEB_ONLY_PATHS)).toBeNull();
      expect(pushLinkPath({ link: path }, APP_WEB_ONLY_PATHS)).toBeNull();
    }
    // Another page whose name starts alike, and the plans page itself, open.
    expect(appLinkPath("https://leenkey.fr/souscrire-autre", hosts, APP_WEB_ONLY_PATHS)).toBe(
      "/souscrire-autre",
    );
    expect(pushLinkPath({ link: "/vendeur/formule?bien=p1" }, APP_WEB_ONLY_PATHS)).toBe(
      "/vendeur/formule?bien=p1",
    );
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
    expect(postToShell({ type: "signed-in" })).toBe(false);
    // The shell of before (Capacitor) is no longer one.
    vi.stubGlobal("window", {
      Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
    });
    expect(isNativeApp()).toBe(false);
    vi.stubGlobal("window", { LeenkeyNative: { platform: "web", version: "1.0.0" } });
    expect(nativePlatform()).toBeNull();
  });

  it("in the Expo shell: its platform, and messages posted to it", () => {
    const posted: string[] = [];
    vi.stubGlobal("window", {
      LeenkeyNative: { platform: "android", version: "1.0.0", push: true },
      ReactNativeWebView: { postMessage: (message: string) => posted.push(message) },
    });
    expect(isNativeApp()).toBe(true);
    expect(nativePlatform()).toBe("android");
    expect(nativeInfo()?.push).toBe(true);
    expect(postToShell({ type: "signed-in" })).toBe(true);
    expect(postToShell({ type: "signed-out" })).toBe(true);
    expect(posted.map((message) => parsePageMessage(message)?.type)).toEqual([
      "signed-in",
      "signed-out",
    ]);
  });

  it("the global missing (Android, before the scripts): read from the web view itself", () => {
    vi.stubGlobal("window", {
      ReactNativeWebView: {
        postMessage: () => {},
        injectedObjectJson: () => JSON.stringify({ platform: "android", version: "1.0.0" }),
      },
    });
    expect(nativeInfo()).toEqual({ platform: "android", version: "1.0.0", push: false });
    vi.stubGlobal("window", {
      ReactNativeWebView: { postMessage: () => {}, injectedObjectJson: () => "pas du JSON" },
    });
    expect(isNativeApp()).toBe(false);
  });
});

describe("/.well-known/apple-app-site-association", () => {
  it("404 without APPLE_TEAM_ID, or with a malformed one", async () => {
    vi.stubEnv("APPLE_TEAM_ID", "");
    expect(appleRoute().status).toBe(404);
    vi.stubEnv("APPLE_TEAM_ID", "pas-un-id");
    expect(appleRoute().status).toBe(404);
  });

  it("the application of the team, every page except /api/* and /souscrire", async () => {
    vi.stubEnv("APPLE_TEAM_ID", "ab12cd34ef");
    const response = appleRoute();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    const body = await response.json();
    const details = body.applinks.details[0];
    expect(details.appIDs).toEqual(["AB12CD34EF.fr.leenkey.app"]);
    // The first pattern that matches decides: the exclusions before « * ».
    expect(details.components).toEqual([
      { "/": "/api/*", exclude: true },
      { "/": "/souscrire", exclude: true },
      { "/": "/souscrire/*", exclude: true },
      { "/": "*" },
    ]);
    expect(details.paths).toEqual(["NOT /api/*", "NOT /souscrire", "NOT /souscrire/*", "*"]);
  });

  it("a page kept for the browser is a plain path, or no file at all", () => {
    expect(appleAppSiteAssociation("AB12CD34EF", APP_ID, ["/souscrire*"])).toBeNull();
    expect(appleAppSiteAssociation("AB12CD34EF", APP_ID, ["souscrire"])).toBeNull();
    expect(appleAppSiteAssociation("AB12CD34EF", APP_ID)?.applinks.details[0].components).toEqual([
      { "/": "/api/*", exclude: true },
      { "/": "*" },
    ]);
  });
});

// Android cannot leave a path out of an intent filter: the pages that open
// the application are listed (APP_LINK_PATH_PREFIXES, written into the
// intent filter by mobile-app/app.config.ts, which mobile-app/scripts/
// check-config.mjs compares in its CI), « /souscrire » not among them
// (DECISIONS.md 2026-12-23).
describe("App Links of Android: the pages listed", () => {
  const prefixes: readonly string[] = APP_LINK_PATH_PREFIXES;

  /** The first segments of the addresses of the site: the folders of app/, route groups opened. */
  function firstSegments(directory = "app"): string[] {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
      .flatMap((entry) =>
        entry.name.startsWith("(")
          ? firstSegments(`${directory}/${entry.name}`)
          : entry.name.startsWith(".") || entry.name.startsWith("[")
            ? []
            : [entry.name],
      );
  }

  it("every first segment of the site, except the API, the images and the pages kept for the browser", () => {
    const left = new Set(["api", "img", ...APP_WEB_ONLY_PATHS.map((path) => path.slice(1))]);
    const expected = [...new Set(firstSegments())].filter((name) => !left.has(name)).sort();
    expect(expected).toContain("vendeur");
    expect(expected).not.toContain("souscrire");
    expect([...prefixes].sort()).toEqual(expected.map((name) => `/${name}`));
    // Plain first segments: no pattern that would match every path.
    for (const prefix of prefixes) expect(prefix).toMatch(/^\/[a-z0-9-]+$/);
  });

  it("no path listed opens a page kept for the browser", () => {
    expect(readdirSync("app/(public)")).toContain("souscrire");
    for (const webOnly of APP_WEB_ONLY_PATHS) {
      for (const prefix of prefixes) {
        // android:pathPrefix matches any path that starts with it.
        expect(webOnly.startsWith(prefix), `${prefix} matches ${webOnly}`).toBe(false);
        expect(`${webOnly}/x`.startsWith(prefix)).toBe(false);
      }
      expect(webOnly).not.toBe("/");
    }
  });
});

describe("isAppRequest, what the server reads of a request", () => {
  it("true for the user agent of the application only", async () => {
    const { isAppRequest } = await import("@/core/native/request");
    request.userAgent = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 ${APP_USER_AGENT}`;
    expect(await isAppRequest()).toBe(true);
    request.userAgent = `Mozilla/5.0 (Linux; Android 15) ${APP_USER_AGENT} ${APP_PUSH_USER_AGENT}`;
    expect(await isAppRequest()).toBe(true);
    request.userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
    expect(await isAppRequest()).toBe(false);
    request.userAgent = "Mozilla/5.0 NotLeenkeyApp";
    expect(await isAppRequest()).toBe(false);
    request.userAgent = null;
    expect(await isAppRequest()).toBe(false);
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
