import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";
import type { NativeInfo, NativePlatform } from "../shared/bridge";
import { APP_LINK_HOSTS, APP_WEB_ONLY_PATHS, appUserAgentSuffix } from "../shared/native-app";

// What this build of the application is: the address it shows, its version,
// and whether this phone can receive push notifications. Read once, from the
// configuration written into the build (app.config.ts).

const extra: Record<string, unknown> = Constants.expoConfig?.extra ?? {};

const DEFAULT_URL = `https://${APP_LINK_HOSTS[0]}`;

/** The origin of the site shown (no path, no final slash). */
export const APP_URL: string =
  typeof extra.appUrl === "string" && /^https?:\/\/[^/\s]+$/.test(extra.appUrl)
    ? extra.appUrl
    : DEFAULT_URL;

/** A test build shows another address than leenkey.fr (EXPO_PUBLIC_LEENKEY_APP_URL). */
export const IS_TEST_URL = APP_URL !== DEFAULT_URL;

export const LINK_HOSTS: readonly string[] = APP_LINK_HOSTS;
export const WEB_ONLY_PATHS: readonly string[] = APP_WEB_ONLY_PATHS;

export const PLATFORM: NativePlatform = Platform.OS === "ios" ? "ios" : "android";

export const APP_VERSION: string = Constants.expoConfig?.version ?? "0.0.0";

function easProjectId(): string | null {
  const eas = extra.eas;
  const fromExtra =
    eas && typeof eas === "object" ? (eas as { projectId?: unknown }).projectId : undefined;
  const id = typeof fromExtra === "string" ? fromExtra : Constants.easConfig?.projectId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/** The Expo project the push tokens belong to; null: this build asks none. */
export const EAS_PROJECT_ID: string | null = easProjectId();

/**
 * A real phone (a simulator has no push service), a build tied to its Expo
 * project, and on Android its Firebase file: without them the site is told
 * not to ask for a push token (no « LeenkeyPush » in the user agent).
 */
export const CAN_PUSH: boolean =
  Device.isDevice &&
  EAS_PROJECT_ID !== null &&
  (Platform.OS === "ios" || (Platform.OS === "android" && extra.androidPush === true));

/** Added to the user agent of the web view: what the site and its server read. */
export const USER_AGENT_SUFFIX: string = appUserAgentSuffix(CAN_PUSH);

/** window.LeenkeyNative, as the contract of the bridge defines it. */
export const NATIVE_INFO: NativeInfo = {
  platform: PLATFORM,
  version: APP_VERSION,
  push: CAN_PUSH,
};
