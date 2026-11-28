import "server-only";
import { requireAdmin } from "@/core/auth/session";
import type { DocumentType } from "@/lib/config/documents";
import { createClient } from "@/lib/supabase/server";
import type { AdminRule } from "./rules";

// Reads of /admin/diagnostics (DECISIONS.md 2026-11-27), with the session of
// the team: the reference (diagnostics) and every version of the rules
// (diagnostic_rules, readable by is_admin() only). requireAdmin(): a 404 for
// anyone else.

export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: "unavailable" };

export type AdminDiagnostic = {
  code: DocumentType;
  label: string;
  description: string;
  partOfDdt: boolean;
  versions: AdminRule[];
};

/** « -infinity » (the version of the origin) reads as null. */
const instant = (value: string | null): string | null =>
  value === null || value === "-infinity" || value === "infinity" ? null : value;

export async function adminDiagnostics(): Promise<QueryResult<AdminDiagnostic[]>> {
  await requireAdmin();
  const supabase = await createClient();
  const [diagnostics, rules] = await Promise.all([
    supabase.from("diagnostics").select("code, label, description, part_of_ddt").order("position"),
    supabase
      .from("diagnostic_rules")
      .select(
        "id, diagnostic, property_types, coownership, dpe_classes, dpe_kinds, dpe_exempt, built_before, built_from, requirement, otherwise, blocking_stage, validity_months, effective_from, effective_to, author_id, note, author:profiles(first_name)",
      )
      .order("effective_from", { ascending: false }),
  ]);
  const failed = diagnostics.error ?? rules.error;
  if (failed) {
    console.error("[admin] diagnostics read failed", { code: failed.code });
    return { ok: false, error: "unavailable" };
  }
  const versions: AdminRule[] = (rules.data ?? []).map((row) => ({
    id: row.id,
    diagnostic: row.diagnostic,
    propertyTypes: row.property_types,
    coownership: row.coownership,
    dpeClasses: row.dpe_classes,
    dpeKinds: row.dpe_kinds,
    dpeExempt: row.dpe_exempt,
    builtBefore: row.built_before,
    builtFrom: row.built_from,
    requirement: row.requirement,
    otherwise: row.otherwise,
    blockingStage: row.blocking_stage,
    validityMonths: row.validity_months,
    effectiveFrom: instant(row.effective_from),
    effectiveTo: instant(row.effective_to),
    authorId: row.author_id,
    authorName: row.author?.first_name ?? null,
    note: row.note,
  }));
  return {
    ok: true,
    data: (diagnostics.data ?? []).map((row) => ({
      code: row.code,
      label: row.label,
      description: row.description,
      partOfDdt: row.part_of_ddt,
      versions: versions.filter((version) => version.diagnostic === row.code),
    })),
  };
}

export async function adminDiagnostic(code: string): Promise<QueryResult<AdminDiagnostic | null>> {
  const all = await adminDiagnostics();
  if (!all.ok) return all;
  return { ok: true, data: all.data.find((item) => item.code === code) ?? null };
}
