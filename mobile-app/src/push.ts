import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { EXPO_PUSH_TOKEN } from "../shared/bridge";
import { pushLinkPath } from "../shared/links";
import { CAN_PUSH, EAS_PROJECT_ID, WEB_ONLY_PATHS } from "./config";

// Push notifications (APP-01): the permission of the phone, asked once after
// a sign-in, the Expo push token given to the page, and the page of the site
// a notification tapped leads to. The server sends through the Expo Push
// Service (core/notifications/expo-push.ts of the site): the title of the
// bell only, and the link.

/** The Android channel the server names (EXPO_ANDROID_CHANNEL of the site). */
const ANDROID_CHANNEL = "default";

// A notification received while the application is open shows too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * The Expo push token of this phone, asking the permission when it was never
 * asked (the phone remembers the answer: a refusal is not asked again here).
 * Null: no push on this phone, refused, or the token could not be fetched
 * (offline): the next sign-in tries again.
 */
export async function expoPushToken(): Promise<string | null> {
  if (!CAN_PUSH || !EAS_PROJECT_ID) return null;
  try {
    if (Platform.OS === "android") {
      // Android 13 and later show the permission prompt only once a channel exists.
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
        name: "Notifications",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.status === "undetermined") {
      permission = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
    }
    if (!permission.granted) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID });
    return EXPO_PUSH_TOKEN.test(data) ? data : null;
  } catch (error) {
    console.warn("[push] no token", error);
    return null;
  }
}

function linkOf(response: Notifications.NotificationResponse | null): string | null {
  if (!response) return null;
  // Only a tap on the notification itself.
  if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  return pushLinkPath(response.notification.request.content.data, WEB_ONLY_PATHS);
}

/** The page of the notification that opened the application (it was closed); read once. */
export function initialNotificationPath(): string | null {
  try {
    const path = linkOf(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    return path;
  } catch {
    return null;
  }
}

/** Calls `open` with the page of each notification tapped while the application runs. */
export function onNotificationTapped(open: (path: string) => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const path = linkOf(response);
    Notifications.clearLastNotificationResponse();
    if (path) open(path);
  });
  return () => subscription.remove();
}

/** The account signed out: what the lock screen still shows of it goes. */
export async function clearShownNotifications(): Promise<void> {
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // Nothing shown, or not supported: nothing to do.
  }
}
