import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { isAppUserAgent } from "@/lib/native-app";

/**
 * Whether this request comes from the mobile application (its user agent
 * ends with « LeenkeyApp », set by its shell: mobile-app/App.tsx), read once per request.
 * Server components and server actions read it here and pass a boolean to
 * the client components: nothing is sold in the application (DECISIONS.md
 * 2026-12-23, CLAUDE.md section 14).
 */
export const isAppRequest = cache(
  async (): Promise<boolean> => isAppUserAgent((await headers()).get("user-agent")),
);
