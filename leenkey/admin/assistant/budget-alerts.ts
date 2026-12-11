import "server-only";
import { render } from "@react-email/components";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_MONTHLY_BUDGET, alertsDue, monthCostUsd, parisMonth } from "@/core/ai/budget";
import { sendEmail } from "@/core/notifications/email";
import { AiBudgetAlertEmail, aiBudgetAlertSubject } from "@/emails/ai-budget-alert";
import { EMAIL_PLAIN_TEXT } from "@/emails/components/email-layout";
import { teamAddresses } from "@/leenkey/notifications/send-emails";
import { assistantHref } from "@/lib/validations/admin-assistant";
import { absoluteUrl, siteUrl } from "@/lib/site";
import type { Database } from "@/types/database";

// The alerts of the monthly budget of the model (DECISIONS.md 2026-12-10),
// run once a day by /api/cron/ai-budget with the service role. The month
// (Europe/Paris) is estimated from the tokens of every answer logged
// (ai_month_usage) at the prices of core/ai/models.ts; each threshold passed
// (50 $, 80 $, 100 $) tells the team once a month, by email to every admin
// account (team_email_addresses, DECISIONS.md 2026-11-08). Idempotent: an
// alert is claimed in ai_budget_alerts (unique month and threshold) before
// its email leaves, dated once sent, given back when it fails; a claim left
// without sending for an hour (a run that died) is given back by the next.

type Admin = SupabaseClient<Database>;

const TABLE = "ai_budget_alerts";
/** A claim older than this without its email is given back. */
const STALE_CLAIM_MS = 60 * 60_000;

export type BudgetRun = {
  /** « 2026-12-01 ». */
  month: string;
  /** Dollars, rounded to the cent. */
  estimateUsd: number;
  /** Thresholds whose email left in this run. */
  sent: number[];
  /** Thresholds due whose email did not leave (tried again tomorrow). */
  failed: number[];
};

const cents = (value: number) => Math.round(value * 100) / 100;

/** « 63,20 $ »: dollars, as the console of Anthropic counts them. */
export function formatUsd(value: number, decimals = 2): string {
  const amount = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return `${amount}\u00A0$`;
}

/** « décembre 2026 », for « 2026-12-01 ». */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(new Date(`${month}T12:00:00Z`));
}

/** The estimate of a month from the rows of ai_month_usage. */
export function estimateOfRows(
  rows: readonly Database["public"]["Functions"]["ai_month_usage"]["Returns"][number][],
): number {
  return monthCostUsd(
    rows.map((row) => ({
      model: row.model,
      inputTokens: Number(row.input_tokens),
      outputTokens: Number(row.output_tokens),
      cacheReadTokens: Number(row.cache_read_tokens),
      cacheWriteTokens: Number(row.cache_write_tokens),
    })),
  );
}

export async function checkAiBudget(admin: Admin, now: Date = new Date()): Promise<BudgetRun> {
  const month = parisMonth(now);
  const usage = await admin.rpc("ai_month_usage", { p_month: month });
  if (usage.error) throw new Error(`ai_month_usage: ${usage.error.code}`);
  const estimateUsd = cents(estimateOfRows(usage.data));
  const run: BudgetRun = { month, estimateUsd, sent: [], failed: [] };

  const stale = await admin
    .from(TABLE)
    .delete()
    .is("sent_at", null)
    .lt("created_at", new Date(now.getTime() - STALE_CLAIM_MS).toISOString());
  if (stale.error) throw new Error(`${TABLE} release: ${stale.error.code}`);
  const known = await admin.from(TABLE).select("threshold_usd").eq("month", month);
  if (known.error) throw new Error(`${TABLE} read: ${known.error.code}`);
  const due = alertsDue(
    estimateUsd,
    known.data.map((row) => row.threshold_usd),
  );
  if (due.length === 0) return run;

  const team = await teamAddresses(admin);
  if (team === null || team.length === 0) {
    // Nobody to tell (the base did not answer, no admin account): tomorrow.
    console.error("[ai-budget] no address of the team", { month });
    return { ...run, failed: due };
  }
  for (const threshold of due) {
    if (await alert(admin, { month, threshold, estimateUsd, team })) run.sent.push(threshold);
    else run.failed.push(threshold);
  }
  return run;
}

/** One alert: claimed, sent, dated; given back when its email does not leave. */
async function alert(
  admin: Admin,
  {
    month,
    threshold,
    estimateUsd,
    team,
  }: { month: string; threshold: number; estimateUsd: number; team: string[] },
): Promise<boolean> {
  const claim = await admin
    .from(TABLE)
    .upsert(
      { month, threshold_usd: threshold, estimated_usd: estimateUsd },
      { onConflict: "month,threshold_usd", ignoreDuplicates: true },
    )
    .select("id");
  if (claim.error) {
    console.error("[ai-budget] alert not claimed", { month, threshold, code: claim.error.code });
    return false;
  }
  // Claimed by another run meanwhile: its email is that run's.
  const id = claim.data[0]?.id;
  if (!id) return false;

  let delivered = false;
  try {
    const element = AiBudgetAlertEmail({
      threshold: formatUsd(threshold, 0),
      estimate: formatUsd(estimateUsd),
      cap: formatUsd(AI_MONTHLY_BUDGET.capUsd, 0),
      month: monthLabel(month),
      capReached: threshold >= AI_MONTHLY_BUDGET.capUsd,
      usageUrl: absoluteUrl(assistantHref({ tab: "consommation" })),
      siteUrl: siteUrl(),
    });
    const [html, text] = await Promise.all([render(element), render(element, EMAIL_PLAIN_TEXT)]);
    const delivery = await sendEmail({
      to: team,
      subject: aiBudgetAlertSubject(formatUsd(threshold, 0), monthLabel(month)),
      html,
      text,
      idempotencyKey: `ai-budget-${month}-${threshold}`,
    });
    delivered = delivery !== "failed";
  } catch (error) {
    console.error("[ai-budget] alert email failed", {
      month,
      threshold,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  const closed = delivered
    ? await admin.from(TABLE).update({ sent_at: new Date().toISOString() }).eq("id", id)
    : await admin.from(TABLE).delete().eq("id", id);
  if (closed.error) {
    console.error("[ai-budget] alert not closed", { month, threshold, code: closed.error.code });
  }
  return delivered;
}
