import {
  parseNativeInfo,
  serializePageMessage,
  type NativeInfo,
  type NativePlatform,
  type PageMessage,
} from "./bridge";

// The native shell (the Expo application, APP-01), seen from the browser
// without loading any of its code: the shell sets window.LeenkeyNative before
// the page runs (NATIVE_GLOBAL, core/native/bridge.ts). On the website, these are null or
// false and nothing more is downloaded.

type WebViewBridge = {
  postMessage?: (message: string) => void;
  /** The same object, given by the web view itself (Android: there before any script). */
  injectedObjectJson?: () => string | null | undefined;
};

function webViewBridge(): WebViewBridge | null {
  if (typeof window === "undefined") return null;
  const value = (window as { ReactNativeWebView?: unknown }).ReactNativeWebView;
  return value && typeof value === "object" ? (value as WebViewBridge) : null;
}

/** What the shell says of itself; null on the website. */
export function nativeInfo(): NativeInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const direct = parseNativeInfo((window as { LeenkeyNative?: unknown }).LeenkeyNative);
    if (direct) return direct;
    const json = webViewBridge()?.injectedObjectJson?.();
    return typeof json === "string" ? parseNativeInfo(JSON.parse(json)) : null;
  } catch {
    return null;
  }
}

export function isNativeApp(): boolean {
  return nativeInfo() !== null;
}

/** « ios » or « android » in the application; null on the website. */
export function nativePlatform(): NativePlatform | null {
  return nativeInfo()?.platform ?? null;
}

/** Gives a message to the shell; false on the website, or when the shell cannot be reached. */
export function postToShell(message: PageMessage): boolean {
  if (!isNativeApp()) return false;
  try {
    const bridge = webViewBridge();
    if (typeof bridge?.postMessage !== "function") return false;
    bridge.postMessage(serializePageMessage(message));
    return true;
  } catch {
    return false;
  }
}
