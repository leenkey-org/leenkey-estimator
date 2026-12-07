import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/core/cron/auth";
import {
  FRESHNESS_HOUR,
  notifyDocumentFreshness,
  parisHour,
} from "@/leenkey/sale-file/freshness-notices";
import { createAdminClient } from "@/lib/supabase/admin";

// « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
// 2026-12-08, SPEC-V2 section 19): every day at 07:20 in Paris, called by
// pg_cron at 5:20 and 6:20 UTC through pg_net with « Authorization: Bearer
// <CRON_SECRET> » (public.cron_call); the run outside 7 h in Paris does
// nothing, whatever the season. Tells each seller once of a document of
// their sale file that becomes « à actualiser », 30 days before its end,
// and of a file that becomes « incomplet » (in the app and by email, per
// their settings). Idempotent: what was told is kept in the base under a
// unique key. Its summary goes to the log.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run(request: NextRequest) {
  if (!isCronRequest(request.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const now = new Date();
  if (parisHour(now) !== FRESHNESS_HOUR) {
    console.info("[cron] document-freshness skipped", { hour: parisHour(now) });
    return NextResponse.json({ ok: true, skipped: true });
  }
  try {
    const summary = await notifyDocumentFreshness(createAdminClient(), now);
    console.info("[cron] document-freshness", summary);
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("[cron] document-freshness failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
