import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isCronRequest } from "@/core/cron/auth";
import { sendNotificationPush } from "@/leenkey/notifications/send-push";
import { createAdminClient } from "@/lib/supabase/admin";

// The push of a new notification to the phones of its recipient (APP-01,
// DECISIONS.md 2026-11-29): called by the trigger notifications_push through
// pg_net with « Authorization: Bearer <CRON_SECRET> » and the id of the
// notification (public.push_call). Idempotent: the notification is claimed
// before it leaves (notifications.pushed_at). Its summary goes to the log.

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const bodySchema = z.object({ notification_id: z.string().uuid() });

export async function POST(request: NextRequest) {
  if (!isCronRequest(request.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  }
  try {
    const summary = await sendNotificationPush(createAdminClient(), parsed.data.notification_id);
    console.info("[cron] send-push", { entity_id: parsed.data.notification_id, ...summary });
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("[cron] send-push failed", {
      entity_id: parsed.data.notification_id,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 500 });
  }
}
