// The native shell (Capacitor, APP-01), seen from the browser without loading
// any of its code: the shell sets window.Capacitor before the page runs. On
// the website, these are false and nothing more is downloaded.

type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
};

function capacitor(): CapacitorGlobal | null {
  if (typeof window === "undefined") return null;
  const value = (window as { Capacitor?: unknown }).Capacitor;
  return value && typeof value === "object" ? (value as CapacitorGlobal) : null;
}

export function isNativeApp(): boolean {
  try {
    return capacitor()?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

/** « ios » or « android » in the application; null on the website. */
export function nativePlatform(): "ios" | "android" | null {
  if (!isNativeApp()) return null;
  const platform = capacitor()?.getPlatform?.();
  return platform === "ios" || platform === "android" ? platform : null;
}
