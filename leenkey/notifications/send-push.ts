import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPush } from "@/core/notifications/push";
import { toNotificationView, type NotificationRow } from "@/core/notifications/types";
import type { Database } from "@/types/database";
import { pushPayload } from "./push";

// The push of one notification (APP-01), called by the trigger
// notifications_push through pg_net (/api/cron/send-push), with the service
// role client of the route. The notification is claimed first (pushed_at,
// still unread): two calls never send it twice. Then to each active device
// of its recipient, its account open; a token Firebase no longer knows is
// disabled. At most once: a push that fails is not tried again (the bell and
// the email remain).

type Client = SupabaseClient<Database>;

/** Older than this, a notification is not pushed (a call that waited). */
const MAX_AGE_MS = 60 * 60 * 1000;

export type PushSummary = {
  /** Why nothing was sent, when nothing was. */
  skipped?: "claimed" | "old" | "team" | "inactive" | "no_device" | "unavailable";
  sent: number;
  failed: number;
  disabled: number;
};

const NONE = { sent: 0, failed: 0, disabled: 0 };

export async function sendNotificationPush(
  supabase: Client,
  notificationId: string,
  now: Date = new Date(),
): Promise<PushSummary> {
  const { data: rows, error } = await supabase
    .from("notifications")
    .update({ pushed_at: now.toISOString() })
    .eq("id", notificationId)
    .is("pushed_at", null)
    .is("read_at", null)
    .select("id, profile_id, type, title, body, data, link, created_at, read_at");
  if (error) {
    console.error("[push] notification not claimed", {
      entity_id: notificationId,
      code: error.code,
    });
    return { ...NONE, skipped: "unavailable" };
  }
  const row: NotificationRow | undefined = rows?.[0];
  if (!row) return { ...NONE, skipped: "claimed" };
  if (now.getTime() - Date.parse(row.created_at) > MAX_AGE_MS) return { ...NONE, skipped: "old" };

  const payload = pushPayload(toNotificationView(row));
  if (!payload) return { ...NONE, skipped: "team" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("deleted_at, suspended_at")
    .eq("id", row.profile_id)
    .maybeSingle();
  if (!profile || profile.deleted_at || profile.suspended_at) {
    return { ...NONE, skipped: "inactive" };
  }

  const { data: devices, error: devicesError } = await supabase
    .from("push_devices")
    .select("id, token")
    .eq("profile_id", row.profile_id)
    .is("disabled_at", null);
  if (devicesError) {
    console.error("[push] devices not read", { user_id: row.profile_id, code: devicesError.code });
    return { ...NONE, skipped: "unavailable" };
  }
  if (!devices?.length) return { ...NONE, skipped: "no_device" };

  const summary = { ...NONE };
  const invalid: string[] = [];
  for (const device of devices) {
    const delivery = await sendPush({ token: device.token, ...payload });
    if (delivery === "sent") summary.sent += 1;
    else if (delivery === "invalid_token") invalid.push(device.id);
    else if (delivery === "failed") summary.failed += 1;
  }
  if (invalid.length) {
    const { error: disableError } = await supabase
      .from("push_devices")
      .update({ disabled_at: now.toISOString() })
      .in("id", invalid);
    if (disableError) {
      console.error("[push] devices not disabled", {
        user_id: row.profile_id,
        code: disableError.code,
      });
    } else {
      summary.disabled = invalid.length;
    }
  }
  return summary;
}
