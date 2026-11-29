import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fcmErrorCode,
  fcmMessage,
  isInvalidToken,
  pushConfig,
  resetPushState,
  sendPush,
  serviceAccountJwt,
} from "@/core/notifications/push";

vi.mock("server-only", () => ({}));

// APP-01: the sender of push notifications through Firebase Cloud Messaging
// HTTP v1, authenticated as a service account (JWT RS256 signed with
// node:crypto, access token kept until it expires).

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PEM = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const ACCOUNT = {
  projectId: "leenkey-test",
  clientEmail: "push@leenkey-test.iam.gserviceaccount.com",
  privateKey: PEM,
};

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

function configure() {
  vi.stubEnv("FCM_PROJECT_ID", ACCOUNT.projectId);
  vi.stubEnv("FCM_CLIENT_EMAIL", ACCOUNT.clientEmail);
  // As Vercel keeps it: the line breaks written « \n ».
  vi.stubEnv("FCM_PRIVATE_KEY", PEM.replace(/\n/g, "\\n"));
}

type Call = { url: string; init: RequestInit };

/** fetch answering the token endpoint, then each FCM send with the next response. */
function mockFetch(sends: Array<{ status: number; body?: unknown }>) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (String(url).startsWith("https://oauth2.googleapis.com/token")) {
      return new Response(JSON.stringify({ access_token: "ya29.test", expires_in: 3600 }), {
        status: 200,
      });
    }
    const next = sends.shift() ?? { status: 200, body: { name: "projects/x/messages/1" } };
    return new Response(JSON.stringify(next.body ?? {}), { status: next.status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

beforeEach(() => resetPushState());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("serviceAccountJwt", () => {
  it("signs the assertion of the service account in RS256, valid one hour", () => {
    const jwt = serviceAccountJwt(ACCOUNT, new Date("2026-11-29T10:00:00Z"));
    const [header, claims, signature] = jwt.split(".");
    expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
    const iat = Date.parse("2026-11-29T10:00:00Z") / 1000;
    expect(decode(claims)).toEqual({
      iss: ACCOUNT.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat,
      exp: iat + 3600,
    });
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${claims}`);
    expect(verifier.verify(publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  });

  it("reads the key with its line breaks escaped, as Vercel keeps it", () => {
    configure();
    expect(pushConfig()?.privateKey).toBe(PEM.trim());
  });
});

describe("sendPush", () => {
  it("asks an access token once, then sends to FCM HTTP v1", async () => {
    configure();
    const calls = mockFetch([]);
    const message = { token: "device-token-0123456789", title: "Nouveau message de Chloé" };
    expect(await sendPush({ ...message, data: { link: "/messages/c1" } })).toBe("sent");
    expect(await sendPush(message)).toBe("sent");

    const tokenCalls = calls.filter((call) => call.url.startsWith("https://oauth2.googleapis.com"));
    expect(tokenCalls).toHaveLength(1);
    const form = new URLSearchParams(String(tokenCalls[0].init.body));
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    expect(form.get("assertion")?.split(".")).toHaveLength(3);

    const sends = calls.filter((call) => call.url.startsWith("https://fcm.googleapis.com"));
    expect(sends).toHaveLength(2);
    expect(sends[0].url).toBe("https://fcm.googleapis.com/v1/projects/leenkey-test/messages:send");
    expect((sends[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer ya29.test",
    );
    expect(JSON.parse(String(sends[0].init.body))).toEqual({
      message: {
        token: "device-token-0123456789",
        notification: { title: "Nouveau message de Chloé" },
        data: { link: "/messages/c1" },
        android: { priority: "high" },
        apns: { payload: { aps: { sound: "default" } } },
      },
    });
  });

  it("a token Firebase no longer knows, or of another project: to disable", async () => {
    configure();
    mockFetch([
      {
        status: 404,
        body: {
          error: {
            status: "NOT_FOUND",
            details: [
              {
                "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError",
                errorCode: "UNREGISTERED",
              },
            ],
          },
        },
      },
      {
        status: 403,
        body: {
          error: { status: "PERMISSION_DENIED", details: [{ errorCode: "SENDER_ID_MISMATCH" }] },
        },
      },
    ]);
    const message = { token: "device-token-0123456789", title: "Titre" };
    expect(await sendPush(message)).toBe("invalid_token");
    expect(await sendPush(message)).toBe("invalid_token");
  });

  it("a payload refused (INVALID_ARGUMENT, any 400): failed, the device kept", async () => {
    configure();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch([
      {
        status: 400,
        body: {
          error: { status: "INVALID_ARGUMENT", details: [{ errorCode: "INVALID_ARGUMENT" }] },
        },
      },
      { status: 400, body: { error: { status: "INVALID_ARGUMENT" } } },
      // The general status alone never disables a device.
      { status: 404, body: { error: { status: "NOT_FOUND" } } },
    ]);
    const message = { token: "device-token-0123456789", title: "Titre" };
    expect(await sendPush(message)).toBe("failed");
    expect(await sendPush(message)).toBe("failed");
    expect(await sendPush(message)).toBe("failed");
    expect(error).toHaveBeenCalledWith("[push] refused by FCM", {
      status: 400,
      code: "INVALID_ARGUMENT",
    });
  });

  it("another refusal or no answer: failed, never an error", async () => {
    configure();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch([
      { status: 503, body: { error: { status: "UNAVAILABLE" } } },
      { status: 429, body: { error: { details: [{ errorCode: "QUOTA_EXCEEDED" }] } } },
    ]);
    const message = { token: "device-token-0123456789", title: "Titre" };
    expect(await sendPush(message)).toBe("failed");
    expect(await sendPush(message)).toBe("failed");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    resetPushState();
    expect(await sendPush(message)).toBe("failed");
  });

  it("without its variables: skipped, logged once, nothing sent", async () => {
    vi.stubEnv("FCM_PROJECT_ID", "");
    vi.stubEnv("FCM_CLIENT_EMAIL", "");
    vi.stubEnv("FCM_PRIVATE_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const message = { token: "device-token-0123456789", title: "Titre" };
    expect(await sendPush(message)).toBe("skipped");
    expect(await sendPush(message)).toBe("skipped");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an unreadable key: failed, never an error", async () => {
    vi.stubEnv("FCM_PROJECT_ID", "p");
    vi.stubEnv("FCM_CLIENT_EMAIL", "e@p.iam.gserviceaccount.com");
    vi.stubEnv("FCM_PRIVATE_KEY", "not a key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendPush({ token: "device-token-0123456789", title: "Titre" })).toBe("failed");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("PUSH_MOCK=1: nothing leaves, except in production", async () => {
    vi.stubEnv("PUSH_MOCK", "1");
    vi.stubEnv("NEXT_PUBLIC_ENV", "local");
    vi.spyOn(console, "info").mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendPush({ token: "device-token-0123456789", title: "Titre" })).toBe("sent");
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv("NEXT_PUBLIC_ENV", "production");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sendPush({ token: "device-token-0123456789", title: "Titre" })).toBe("skipped");
  });
});

describe("FCM helpers", () => {
  it("reads the error code from the details only, never from the status", () => {
    expect(
      fcmErrorCode({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }),
    ).toBe("UNREGISTERED");
    expect(fcmErrorCode({ error: { status: "INVALID_ARGUMENT" } })).toBeNull();
    expect(isInvalidToken(404, "UNREGISTERED")).toBe(true);
    expect(isInvalidToken(400, "UNREGISTERED")).toBe(false);
    expect(isInvalidToken(403, "SENDER_ID_MISMATCH")).toBe(true);
    expect(isInvalidToken(400, "INVALID_ARGUMENT")).toBe(false);
    expect(isInvalidToken(404, null)).toBe(false);
    expect(fcmErrorCode(null)).toBeNull();
    expect(fcmErrorCode({})).toBeNull();
  });

  it("a message without body nor data carries neither", () => {
    expect(fcmMessage({ token: "t", title: "Titre", body: null, data: {} }).message).toEqual({
      token: "t",
      notification: { title: "Titre" },
      android: { priority: "high" },
      apns: { payload: { aps: { sound: "default" } } },
    });
  });
});
