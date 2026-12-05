import {
  buildChecklist as buildFromRequirements,
  type Checklist,
  type ChecklistProperty,
  type Exemption,
  type FiledDocument,
  type RequirementLine,
} from "@/leenkey/sale-file/checklist";
import {
  coOwnershipOf,
  DIAGNOSTIC_TYPES,
  DOCUMENT_ORDER,
  type DocumentType,
  type PropertyType,
} from "@/lib/config/documents";

// The rules of the sale file as lib/config/documents.ts wrote them on
// 2026-11-26, frozen: the first rows of diagnostic_rules
// (20261127100000_diagnostic_rules.sql) are this, and
// supabase/tests/rls_diagnostic_rules.sql checks the SQL against the matrix
// these functions make (diagnostic-matrix.test.ts keeps the two equal). The
// unit tests of the checklist read their requirements from here, as the
// application reads them from the database (diagnostic_requirements); the
// rule of the DPE at the sending and of the DDT at the first visit
// (2026-11-27) is in blocking stages, which the checklist does not read.

const BUILDING: readonly DocumentType[] = [
  "titre_propriete",
  "dpe",
  "amiante",
  "plomb",
  "electricite",
  "gaz",
  "termites",
  "erp",
];
const HOUSE: readonly DocumentType[] = [
  ...BUILDING,
  "assainissement",
  "taxe_fonciere",
  "facture_travaux",
];
export const PROPERTY_DOCUMENTS: Record<PropertyType, readonly DocumentType[]> = {
  appartement: [...BUILDING, "taxe_fonciere", "facture_travaux"],
  maison: HOUSE,
  terrain: ["titre_propriete", "erp", "certificat_urbanisme", "taxe_fonciere"],
  autre: HOUSE,
};
export const CO_OWNERSHIP_DOCUMENTS: readonly DocumentType[] = [
  "carrez",
  "reglement_copro",
  "pv_ag",
  "fiche_synthetique",
  "carnet_entretien",
  "plan_pluriannuel_travaux",
  "appel_charges",
  "pre_etat_date",
  "etat_date",
];
export const OPTIONAL_DOCUMENTS: readonly DocumentType[] = ["autre"];
export const ENERGY_AUDIT_TYPE = "audit_energetique" satisfies DocumentType;
export const ENERGY_AUDIT_CLASSES: readonly string[] = ["E", "F", "G"];
export const DOCUMENT_VALIDITY_MONTHS: Partial<Record<DocumentType, number>> = {
  dpe: 120,
  electricite: 36,
  gaz: 36,
  assainissement: 36,
  plomb: 12,
  termites: 6,
  erp: 6,
  pre_etat_date: 1,
};

export function energyAuditAsked(property: {
  type: PropertyType | null;
  coOwnership: boolean;
  dpe: string | null;
  dpeExempt?: boolean;
  dpeKind?: string;
}): boolean {
  return (
    (property.type === "maison" || property.type === "autre") &&
    !property.coOwnership &&
    property.dpeExempt !== true &&
    property.dpeKind !== "tertiaire" &&
    property.dpe !== null &&
    ENERGY_AUDIT_CLASSES.includes(property.dpe)
  );
}

export function offeredDocuments(type: PropertyType | null): DocumentType[] {
  return type === "terrain" ? [...OPTIONAL_DOCUMENTS] : [ENERGY_AUDIT_TYPE, ...OPTIONAL_DOCUMENTS];
}

export function inCoOwnership(type: PropertyType | null, coproLots: number | null): boolean {
  return coOwnershipOf(type, (coproLots ?? 0) > 0);
}

export function requiredDocuments(
  type: PropertyType | null,
  coOwnership: boolean = type === "appartement",
  energyAudit: boolean = false,
): DocumentType[] {
  const asked = PROPERTY_DOCUMENTS[type ?? "autre"];
  const all = [
    ...asked,
    ...(coOwnership && type !== "terrain" ? CO_OWNERSHIP_DOCUMENTS : []),
    ...(energyAudit && type !== "terrain" ? [ENERGY_AUDIT_TYPE] : []),
  ];
  return DOCUMENT_ORDER.filter((document) => all.includes(document));
}

export function ddtDiagnostics(
  type: PropertyType | null,
  coOwnership: boolean = type === "appartement",
): DocumentType[] {
  return requiredDocuments(type, coOwnership).filter((document) =>
    DIAGNOSTIC_TYPES.includes(document),
  );
}

/** The property as the checklist of 2026-11-26 read it. */
export type LegacyProperty = {
  type: PropertyType | null;
  coOwnership: boolean;
  energyAudit?: boolean;
};

export function checklistProperty(property: {
  type: PropertyType | null;
  coproLots: number | null;
  coOwnership?: boolean;
  dpe?: string | null;
  dpeExempt?: boolean;
  dpeKind?: string;
}): LegacyProperty {
  const coOwnership =
    property.coOwnership === undefined
      ? inCoOwnership(property.type, property.coproLots)
      : coOwnershipOf(property.type, property.coOwnership);
  return {
    type: property.type,
    coOwnership,
    energyAudit: energyAuditAsked({
      type: property.type,
      coOwnership,
      dpe: property.dpe ?? null,
      dpeExempt: property.dpeExempt,
      dpeKind: property.dpeKind,
    }),
  };
}

/** What diagnostic_requirements gives for such a property under the rules of the origin. */
export function legacyRequirements(
  property: PropertyType | null | LegacyProperty,
): RequirementLine[] {
  const legacy =
    property !== null && typeof property === "object"
      ? property
      : { type: property, coOwnership: property === "appartement" };
  const required = requiredDocuments(legacy.type, legacy.coOwnership, legacy.energyAudit);
  const optional = offeredDocuments(legacy.type).filter((type) => !required.includes(type));
  return DOCUMENT_ORDER.map((type) => ({
    type,
    requirement: required.includes(type)
      ? "required"
      : optional.includes(type)
        ? "optional"
        : "not_applicable",
    validityMonths: DOCUMENT_VALIDITY_MONTHS[type] ?? null,
  }));
}

export function legacyProperty(property: PropertyType | null | LegacyProperty): ChecklistProperty {
  const type = property !== null && typeof property === "object" ? property.type : property;
  return { type, rented: false, requirements: legacyRequirements(property) };
}

/** buildChecklist with the requirements of the origin, called as on 2026-11-26. */
export function buildChecklist(
  property: PropertyType | null | LegacyProperty,
  documents: readonly FiledDocument[],
  exemptions: readonly Exemption[],
  dpeExemption: string | null = null,
  now: Date = new Date(),
): Checklist {
  return buildFromRequirements(legacyProperty(property), documents, exemptions, dpeExemption, now);
}
