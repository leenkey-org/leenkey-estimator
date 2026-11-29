import { z } from "zod";
import { Constants } from "@/types/database";

// A version of the rule of a diagnostic, as the team writes it in
// /admin/diagnostics (DECISIONS.md 2026-11-27): fixed fields, never free
// JSON. diagnostic_rule_draft checks it again in the database.

const enums = Constants.public.Enums;

export const DPE_CLASSES = ["A", "B", "C", "D", "E", "F", "G"] as const;
export const DPE_KINDS = ["logement", "tertiaire"] as const;
export const RULE_NOTE_MAX = 1000;

const year = z.number().int().min(1800).max(2100).nullable();

/** A day of the calendar that exists (« 2026-02-30 » and « 2026-13-01 » do not). */
export function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * When a version starts, always said: « Tout de suite » (`immediate`), or
 * « À partir du » a day, at 0 h in Paris. Never left empty to mean now.
 */
export const ruleStartSchema = z.union([
  z.object({ immediate: z.literal(true) }).strict(),
  z.object({ day: z.string().refine(isCalendarDay, { message: "day" }) }).strict(),
]);
export type RuleStart = z.infer<typeof ruleStartSchema>;

/** « 2026-11-29 », the day in Paris. */
export function parisToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
}

/**
 * A start of the past: a day before tomorrow (0 h today is already gone:
 * today is « Tout de suite »); null when the start is fine.
 */
export function ruleStartProblem(start: RuleStart, now: Date): "past" | null {
  if ("immediate" in start) return null;
  return start.day <= parisToday(now) ? "past" : null;
}

export const diagnosticRuleSchema = z
  .object({
    diagnostic: z.enum(enums.document_type),
    start: ruleStartSchema,
    propertyTypes: z.array(z.enum(enums.property_type)).min(1).max(4),
    coownership: z.boolean().nullable(),
    dpeExempt: z.boolean().nullable(),
    dpeClasses: z.array(z.enum(DPE_CLASSES)).max(7),
    dpeKinds: z.array(z.enum(DPE_KINDS)).max(2),
    builtBefore: year,
    builtFrom: year,
    requirement: z.enum(enums.diagnostic_requirement),
    otherwise: z.enum(enums.diagnostic_requirement),
    blockingStage: z.enum(enums.diagnostic_stage),
    validityMonths: z.number().int().min(1).max(600).nullable(),
    note: z.string().trim().max(RULE_NOTE_MAX),
  })
  // The DDT is a file that holds diagnostics, never a diagnostic of its own.
  .refine((rule) => rule.diagnostic !== "ddt", { path: ["diagnostic"] })
  .refine(
    (rule) =>
      rule.builtBefore === null || rule.builtFrom === null || rule.builtFrom < rule.builtBefore,
    { path: ["builtFrom"] },
  )
  .refine(
    (rule) =>
      rule.blockingStage === "none" ||
      rule.requirement === "required" ||
      rule.otherwise === "required",
    { path: ["blockingStage"], message: "blocking" },
  );

export type DiagnosticRuleInput = z.infer<typeof diagnosticRuleSchema>;

export const diagnosticRuleCancelSchema = z.object({ ruleId: z.string().uuid() });
