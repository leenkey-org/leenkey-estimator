import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { expoReceipts, sendExpoPushes } from "@/core/notifications/expo-push";
import { isStoredExpoToken } from "@/core/notifications/expo-token";
import { sendPush, type PushDelivery } from "@/core/notifications/push";
import { toNotificationView, type NotificationRow } from "@/core/notifications/types";
import type { Database } from "@/types/database";
import { pushPayload } from "./push";

// The push of one notification (APP-01), called by the trigger
// notifications_push through pg_net (/api/cron/send-push), with the service
// role client of the route. The notification is claimed first (pushed_at,
// still unread): two calls never send it twice. Then to each active device
// of its recipient, its account open: the phones of the Expo shell (tokens
// stored « expo:… », DECISIONS.md 2026-12-25) through the Expo Push Service
// in one request, any other token through Firebase as before. A token the
// phone's service no longer knows is disabled. At most once: a push that
// fails is not tried again (the bell and the email remain).

type Client = SupabaseClient<Database>;

/**
 * How long the route waits before it reads the receipts of Expo once: what
 * Apple or Google answered (« DeviceNotRegistered » comes there, rarely in
 * the ticket). Most are ready within seconds; one that is not is never read
 * (no table of tickets without a migration: docs/APPLICATION-MOBILE.md,
 * « Limites connues »), and the device is disabled at a later push instead.
 */
const RECEIPT_DELAY_MS = 2_000;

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
  receiptDelayMs: number = RECEIPT_DELAY_MS,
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
  const count = (deviceId: string, delivery: PushDelivery) => {
    if (delivery === "sent") summary.sent += 1;
    else if (delivery === "invalid_token") invalid.push(deviceId);
    else if (delivery === "failed") summary.failed += 1;
  };

  const expoDevices = devices.filter((device) => isStoredExpoToken(device.token));
  for (const device of devices) {
    if (isStoredExpoToken(device.token)) continue;
    count(device.id, await sendPush({ token: device.token, ...payload }));
  }
  if (expoDevices.length) {
    const tickets = await sendExpoPushes(
      expoDevices.map((device) => ({ token: device.token, ...payload })),
    );
    // Accepted by Expo: what Apple or Google made of it comes in a receipt.
    const pending = expoDevices.flatMap((device, index) => {
      const { delivery, ticketId } = tickets[index];
      return delivery === "sent" && ticketId ? [{ deviceId: device.id, ticketId }] : [];
    });
    const receipts = new Map<string, PushDelivery>();
    if (pending.length) {
      if (receiptDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, receiptDelayMs));
      for (const [id, delivery] of await expoReceipts(pending.map((entry) => entry.ticketId))) {
        receipts.set(id, delivery);
      }
    }
    expoDevices.forEach((device, index) => {
      const { delivery, ticketId } = tickets[index];
      count(device.id, (ticketId ? receipts.get(ticketId) : undefined) ?? delivery);
    });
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
