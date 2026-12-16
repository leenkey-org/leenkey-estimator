import type { Database } from "@/types/database";

// The sale file (SPEC-V2 15, decision of 2026-10-08; DECISIONS.md
// 2026-11-18 and 2026-11-23): the documents asked for according to the
// property, by categories (« Documents du bien », « Documents de
// copropriété », « Documents pour le notaire », asked by Cédric on
// 2026-11-22; « Location » for a property sold rented, DECISIONS.md
// 2026-12-05), each with the stage of the sale it is needed for, and those a
// seller may mark « Non concerné » (with a reason). Leenkey never says a
// diagnostic is or is not due: the list is a help, to be confirmed by the
// diagnostician and the notary.

export type DocumentType = Database["public"]["Enums"]["document_type"];
export type PropertyType = Database["public"]["Enums"]["property_type"];
export type DocumentCategory = "property" | "coownership" | "location" | "notary";

export const DOCUMENT_CATEGORIES: readonly DocumentCategory[] = [
  "property",
  "coownership",
  "location",
  "notary",
];

/**
 * The one file a diagnostician gives: the « dossier de diagnostics techniques
 * (DDT) », filed at once (DECISIONS.md 2026-11-23, level A). Never a line of
 * the checklist: its seller says which diagnostics it holds
 * (`documents.covers`), and each of those lines counts as provided.
 */
export const DDT_TYPE = "ddt" satisfies DocumentType;

/**
 * The category of each type, in the order of the lines of the checklist (the
 * order of the client: the title deed, the diagnostics, the Carrez
 * measurement, the tax, the works; then the co-ownership; then the notary).
 */
export const DOCUMENT_CATEGORY: Record<DocumentType, DocumentCategory> = {
  titre_propriete: "property",
  ddt: "property",
  dpe: "property",
  amiante: "property",
  plomb: "property",
  electricite: "property",
  gaz: "property",
  termites: "property",
  erp: "property",
  assainissement: "property",
  carrez: "property",
  audit_energetique: "property",
  certificat_urbanisme: "property",
  taxe_fonciere: "property",
  facture_travaux: "property",
  entretien_chaudiere: "property",
  reglement_copro: "coownership",
  pv_ag: "coownership",
  fiche_synthetique: "coownership",
  carnet_entretien: "coownership",
  plan_pluriannuel_travaux: "coownership",
  appel_charges: "coownership",
  pre_etat_date: "coownership",
  bail: "location",
  quittances_loyer: "location",
  etat_des_lieux: "location",
  avant_contrat: "notary",
  etat_date: "notary",
  autre: "notary",
};

/** Every type that is a line, in the order of the lines of the checklist (not the DDT). */
export const DOCUMENT_ORDER: DocumentType[] = (
  Object.keys(DOCUMENT_CATEGORY) as DocumentType[]
).filter((type) => type !== DDT_TYPE);

/**
 * When a document is needed, so that a seller is not asked for everything at
 * once: from the listing (« Dès la mise en vente »), before the preliminary
 * sale agreement (« Avant le compromis »), before the deed (« Avant la
 * signature »).
 */
export type DocumentStage = "listing" | "agreement" | "deed";

export const DOCUMENT_STAGES: readonly DocumentStage[] = ["listing", "agreement", "deed"];

/**
 * The stage of each type (DECISIONS.md 2026-11-23, to be confirmed by Cédric,
 * Q99): the title deed, the diagnostics and the Carrez measurement from the
 * listing; the tax, the works and the documents of the co-ownership before
 * the agreement; the statement of the managing agent (« état daté ») and
 * what the notary asks besides before the deed.
 */
export const DOCUMENT_STAGE: Record<DocumentType, DocumentStage> = {
  titre_propriete: "listing",
  ddt: "listing",
  dpe: "listing",
  amiante: "listing",
  plomb: "listing",
  electricite: "listing",
  gaz: "listing",
  termites: "listing",
  erp: "listing",
  assainissement: "listing",
  carrez: "listing",
  audit_energetique: "listing",
  certificat_urbanisme: "listing",
  taxe_fonciere: "agreement",
  facture_travaux: "agreement",
  reglement_copro: "agreement",
  pv_ag: "agreement",
  fiche_synthetique: "agreement",
  carnet_entretien: "agreement",
  plan_pluriannuel_travaux: "agreement",
  appel_charges: "agreement",
  pre_etat_date: "agreement",
  // A property sold rented (DECISIONS.md 2026-12-05): the lease from the
  // listing (a buyer asks for it first), the receipts and the inventory of
  // fixtures before the agreement.
  bail: "listing",
  quittances_loyer: "agreement",
  etat_des_lieux: "agreement",
  // Filed once signed (DECISIONS.md 2026-12-13): after the agreement, never in the notary file.
  avant_contrat: "deed",
  entretien_chaudiere: "agreement",
  etat_date: "deed",
  autre: "deed",
};

/**
 * The stages whose documents make the notary file (« Dossier notaire : 12 /
 * 18 pièces », the task « Dossier notaire complet », documents.notary_ready):
 * what the notary needs to write the agreement. The « état daté » comes
 * after it, from the managing agent: it never holds the task back.
 */
export const NOTARY_FILE_STAGES: readonly DocumentStage[] = ["listing", "agreement"];

/**
 * Which documents are asked of a property, from which stage of the sale on a
 * required one holds it back, their validity: data, not code (Cédric,
 * DECISIONS.md 2026-11-27). The rules are versioned rows of
 * `diagnostic_rules`, changed by the team in /admin/diagnostics, and
 * `diagnostic_requirements(property, at)` reads them
 * (leenkey/sale-file/requirements.ts). What stays here is presentation: the
 * category and the stage of each line of the checklist, their order, the
 * types a seller may mark « Non concerné », what a DDT may hold.
 */
export type DiagnosticRequirement = Database["public"]["Enums"]["diagnostic_requirement"];
export type DiagnosticStage = Database["public"]["Enums"]["diagnostic_stage"];

/** The stages of the sale, in their order (none: never blocks). */
export const DIAGNOSTIC_STAGES: readonly DiagnosticStage[] = [
  "none",
  "publication",
  "first_visit",
  "offer",
  "agreement",
];

/** The energy audit (DECISIONS.md 2026-11-26): its line comes after the diagnostics. */
export const ENERGY_AUDIT_TYPE = "audit_energetique" satisfies DocumentType;

/**
 * The documents of a property sold rented (« Loué » at step 2,
 * properties.occupancy; DECISIONS.md 2026-12-05, avenant n° 2): asked by the
 * checklist of such a property only, in the order of the checklist. Code,
 * not a rule of the diagnostics (diagnostic_requirements does not know
 * them): they never hold a transition back, and are never « Non concerné ».
 */
export const RENTAL_DOCUMENTS: readonly DocumentType[] = [
  "bail",
  "quittances_loyer",
  "etat_des_lieux",
];

/**
 * Whether a property is in a co-ownership, from what its seller says at step
 * 2 (« Ce bien est-il en copropriété ? », properties.is_coownership,
 * DECISIONS.md 2026-11-26): always for a flat (one that is not in a
 * co-ownership marks its documents « Non concerné »), never for land, as
 * said for a house or another property.
 */
export function coOwnershipOf(type: PropertyType | null, declared: boolean): boolean {
  if (type === "appartement") return true;
  if (type === "terrain") return false;
  return declared;
}

/**
 * May be « Non concerné »: depends on the building, its installations, its
 * place or its works; the documents of a co-ownership and the Carrez
 * measurement, for a flat that is not in one, or a plan of works the
 * co-ownership does not have; the energy audit, which the diagnostician may
 * say is not due.
 */
export const EXEMPTIBLE_DOCUMENTS: readonly DocumentType[] = [
  "amiante",
  "plomb",
  "electricite",
  "gaz",
  "termites",
  "assainissement",
  "carrez",
  "audit_energetique",
  "pv_ag",
  "reglement_copro",
  "appel_charges",
  "carnet_entretien",
  "fiche_synthetique",
  "plan_pluriannuel_travaux",
  "pre_etat_date",
  "etat_date",
  "facture_travaux",
  "certificat_urbanisme",
];

/**
 * The diagnostics, shared together by « Partager les diagnostics », and what
 * a DDT may cover (the same list in the constraint documents_covers).
 */
export const DIAGNOSTIC_TYPES: readonly DocumentType[] = [
  "dpe",
  "amiante",
  "plomb",
  "electricite",
  "gaz",
  "termites",
  "erp",
  "assainissement",
  "carrez",
];

/**
 * Whether a document dated `date` (YYYY-MM-DD) is older than `months`, the
 * validity its rule gives its type (L3-05, « À actualiser »), on `now`;
 * false without a validity or a date. A help only: Leenkey never says a
 * diagnostic is valid or not, the seller checks with a professional.
 */
export function documentToRefresh(months: number | null, date: string | null, now: Date): boolean {
  if (months === null || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const end = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(end.getTime())) return false;
  end.setUTCMonth(end.getUTCMonth() + months);
  return end.getTime() < now.getTime();
}

/**
 * « Documents périmés ou incomplets » (avenant n° 2, DECISIONS.md
 * 2026-12-08, proposals to confirm with Cédric): the freshness of the
 * documents that are not diagnostics, in code (never a value of an enum, nor
 * a rule of /admin/diagnostics). Read from the date the analysis read in the
 * document (quality « ok »); nothing without a date. A validity the team
 * gives the type in /admin/diagnostics (diagnostic_rules.validity_months)
 * wins over these rules, the PV d'AG count aside.
 *
 * - `tax_notice`: the notice of the property tax of year N is expected from
 *   1 October of N (before, N - 1 is the current one); a notice of an
 *   earlier year is « à actualiser ».
 * - `months`: older than so many months, « à actualiser ».
 * - `minutes`: the notary asks for the minutes of the last `count` general
 *   meetings; fewer filed, or the most recent dated more than `months` ago,
 *   the file is « incomplet ».
 */
export type FreshnessRule =
  | { kind: "tax_notice"; month: number; day: number }
  | { kind: "months"; months: number }
  | { kind: "minutes"; count: number; months: number };

export const FRESHNESS_RULES: Partial<Record<DocumentType, FreshnessRule>> = {
  taxe_fonciere: { kind: "tax_notice", month: 10, day: 1 },
  appel_charges: { kind: "months", months: 12 },
  // A yearly maintenance (DECISIONS.md 2026-12-13).
  entretien_chaudiere: { kind: "months", months: 12 },
  pv_ag: { kind: "minutes", count: 3, months: 15 },
};

/** « À actualiser bientôt »: so many days before the end of a document. */
export const REFRESH_SOON_DAYS = 30;

/** Only a document valid for at least so many months is said « bientôt » (and told so). */
export const REFRESH_SOON_MIN_MONTHS = 3;

/** Analysed documents per property at most (cost; also in document_analysis_claim). */
export const ANALYSED_DOCUMENTS_MAX = 25;

export const SALE_FILE_MAX_BYTES = 20 * 1024 * 1024;
export const SALE_FILE_EXTENSIONS = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
} as const;
export type SaleFileMime = keyof typeof SALE_FILE_EXTENSIONS;

/** The type a file name suggests (« DPE_2025.pdf »), to preselect it; null when none. */
export function guessDocumentType(fileName: string): DocumentType | null {
  const name = fileName.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const rules: [RegExp, DocumentType][] = [
    // A property sold rented (DECISIONS.md 2026-12-05), before « état
    // daté » and « charges », which their names may hold.
    [/etat.des.lieux|\bedl\b/, "etat_des_lieux"],
    // DECISIONS.md 2026-12-13, before « entretien » (carnet) and « promesse ».
    [/(entretien|attestation).{0,20}chaudiere|chaudiere.{0,20}entretien/, "entretien_chaudiere"],
    [/compromis|promesse.de.vente|avant.contrat/, "avant_contrat"],
    [/quittance/, "quittances_loyer"],
    [/\bbail\b|\bbaux\b|contrat.de.location|avenant.au.bail/, "bail"],
    [/audit.energ/, "audit_energetique"],
    [/\bdpe\b|performance.energ/, "dpe"],
    [/amiante/, "amiante"],
    [/plomb|crep/, "plomb"],
    [/electri/, "electricite"],
    [/\bgaz\b/, "gaz"],
    [/termite/, "termites"],
    [/\berp\b|risques/, "erp"],
    [/carrez|mesurage/, "carrez"],
    [/assainissement|spanc/, "assainissement"],
    [/titre|acte.de.vente|\bpropriete/, "titre_propriete"],
    [/taxe.fonciere|fonciere/, "taxe_fonciere"],
    [/urbanisme|bornage/, "certificat_urbanisme"],
    [/pre.?etat/, "pre_etat_date"],
    [/etat.date/, "etat_date"],
    [/pluriannuel|\bppt\b|\bpppt\b/, "plan_pluriannuel_travaux"],
    [/pv|proces.verbal|\bag\b|assemblee/, "pv_ag"],
    [/reglement/, "reglement_copro"],
    [/appel|charges/, "appel_charges"],
    [/carnet/, "carnet_entretien"],
    [/fiche.synthetique|synthetique/, "fiche_synthetique"],
    [/facture|travaux|devis/, "facture_travaux"],
  ];
  // Separators count as word limits.
  const spaced = name.replace(/[_\-.]+/g, " ");
  return rules.find(([pattern]) => pattern.test(spaced))?.[1] ?? null;
}
