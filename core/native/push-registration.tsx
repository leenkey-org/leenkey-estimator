"use client";

import { useEffect } from "react";
import { registerPushDevice } from "@/core/notifications/push-actions";
import { nativePlatform } from "./platform";

// The push notifications of the mobile application (APP-01), mounted in the
// signed-in spaces: once per account and opening of the application, asks the
// permission of the phone (the first time only: the phone remembers the
// answer), then gives its token to the server (registerPushDevice, with the
// session: another account signed in on the same phone takes the token). On
// the website, nothing is loaded. `userAgentMarker`: the word the application
// adds to its user agent when it can receive pushes (its Firebase file was
// there at sync, capacitor.config.ts).

let listening = false;
let registeredFor: string | null = null;

export function PushRegistration({
  profileId,
  userAgentMarker,
}: {
  profileId: string;
  userAgentMarker: string;
}) {
  useEffect(() => {
    const platform = nativePlatform();
    if (!platform || registeredFor === profileId) return;
    if (!navigator.userAgent.split(/\s+/).includes(userAgentMarker)) return;
    registeredFor = profileId;
    void (async () => {
      try {
        const { PushNotifications } = await import("@capacitor/push-notifications");
        let permission = await PushNotifications.checkPermissions();
        if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale") {
          permission = await PushNotifications.requestPermissions();
        }
        if (permission.receive !== "granted") return;
        if (!listening) {
          listening = true;
          await PushNotifications.addListener("registration", ({ value }) => {
            void registerPushDevice({ token: value, platform }).then((result) => {
              if (!result.ok) console.error("[native] push token not saved", result.error);
            });
          });
          await PushNotifications.addListener("registrationError", ({ error }) => {
            console.error("[native] push registration failed", error);
          });
        }
        await PushNotifications.register();
      } catch (error) {
        registeredFor = null;
        console.error("[native] push not set up", error);
      }
    })();
  }, [profileId, userAgentMarker]);

  return null;
}
