import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

// The free assistant paused before the cap of Anthropic (DECISIONS.md
// 2026-12-13): whether the breaker of the month holds, read by the request
// path with the session of the person or of the visitor (ai_free_paused,
// security definer: a boolean, nothing else). Tripped by /api/cron/ai-budget
// (leenkey/admin/assistant/budget-alerts.ts), lifted by the team
// (/admin/assistant). Who it pauses: pausedByBreaker (core/ai/budget.ts).

/**
 * Whether the free assistant is paused now. A base that does not answer
 * pauses nothing: the cap set in the console of Anthropic stays the last
 * limit, and the daily limits still hold.
 */
export async function freeAssistantPaused(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data, error } = await supabase.rpc("ai_free_paused");
  if (error) {
    console.error("[ai] free pause unreadable", { code: error.code });
    return false;
  }
  return data === true;
}
