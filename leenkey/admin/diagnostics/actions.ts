"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/core/auth/session";
import { parisInstant } from "@/leenkey/visits/dates";
import {
  diagnosticRuleCancelSchema,
  diagnosticRuleSchema,
  ruleStartProblem,
  type DiagnosticRuleInput,
  type RuleStart,
} from "@/lib/validations/admin-diagnostics";
import { createClient } from "@/lib/supabase/server";

// The rules of the diagnostics written by the team (DECISIONS.md
// 2026-11-27), as the server actions of leenkey/admin/actions.ts: the admin
// role, Zod, then the SQL functions, which check is_admin() again, keep the
// history (a new version, never a change in place) and write audit_log. No
// service role.

export type RuleError = "auth" | "forbidden" | "invalid" | "past" | "blocking" | "unavailable";

export type ImpactResult =
  | {
      ok: true;
      data: {
        changed: number;
        changedPublished: number;
        changedWithVisit: number;
        blocked: number;
        blockedPublished: number;
        blockedWithVisit: number;
      };
    }
  | { ok: false; error: RuleError };

export type SaveRuleResult =
  | { ok: true; data: { ruleId: string; effectiveFrom: string } }
  | { ok: false; error: RuleError };
export type CancelRuleResult = { ok: true; data: null } | { ok: false; error: RuleError };

/**
 * The start of a version, always explicit: « Tout de suite » is the time of
 * the server (the database allows a few minutes), a day is 0 h in Paris.
 */
function startOf(start: RuleStart, now: Date): string | null {
  if ("immediate" in start) return now.toISOString();
  return parisInstant(start.day, "00:00")?.toISOString() ?? null;
}

const toArgs = (rule: DiagnosticRuleInput, from: string) => ({
  p_diagnostic: rule.diagnostic,
  p_from: from,
  p_property_types: rule.propertyTypes,
  p_coownership: rule.coownership ?? undefined,
  p_dpe_classes: rule.dpeClasses.length > 0 ? rule.dpeClasses : undefined,
  p_dpe_kinds: rule.dpeKinds.length > 0 ? rule.dpeKinds : undefined,
  p_dpe_exempt: rule.dpeExempt ?? undefined,
  p_built_before: rule.builtBefore ?? undefined,
  p_built_from: rule.builtFrom ?? undefined,
  p_requirement: rule.requirement,
  p_otherwise: rule.otherwise,
  p_blocking_stage: rule.blockingStage,
});

function ruleError(error: { code: string; message: string }): RuleError {
  if (error.code === "42501") return "forbidden";
  if (error.code === "22023" && error.message.includes("today or later")) return "past";
  if (error.code === "22023" && error.message.includes("when it starts")) return "past";
  if (error.code === "22023" && error.message.includes("only a required")) return "blocking";
  return error.code === "22023" ? "invalid" : "unavailable";
}

type Checked =
  | { ok: false; error: RuleError }
  | { ok: true; profileId: string; rule: DiagnosticRuleInput; from: string };

async function checked(input: unknown): Promise<Checked> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!profile.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = diagnosticRuleSchema.safeParse(input);
  if (!parsed.success) {
    const blocking = parsed.error.issues.some((issue) => issue.message === "blocking");
    return { ok: false, error: blocking ? "blocking" : "invalid" };
  }
  const now = new Date();
  if (ruleStartProblem(parsed.data.start, now)) return { ok: false, error: "past" };
  const from = startOf(parsed.data.start, now);
  if (!from) return { ok: false, error: "invalid" };
  return { ok: true, profileId: profile.id, rule: parsed.data, from };
}

/** « Voir l'impact »: what the version would change, read-only (no revalidatePath). */
export async function previewDiagnosticRule(input: unknown): Promise<ImpactResult> {
  const state = await checked(input);
  if (!state.ok) return state;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "diagnostic_rule_impact",
    toArgs(state.rule, state.from),
  );
  const row = data?.[0];
  if (error || !row) {
    console.error("[admin] diagnostic impact failed", {
      user_id: state.profileId,
      entity_id: state.rule.diagnostic,
      code: error?.code,
    });
    return { ok: false, error: error ? ruleError(error) : "unavailable" };
  }
  return {
    ok: true,
    data: {
      changed: row.changed,
      changedPublished: row.changed_published,
      changedWithVisit: row.changed_with_visit,
      blocked: row.blocked,
      blockedPublished: row.blocked_published,
      blockedWithVisit: row.blocked_with_visit,
    },
  };
}

/** « Enregistrer la version »: a new version from its date, the history kept. */
export async function saveDiagnosticRule(input: unknown): Promise<SaveRuleResult> {
  const state = await checked(input);
  if (!state.ok) return state;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("diagnostic_rule_set", {
    ...toArgs(state.rule, state.from),
    p_validity_months: state.rule.validityMonths ?? undefined,
    p_note: state.rule.note || undefined,
  });
  const saved = data?.[0];
  if (error || !saved) {
    console.error("[admin] diagnostic rule not saved", {
      user_id: state.profileId,
      entity_id: state.rule.diagnostic,
      code: error?.code,
    });
    return { ok: false, error: error ? ruleError(error) : "unavailable" };
  }
  revalidatePath("/admin/diagnostics", "layout");
  return { ok: true, data: { ruleId: saved.rule_id, effectiveFrom: saved.effective_from } };
}

/** « Annuler cette version »: a version programmée, before it starts. */
export async function cancelDiagnosticRule(input: unknown): Promise<CancelRuleResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  if (!profile.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = diagnosticRuleCancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("diagnostic_rule_cancel", { p_rule: parsed.data.ruleId });
  if (error) {
    console.error("[admin] diagnostic rule not cancelled", {
      user_id: profile.id,
      entity_id: parsed.data.ruleId,
      code: error.code,
    });
    return { ok: false, error: ruleError(error) };
  }
  revalidatePath("/admin/diagnostics", "layout");
  return { ok: true, data: null };
}
