import "server-only";
import { toProgress } from "@/core/steps/progress";
import type { Progress } from "@/core/steps/types";
import { listConversations } from "@/leenkey/messaging/queries";
import { propertyFileReview } from "@/leenkey/sale-file/consistency-data";
import { refreshCount } from "@/leenkey/sale-file/freshness";
import { createClient } from "@/lib/supabase/server";
import { situationOf, type SaleSituation } from "./next-action";
import type { QueryResult } from "./queries";

// The sale of a property (L1-23, SPEC-V2 section 9), with the session of its
// seller: RLS gives them the progress and the tasks of their own properties
// only. The database keeps them up to date (supabase/migrations, sale engine).

function unavailable(what: string, propertyId: string, code: string | undefined) {
  console.error(`[properties] ${what} read failed`, { entity_id: propertyId, code });
  return { ok: false, error: "unavailable" } as const;
}

/** The steps of the plan of the sale, its current step and the tasks done; null: not theirs. */
export async function saleProgress(propertyId: string): Promise<QueryResult<Progress | null>> {
  const supabase = await createClient();
  const progress = await supabase
    .from("sale_progress")
    .select("plan, current_step_code")
    .eq("property_id", propertyId)
    .maybeSingle();
  if (progress.error) return unavailable("sale progress", propertyId, progress.error.code);
  if (!progress.data) return { ok: true, data: null };
  const [steps, done] = await Promise.all([
    supabase
      .from("sale_steps")
      .select(
        "code, position, title, description, owner, tasks:sale_step_tasks(id, code, title, done_title, required, auto_trigger, owner, position)",
      )
      .eq("plan", progress.data.plan),
    supabase
      .from("sale_task_status")
      .select("task_id, done_at")
      .eq("property_id", propertyId)
      .not("done_at", "is", null),
  ]);
  if (steps.error) return unavailable("sale steps", propertyId, steps.error.code);
  if (done.error) return unavailable("sale tasks", propertyId, done.error.code);
  return {
    ok: true,
    data: toProgress(
      { template: progress.data.plan, currentStepCode: progress.data.current_step_code },
      steps.data,
      done.data,
    ),
  };
}

/**
 * The progress of several properties of the seller at once (« Mon espace
 * vendeur », DECISIONS.md 2026-12-08): three reads whatever their number. A
 * property without progress (not theirs, or none yet) is missing from the map.
 */
export async function salesProgress(
  propertyIds: readonly string[],
): Promise<QueryResult<Map<string, Progress>>> {
  const byProperty = new Map<string, Progress>();
  if (propertyIds.length === 0) return { ok: true, data: byProperty };
  const supabase = await createClient();
  const ids = [...propertyIds];
  const [progress, done] = await Promise.all([
    supabase
      .from("sale_progress")
      .select("property_id, plan, current_step_code")
      .in("property_id", ids),
    supabase
      .from("sale_task_status")
      .select("property_id, task_id, done_at")
      .in("property_id", ids)
      .not("done_at", "is", null),
  ]);
  if (progress.error) return unavailable("sales progress", ids[0], progress.error.code);
  if (done.error) return unavailable("sales tasks", ids[0], done.error.code);
  const plans = [...new Set(progress.data.map((row) => row.plan))];
  if (plans.length === 0) return { ok: true, data: byProperty };
  const steps = await supabase
    .from("sale_steps")
    .select(
      "plan, code, position, title, description, owner, tasks:sale_step_tasks(id, code, title, done_title, required, auto_trigger, owner, position)",
    )
    .in("plan", plans);
  if (steps.error) return unavailable("sales steps", ids[0], steps.error.code);
  for (const row of progress.data) {
    byProperty.set(
      row.property_id,
      toProgress(
        { template: row.plan, currentStepCode: row.current_step_code },
        steps.data.filter((step) => step.plan === row.plan),
        done.data.filter((task) => task.property_id === row.property_id),
      ),
    );
  }
  return { ok: true, data: byProperty };
}

/** What the next action of the sale is computed from (getNextAction); null: not theirs. */
export async function saleSituation(
  property: SaleSituation["property"],
): Promise<QueryResult<SaleSituation | null>> {
  const [progress, conversations, review] = await Promise.all([
    saleProgress(property.id),
    listConversations(),
    // The points to check of its file (DECISIONS.md 2026-12-06) and its documents to
    // refresh or to complete (DECISIONS.md 2026-12-08): a help, none when unread.
    property.listingStatus === "sold"
      ? null
      : propertyFileReview(property.id, property.characteristics),
  ]);
  if (!progress.ok || !conversations.ok) return { ok: false, error: "unavailable" };
  if (!progress.data) return { ok: true, data: null };
  return {
    ok: true,
    data: situationOf(
      property,
      progress.data,
      conversations.data,
      review?.ok
        ? { points: review.data.points.length, refresh: refreshCount(review.data.refresh) }
        : null,
    ),
  };
}
