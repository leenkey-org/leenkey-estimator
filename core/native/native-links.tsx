"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { pushLinkPath } from "./links";
import { isNativeApp } from "./platform";
import { listenToShell } from "./push-setup";

// The links the native shell opens in the site (APP-01), mounted once for
// every page (root layout): the shell gives the page of the site to show
// (« open » of the contract, core/native/bridge.ts) for a link of an email
// that opened the application or a push notification tapped, and the router
// goes there without loading the site again. The shell has already checked
// the address; it is checked again here (a page of the site, never /api/*
// nor a page kept for the browser). Outside the application, nothing.

export function NativeLinks({
  webOnly = [],
}: {
  /** Pages kept for the browser: never opened here (lib/native-app.ts). */
  webOnly?: readonly string[];
}) {
  const router = useRouter();
  const webOnlyList = webOnly.join(",");

  useEffect(() => {
    if (!isNativeApp()) return;
    const kept = webOnlyList ? webOnlyList.split(",") : [];
    return listenToShell(window, (message) => {
      if (message.type !== "open") return false;
      const path = pushLinkPath({ link: message.path }, kept);
      if (path) router.push(path);
      // Handled either way: a path refused here is not loaded by the shell.
      return true;
    });
  }, [router, webOnlyList]);

  return null;
}
