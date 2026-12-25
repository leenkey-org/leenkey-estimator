"use client";

import { useEffect } from "react";
import { registerPushDevice } from "@/core/notifications/push-actions";
import { nativeInfo, postToShell } from "./platform";
import { createRegistrationGate, setUpPush } from "./push-setup";

// The push notifications of the mobile application (APP-01), mounted in the
// signed-in spaces: once per account and mounting of the signed-in layout,
// tells the shell an account is signed in; the shell asks the permission of
// the phone (once: the phone remembers the answer) and answers with its Expo
// push token, given to the server (registerPushDevice, with the session:
// another account signed in on the same phone takes the token). The sign-out
// leaves the signed-in layout, which clears the gate: signing in again
// registers again. On the website, nothing happens.

const gate = createRegistrationGate();

export function PushRegistration({ profileId }: { profileId: string }) {
  useEffect(() => {
    const info = nativeInfo();
    if (!info?.push) return;
    if (!gate.begin(profileId)) return;
    const { platform } = info;
    const stop = setUpPush(
      window,
      () => postToShell({ type: "signed-in" }),
      (token) => {
        void registerPushDevice({ token, platform }).then((result) => {
          if (!result.ok) console.error("[native] push token not saved", result.error);
        });
      },
    );
    if (!stop) gate.end(profileId);
    return () => {
      stop?.();
      gate.end(profileId);
    };
  }, [profileId]);

  return null;
}
