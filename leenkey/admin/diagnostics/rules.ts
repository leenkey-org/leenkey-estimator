import type { DiagnosticRequirement, DiagnosticStage, DocumentType } from "@/lib/config/documents";
import { frAdminDiagnostics } from "@/lib/i18n/sections/adminDiagnostics";
import type { Database } from "@/types/database";

// The versions of the rules as the back office shows them (DECISIONS.md
// 2026-11-27): pure, unit-tested.

const t = frAdminDiagnostics;

type PropertyType = Database["public"]["Enums"]["property_type"];
export const PROPERTY_TYPES: readonly PropertyType[] = [
  "appartement",
  "maison",
  "terrain",
  "autre",
];

export type AdminRule = {
  id: string;
  diagnostic: DocumentType;
  propertyTypes: PropertyType[];
  coownership: boolean | null;
  dpeClasses: string[] | null;
  dpeKinds: string[] | null;
  dpeExempt: boolean | null;
  builtBefore: number | null;
  builtFrom: number | null;
  requirement: DiagnosticRequirement;
  otherwise: DiagnosticRequirement;
  blockingStage: DiagnosticStage;
  validityMonths: number | null;
  /** null for the version of the origin (« -infinity »). */
  effectiveFrom: string | null;
  effectiveTo: string | null;
  authorName: string | null;
  authorId: string | null;
  note: string | null;
};

/** The conditions of a version, in words (« en copropriété », « DPE classé E, F, G »). */
export function ruleConditions(rule: AdminRule): string[] {
  const parts: string[] = [];
  if (rule.coownership !== null) parts.push(t.summary.coownership(rule.coownership));
  if (rule.dpeExempt !== null) parts.push(t.summary.exempt(rule.dpeExempt));
  if (rule.dpeClasses) parts.push(t.summary.classes(rule.dpeClasses.join(", ")));
  if (rule.dpeKinds) {
    parts.push(
      t.summary.kinds(
        rule.dpeKinds
          .map((kind) => (kind === "logement" || kind === "tertiaire" ? t.kinds[kind] : kind))
          .join(", ")
          .toLowerCase(),
      ),
    );
  }
  if (rule.builtBefore !== null) parts.push(t.summary.builtBefore(rule.builtBefore));
  if (rule.builtFrom !== null) parts.push(t.summary.builtFrom(rule.builtFrom));
  return parts;
}

/**
 * A version in a few lines: « Obligatoire · Pour : Maison, Autre bien · hors
 * copropriété · DPE classé E, F, G », « Sinon : facultatif » when the
 * conditions can fail, the types left out.
 */
export function ruleSummary(rule: AdminRule): string[] {
  const all = PROPERTY_TYPES.every((type) => rule.propertyTypes.includes(type));
  const conditions = ruleConditions(rule);
  const lines = [
    [
      t.requirement[rule.requirement],
      all && conditions.length === 0
        ? null
        : t.summary.for(
            PROPERTY_TYPES.filter((type) => rule.propertyTypes.includes(type))
              .map((type) => t.types[type])
              .join(", "),
          ),
      ...conditions,
    ]
      .filter((part): part is string => part !== null)
      .join(" · "),
  ];
  if (conditions.length > 0 && rule.otherwise !== rule.requirement) {
    lines.push(t.summary.otherwise(t.requirement[rule.otherwise]));
  }
  if (!all && rule.requirement !== "not_applicable") lines.push(t.summary.outside);
  return lines;
}

/** In force at `now`, the next programmée, the past ones (most recent first). */
export function splitVersions(
  versions: readonly AdminRule[],
  now: Date,
): { current: AdminRule | null; next: AdminRule | null; past: AdminRule[] } {
  const start = (rule: AdminRule) =>
    rule.effectiveFrom === null ? -Infinity : Date.parse(rule.effectiveFrom);
  const end = (rule: AdminRule) =>
    rule.effectiveTo === null ? Infinity : Date.parse(rule.effectiveTo);
  const at = now.getTime();
  const sorted = [...versions].sort((a, b) => start(b) - start(a));
  return {
    current: sorted.find((rule) => start(rule) <= at && end(rule) > at) ?? null,
    next: [...sorted].reverse().find((rule) => start(rule) > at) ?? null,
    past: sorted.filter((rule) => end(rule) <= at),
  };
}
