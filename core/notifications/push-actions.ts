"use server";

import { cookies } from "next/headers";
import { getProfile } from "@/core/auth/session";
import { createClient } from "@/lib/supabase/server";
import { pushDeviceSchema } from "@/lib/validations/notifications";
import { PUSH_TOKEN_COOKIE, PUSH_TOKEN_COOKIE_OPTIONS } from "./push-cookie";

// The push token of the phone (APP-01), given by the mobile application after
// sign-in, with the session of the account: push_device_register writes it
// (RLS: no client writes the table). The token is kept in an httpOnly cookie
// of the application, so that the sign-out of this phone forgets it
// (forgetPushDevice). No revalidatePath (CLAUDE.md section 9, exception):
// nothing shown changes.

type Result = { ok: true; data: null } | { ok: false; error: "invalid" | "auth" | "unavailable" };

export async function registerPushDevice(input: unknown): Promise<Result> {
  const parsed = pushDeviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_device_register", {
    p_token: parsed.data.token,
    p_platform: parsed.data.platform,
  });
  if (error) {
    console.error("[push] device not registered", { user_id: profile.id, code: error.code });
    return { ok: false, error: "unavailable" };
  }
  (await cookies()).set(PUSH_TOKEN_COOKIE, parsed.data.token, PUSH_TOKEN_COOKIE_OPTIONS);
  return { ok: true, data: null };
}
