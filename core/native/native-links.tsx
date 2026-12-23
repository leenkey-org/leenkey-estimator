"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { appLinkPath, pushLinkPath } from "./links";
import { isNativeApp } from "./platform";

// The links the native shell opens in the site (APP-01), mounted once for
// every page (root layout): an address of the site that opened the
// application (universal link, App Link: the link of an email), and the
// push notification tapped. Outside the application, nothing: its plugins are
// loaded only there (dynamic import), the website downloads none of them.
// A push tapped while the application was closed is kept by the plugin until
// this listener is there.

type Handle = { remove: () => Promise<void> };

export function NativeLinks({
  hosts,
  webOnly = [],
}: {
  hosts: readonly string[];
  /** Pages kept for the browser: never opened here (lib/native-app.ts). */
  webOnly?: readonly string[];
}) {
  const router = useRouter();
  const hostList = hosts.join(",");
  const webOnlyList = webOnly.join(",");

  useEffect(() => {
    if (!isNativeApp()) return;
    const allowed = hostList.split(",");
    const kept = webOnlyList ? webOnlyList.split(",") : [];
    let cancelled = false;
    const handles: Handle[] = [];
    const open = (path: string | null) => {
      if (path) router.push(path);
    };
    void (async () => {
      try {
        const [{ App }, { PushNotifications }] = await Promise.all([
          import("@capacitor/app"),
          import("@capacitor/push-notifications"),
        ]);
        if (cancelled) return;
        handles.push(
          await App.addListener("appUrlOpen", ({ url }) => open(appLinkPath(url, allowed, kept))),
          await PushNotifications.addListener(
            "pushNotificationActionPerformed",
            ({ notification }) => open(pushLinkPath(notification.data, kept)),
          ),
        );
        if (cancelled) for (const handle of handles) void handle.remove();
      } catch (error) {
        console.error("[native] links not listened", error);
      }
    })();
    return () => {
      cancelled = true;
      for (const handle of handles) void handle.remove();
    };
  }, [router, hostList, webOnlyList]);

  return null;
}
