import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/core/cron/auth";
import { checkAiBudget } from "@/leenkey/admin/assistant/budget-alerts";
import { createAdminClient } from "@/lib/supabase/admin";

// The monthly budget of the model (DECISIONS.md 2026-12-10, SPEC-V2 section
// 19): once a day (pg_cron at 6:47 UTC through pg_net, « Authorization:
// Bearer <CRON_SECRET> », public.cron_call), the month is estimated from the
// tokens logged and the team is told by email once per threshold passed
// (50 $, 80 $, 100 $). Idempotent: each alert is kept in ai_budget_alerts.
// The cap itself is set in the console of Anthropic. Its summary goes to the log.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run(request: NextRequest) {
  if (!isCronRequest(request.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  try {
    const summary = await checkAiBudget(createAdminClient());
    console.info("[cron] ai-budget", summary);
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("[cron] ai-budget failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ ok: false, error: "unavailable" }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
