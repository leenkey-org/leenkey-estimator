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

export const diagnosticRuleSchema = z
  .object({
    diagnostic: z.enum(enums.document_type),
    /** YYYY-MM-DD, in Paris; today means now. */
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
