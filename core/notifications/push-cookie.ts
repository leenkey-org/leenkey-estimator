import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

// The push token of this phone (APP-01), kept by registerPushDevice in an
// httpOnly cookie of the mobile application: the sign-out reads it to take
// the device away from the account before the session closes.

export const PUSH_TOKEN_COOKIE = "lk_push_token";

export const PUSH_TOKEN_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  // A year: given again at each sign-in.
  maxAge: 60 * 60 * 24 * 365,
} as const;

/**
 * At the sign-out (with the session still open): the device of this phone no
 * longer receives the notifications of the account. Never blocks the sign-out.
 */
export async function forgetPushDevice(supabase: SupabaseClient<Database>): Promise<void> {
  const store = await cookies();
  const token = store.get(PUSH_TOKEN_COOKIE)?.value;
  if (!token) return;
  store.delete({ name: PUSH_TOKEN_COOKIE, path: "/" });
  const { error } = await supabase.rpc("push_device_unregister", { p_token: token });
  if (error) console.error("[push] device not unregistered", { code: error.code });
}

/**
 * The other sessions of the account closed (password changed or reset): the
 * other phones stop receiving its push notifications; this one, when it is
 * the application, keeps its device. Never blocks the change.
 */
export async function forgetOtherPushDevices(supabase: SupabaseClient<Database>): Promise<void> {
  const token = (await cookies()).get(PUSH_TOKEN_COOKIE)?.value;
  const { error } = await supabase.rpc("push_devices_forget_others", {
    p_keep_token: token ?? undefined,
  });
  if (error) console.error("[push] other devices not forgotten", { code: error.code });
}
