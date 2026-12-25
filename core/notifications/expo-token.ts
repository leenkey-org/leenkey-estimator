// The push token of a phone as the Expo shell gives it (APP-01, DECISIONS.md
// 2026-12-25): « ExponentPushToken[xxxx] ». push_devices.token accepts
// letters, digits and « _ : . - » only (its check, and push_device_register):
// the brackets do not pass, and the preprod database cannot be migrated for
// it. Stored as « expo:xxxx » (« expo-alt:xxxx » for the other spelling Expo
// accepts, « ExpoPushToken[xxxx] ») and rebuilt when a push is sent. Any
// other stored token is a Firebase one (core/notifications/push.ts).

const EXPO_TOKEN = /^(Exponent|Expo)PushToken\[([A-Za-z0-9_-]{8,256})\]$/;
const STORED_TOKEN = /^(expo|expo-alt):([A-Za-z0-9_-]{8,256})$/;

/** « ExponentPushToken[xxxx] » → « expo:xxxx »; null: not an Expo push token. */
export function storeExpoToken(token: string): string | null {
  const match = EXPO_TOKEN.exec(token);
  if (!match) return null;
  return `${match[1] === "Exponent" ? "expo" : "expo-alt"}:${match[2]}`;
}

/** « expo:xxxx » → « ExponentPushToken[xxxx] »; null: not a stored Expo token (a Firebase one). */
export function expoTokenOf(stored: string): string | null {
  const match = STORED_TOKEN.exec(stored);
  if (!match) return null;
  return `${match[1] === "expo" ? "Exponent" : "Expo"}PushToken[${match[2]}]`;
}

export function isStoredExpoToken(stored: string): boolean {
  return STORED_TOKEN.test(stored);
}
