"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/react";
import { isUnmeasuredPath } from "./unmeasured-paths";

/** A page view of a page left out of the measurement is never sent. */
function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    return isUnmeasuredPath(new URL(event.url).pathname) ? null : event;
  } catch {
    return null;
  }
}

// Vercel Analytics, without the pages whose address holds a key
// (unmeasured-paths.ts).
export function VercelAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
