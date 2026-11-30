"use client";

import { useEffect } from "react";
import { registerPushDevice } from "@/core/notifications/push-actions";
import { nativePlatform } from "./platform";
import { createRegistrationGate, setUpPush } from "./push-setup";

// The push notifications of the mobile application (APP-01), mounted in the
// signed-in spaces: once per account and mounting of the signed-in layout,
// asks the permission of the phone, then gives its token to the server
// (registerPushDevice, with the session: another account signed in on the
// same phone takes the token). The sign-out leaves the signed-in layout,
// which clears the gate: signing in again registers again. On the website,
// nothing is loaded. `userAgentMarker`: the word the application adds to its
// user agent when it can receive pushes (its Firebase file was there at sync,
// capacitor.config.ts).

const gate = createRegistrationGate();
const state = { listening: false };

export function PushRegistration({
  profileId,
  userAgentMarker,
}: {
  profileId: string;
  userAgentMarker: string;
}) {
  useEffect(() => {
    const platform = nativePlatform();
    if (!platform || !navigator.userAgent.split(/\s+/).includes(userAgentMarker)) return;
    if (!gate.begin(profileId)) return;
    void (async () => {
      try {
        const { PushNotifications } = await import("@capacitor/push-notifications");
        await setUpPush(
          PushNotifications,
          state,
          (token) => {
            void registerPushDevice({ token, platform }).then((result) => {
              if (!result.ok) console.error("[native] push token not saved", result.error);
            });
          },
          (error) => console.error("[native] push registration failed", error),
        );
      } catch (error) {
        gate.end(profileId);
        console.error("[native] push not set up", error);
      }
    })();
    return () => gate.end(profileId);
  }, [profileId, userAgentMarker]);

  return null;
}
