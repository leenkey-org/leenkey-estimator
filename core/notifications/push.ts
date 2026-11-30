import "server-only";
import { createSign } from "node:crypto";
import { appEnv } from "@/lib/env";

// Push notifications (APP-01, DECISIONS.md 2026-11-29), generic: a title, an
// optional body and a few data, sent to one device token through Firebase
// Cloud Messaging HTTP v1, for Android and for iOS (APNs key uploaded to the
// Firebase project). Authenticated as a service account: a JWT signed RS256
// with node:crypto, exchanged for an OAuth2 access token, kept until a minute
// before it expires. Server variables: FCM_PROJECT_ID, FCM_CLIENT_EMAIL,
// FCM_PRIVATE_KEY (the « private_key » of the JSON key, its line breaks
// written « \n » or real). Without them: logged once, nothing sent, never an
// error. PUSH_MOCK=1 (tests, never in production): nothing leaves, every
// push counts as sent.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const FCM_URL = (project: string) =>
  `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(project)}/messages:send`;

export type PushMessage = {
  /** The device token given by the application. */
  token: string;
  title: string;
  body?: string | null;
  /** Read by the application on a tap (strings only, FCM). */
  data?: Record<string, string>;
};

/**
 * sent: accepted by Firebase (or mocked); invalid_token: Firebase no longer
 * knows this token (UNREGISTERED, 404) or it belongs to another project
 * (SENDER_ID_MISMATCH): the device is to disable; failed: any other refusal
 * (INVALID_ARGUMENT included) or no answer, logged, device kept; skipped:
 * push not configured on this server.
 */
export type PushDelivery = "sent" | "invalid_token" | "failed" | "skipped";

type ServiceAccount = { projectId: string; clientEmail: string; privateKey: string };

export function pushConfig(env: NodeJS.ProcessEnv = process.env): ServiceAccount | null {
  const projectId = env.FCM_PROJECT_ID?.trim();
  const clientEmail = env.FCM_CLIENT_EMAIL?.trim();
  const privateKey = env.FCM_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

export function isPushMocked(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.PUSH_MOCK === "1" && appEnv() !== "production";
}

const base64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");

/** The assertion of the service account (RFC 7523), valid one hour. */
export function serviceAccountJwt(account: ServiceAccount, now: Date = new Date()): string {
  const iat = Math.floor(now.getTime() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: account.clientEmail,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${base64url(signer.sign(account.privateKey))}`;
}

let cached: { key: string; token: string; expiresAt: number } | null = null;
let warnedMissing = false;

/** For the tests: forget the access token and the warning. */
export function resetPushState() {
  cached = null;
  warnedMissing = false;
}

async function accessToken(account: ServiceAccount): Promise<string | null> {
  const key = `${account.projectId}|${account.clientEmail}`;
  if (cached && cached.key === key && cached.expiresAt > Date.now() + 60_000) return cached.token;
  let assertion: string;
  try {
    assertion = serviceAccountJwt(account);
  } catch (error) {
    console.error("[push] FCM_PRIVATE_KEY unreadable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
  try {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      console.error("[push] access token refused by Google", { status: response.status });
      return null;
    }
    const body = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== "string") return null;
    const seconds = typeof body.expires_in === "number" ? body.expires_in : 3600;
    cached = { key, token: body.access_token, expiresAt: Date.now() + seconds * 1000 };
    return body.access_token;
  } catch (error) {
    console.error("[push] Google unreachable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * The FCM error codes that mean the token itself is worthless (application
 * removed, token of another Firebase project): the device is disabled. Any
 * other refusal (INVALID_ARGUMENT included: a payload the server got wrong
 * would refuse every device) leaves the device as it is.
 */
const INVALID_TOKEN_CODES = new Set(["UNREGISTERED", "SENDER_ID_MISMATCH"]);

/**
 * The FCM error code of a refusal (« UNREGISTERED »), from the FcmError of its
 * details only: the general status (« NOT_FOUND », « INVALID_ARGUMENT ») never
 * decides that a token is worthless.
 */
export function fcmErrorCode(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return null;
  const details = (error as { details?: unknown }).details;
  if (!Array.isArray(details)) return null;
  for (const detail of details) {
    const code =
      detail && typeof detail === "object" ? (detail as { errorCode?: unknown }).errorCode : null;
    if (typeof code === "string") return code;
  }
  return null;
}

/** Whether a refusal of FCM means the device is to disable. */
export function isInvalidToken(status: number, code: string | null): boolean {
  if (code === "UNREGISTERED") return status === 404;
  return code !== null && INVALID_TOKEN_CODES.has(code);
}

/** The message of FCM HTTP v1: a notification shown by the phone, and its data. */
export function fcmMessage(message: PushMessage) {
  return {
    message: {
      token: message.token,
      notification: {
        title: message.title,
        ...(message.body ? { body: message.body } : {}),
      },
      ...(message.data && Object.keys(message.data).length ? { data: message.data } : {}),
      android: { priority: "high" as const },
      apns: { payload: { aps: { sound: "default" } } },
    },
  };
}

export async function sendPush(message: PushMessage): Promise<PushDelivery> {
  if (isPushMocked()) {
    console.info("[push] mocked", { title: message.title });
    return "sent";
  }
  const account = pushConfig();
  if (!account) {
    if (!warnedMissing) {
      warnedMissing = true;
      console.warn(
        "[push] not configured (FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY): skipped",
      );
    }
    return "skipped";
  }
  const token = await accessToken(account);
  if (!token) return "failed";
  try {
    const response = await fetch(FCM_URL(account.projectId), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(fcmMessage(message)),
      signal: AbortSignal.timeout(5_000),
    });
    if (response.ok) return "sent";
    const code = fcmErrorCode(await response.json().catch(() => null));
    // The access token revoked or expired early: asked again at the next push.
    if (response.status === 401) cached = null;
    if (isInvalidToken(response.status, code)) return "invalid_token";
    console.error("[push] refused by FCM", { status: response.status, code });
    return "failed";
  } catch (error) {
    console.error("[push] FCM unreachable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return "failed";
  }
}
