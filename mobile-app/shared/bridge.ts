// GENERATED from core/native/bridge.ts by scripts/sync-mobile-shared.mjs: do not edit.
// Change the source, then run `npm run mobile:sync` at the root of the repository.

// The contract between the site and the native shell that shows it (APP-01,
// DECISIONS.md 2026-12-25: an Expo application, mobile-app/). One place for
// both sides: no import, copied to mobile-app/shared/ by `npm run
// mobile:sync`. Everything that crosses is checked on arrival, by the side
// that receives it. Documented in docs/APPLICATION-MOBILE.md section 3.
//
// 1. Shell → page, before the scripts of the page: `window.LeenkeyNative`
//    (NativeInfo). Its presence is what makes a page « in the application »
//    for the browser (the server reads the user agent, lib/native-app.ts).
// 2. Page → shell: `window.ReactNativeWebView.postMessage(<JSON>)`, a
//    PageMessage. « signed-in »: an account is signed in on this page, the
//    shell may ask the permission of the notifications and give its push
//    token. « signed-out »: the account left, the shell clears what the
//    lock screen still shows.
// 3. Shell → page, at any time: a `leenkey:native` event on window whose
//    detail is the JSON of a ShellMessage. « push-token »: the Expo push
//    token of this phone, to save for the account. « open »: a page of the
//    site to show (a link of an email, a notification tapped); the page
//    cancels the event (preventDefault) when it has handled it, otherwise the
//    shell loads the address itself.

export const NATIVE_GLOBAL = "LeenkeyNative";
export const NATIVE_EVENT = "leenkey:native";

export type NativePlatform = "ios" | "android";

/** What the shell says of itself to every page. */
export type NativeInfo = {
  platform: NativePlatform;
  /** Version of the application (« 1.0.0 »). */
  version: string;
  /** This phone can receive push notifications (as the « LeenkeyPush » word of the user agent). */
  push: boolean;
};

export type PageMessage = { type: "signed-in" } | { type: "signed-out" };

export type ShellMessage = { type: "push-token"; token: string } | { type: "open"; path: string };

/** A message is short: anything longer is not one. */
const MAX_MESSAGE_LENGTH = 2048;

/** An Expo push token, as expo-notifications gives it. */
export const EXPO_PUSH_TOKEN = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{8,256}\]$/;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseJson(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_MESSAGE_LENGTH) return null;
  try {
    return record(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function parseNativeInfo(value: unknown): NativeInfo | null {
  const info = record(value);
  if (!info) return null;
  const { platform, version, push } = info;
  if (platform !== "ios" && platform !== "android") return null;
  if (typeof version !== "string" || !/^[0-9A-Za-z.+-]{1,32}$/.test(version)) return null;
  return { platform, version, push: push === true };
}

/** What the shell received from the page (the string of postMessage); null: not a message of the contract. */
export function parsePageMessage(raw: unknown): PageMessage | null {
  const message = parseJson(raw);
  if (message?.type === "signed-in") return { type: "signed-in" };
  if (message?.type === "signed-out") return { type: "signed-out" };
  return null;
}

/** What the page received from the shell (the detail of the event); null: not a message of the contract. */
export function parseShellMessage(raw: unknown): ShellMessage | null {
  const message = parseJson(raw);
  if (!message) return null;
  if (message.type === "push-token") {
    const { token } = message;
    return typeof token === "string" && EXPO_PUSH_TOKEN.test(token)
      ? { type: "push-token", token }
      : null;
  }
  if (message.type === "open") {
    const { path } = message;
    // A path of the site, never another host; the page checks it again (links.ts).
    return typeof path === "string" && /^\/(?![/\\])[^\s\\]*$/.test(path)
      ? { type: "open", path }
      : null;
  }
  return null;
}

export function serializePageMessage(message: PageMessage): string {
  return JSON.stringify(message);
}

/** A string as a JavaScript literal that cannot close a script nor a line. */
function literal(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** The script the shell runs before the scripts of the page: sets window.LeenkeyNative, once, read-only. */
export function nativeInfoScript(info: NativeInfo): string {
  const value = literal(JSON.stringify(info));
  return `(function(){try{Object.defineProperty(window,${literal(NATIVE_GLOBAL)},{value:Object.freeze(JSON.parse(${value})),writable:false,configurable:false});}catch(e){}})();true;`;
}

/**
 * The script the shell runs to give a message to the page. « open » not
 * handled by the page (no listener yet, a page that is not the site's): the
 * shell loads the address itself.
 */
export function shellMessageScript(message: ShellMessage): string {
  const detail = literal(JSON.stringify(message));
  const dispatch = `var e=new CustomEvent(${literal(NATIVE_EVENT)},{detail:${detail},cancelable:true});var handled=!window.dispatchEvent(e);`;
  const fallback =
    message.type === "open"
      ? `if(!handled){window.location.assign(${literal(message.path)});}`
      : "";
  return `(function(){try{${dispatch}${fallback}}catch(e){}})();true;`;
}
