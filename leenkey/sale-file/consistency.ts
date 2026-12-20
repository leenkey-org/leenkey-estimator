import { chargesMonthlyCents } from "@/leenkey/properties/charges";
import type { DocumentType } from "@/lib/config/documents";
import { formatAmount, formatDay, formatSurface } from "@/lib/format";
import { frSaleFile } from "@/lib/i18n/sections/saleFile";
import type {
  CheckedFactKey,
  CheckedFacts,
  DocumentAnalysis,
  PublicFactKey,
  PublicFacts,
} from "@/lib/validations/document-analysis";
import type { Characteristics } from "@/lib/validations/property";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { saleFile: frSaleFile } as const;

const t = fr.saleFile.consistency;

// « Détection des incohérences » (avenant n° 2, DECISIONS.md 2026-12-06):
// what the seller declared (step 2, the lease) against what the assistant
// read in the documents they filed (the public facts and the checked facts
// of each analysis, never a text of the model). Pure and unit-tested. The
// assistant reads, it does not judge: each difference is a point to check,
// worded without a verdict. Nothing when a side is missing (not declared,
// not read). For a value, the most recent document that gives it is the
// reference (an older DPE replaced by a new one says nothing). The dispute
// in the co-ownership (DECISIONS.md 2026-12-04) is one of these points.
// Shown to the seller (tab « Documents ») and to the team (back office),
// never to a buyer, never on a listing, never in the buyer's assistant.

/** What the seller declared that is compared (their characteristics and lease). */
export type Declarations = Pick<
  Characteristics,
  | "surfaceM2"
  | "carrezM2"
  | "dpe"
  | "ges"
  | "energyKwhM2Year"
  | "gesKgM2Year"
  | "chargesYearlyEuros"
  | "propertyTaxYearlyEuros"
  | "coOwnership"
  | "coproDispute"
  | "occupancy"
  | "leaseKind"
  | "leaseStart"
  | "rentMonthlyEuros"
  | "depositEuros"
>;

/** A document of the file; `read` when its analysis is done and the document « ok ». */
export type ConsistencyDocument = {
  id: string;
  type: DocumentType;
  title: string;
  /** When it was filed (ISO). */
  filedAt: string;
  read: {
    /** The date the analysis read in the document (AAAA-MM-JJ), if any. */
    date: string | null;
    publicFacts: PublicFacts;
    checkedFacts: CheckedFacts;
  } | null;
};

export const CONSISTENCY_KINDS = [
  "dpe_class",
  "ges_class",
  "energy",
  "emissions",
  "surface",
  "carrez",
  "charges",
  "property_tax",
  "lease_kind",
  "rent",
  "deposit",
  "lease_start",
  "occupancy",
  "dispute_mentioned",
  "dispute_not_found",
  "coownership",
] as const;
export type ConsistencyKind = (typeof CONSISTENCY_KINDS)[number];

export type ConsistencyPoint = {
  kind: ConsistencyKind;
  /** The name of what is compared (« Classe énergie (DPE) »). */
  field: string;
  /** What the seller declared, written for the sentence; null: not answered. */
  declared: string | null;
  /** What the document says, written for the sentence; null when the sentence says it. */
  found: string | null;
  documents: { id: string; title: string }[];
  /** Always a point to check: never an error. */
  severity: "check";
  /** A word more: the rent may have been revised since the lease. */
  note: "rent_revision" | null;
};

/** The tolerances of DECISIONS.md 2026-12-06: relative, and an absolute floor. */
export const TOLERANCES = {
  energy: { relative: 0.05, absolute: 0 },
  emissions: { relative: 0.05, absolute: 0 },
  surface: { relative: 0.05, absolute: 2 },
  carrez: { relative: 0.01, absolute: 0.5 },
  charges: { relative: 0.15, absolute: 0 },
  propertyTax: { relative: 0.1, absolute: 0 },
  rent: { relative: 0.02, absolute: 0 },
} as const;

/** Co-ownership documents: filed for a property said outside one, a point to check. */
const CO_OWNERSHIP_DOCUMENTS: readonly DocumentType[] = [
  "pv_ag",
  "reglement_copro",
  "appel_charges",
];
/** Where the DPE is read: the DPE, and a DDT that holds one. */
const DPE_SOURCES: readonly DocumentType[] = ["dpe", "ddt"];

/** Floating values: a hair of difference is no difference. */
const EPSILON = 1e-6;

/** Beyond the tolerance: more than the relative share of the declared value and than the floor. */
export function beyond(
  declared: number,
  found: number,
  tolerance: { relative: number; absolute: number },
): boolean {
  const allowed = Math.max(Math.abs(declared) * tolerance.relative, tolerance.absolute);
  return Math.abs(found - declared) > allowed + EPSILON;
}

/** « 1 150 », « 215,5 »: the spaces of the format narrow and unbreakable, as lib/format. */
const number = (value: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\s\u00A0\u202F]/g, "\u202F");
/** « 850 € », « 126,67 € »: an amount in euros, its cents kept when it has some. */
const euros = (value: number) => formatAmount(Math.round(value * 100));

/** The month a recurring amount stands for (a quarter is 3 months, a year 12). */
export function monthlyOf(amount: {
  montant: number;
  periode: "mois" | "trimestre" | "an";
}): number {
  return amount.montant / (amount.periode === "trimestre" ? 3 : amount.periode === "an" ? 12 : 1);
}

/** Most recent first: the date read in the document, else the day it was filed. */
function recency(document: ConsistencyDocument): string {
  return `${document.read?.date ?? document.filedAt.slice(0, 10)}|${document.filedAt}`;
}

const newestFirst = (documents: readonly ConsistencyDocument[]) =>
  [...documents].sort((a, b) => recency(b).localeCompare(recency(a)));

const pick = (documents: readonly ConsistencyDocument[]) =>
  documents.map(({ id, title }) => ({ id, title }));

/** The most recent read document of these types that gives this checked fact. */
function latestChecked<Key extends CheckedFactKey>(
  documents: readonly ConsistencyDocument[],
  types: readonly DocumentType[],
  key: Key,
): { document: ConsistencyDocument; value: NonNullable<CheckedFacts[Key]> } | null {
  for (const document of newestFirst(documents)) {
    if (!types.includes(document.type)) continue;
    const value = document.read?.checkedFacts[key];
    if (value !== undefined && value !== null) return { document, value };
  }
  return null;
}

/** The most recent read document of this type that gives this public fact. */
function latestPublic<Key extends PublicFactKey>(
  documents: readonly ConsistencyDocument[],
  type: DocumentType,
  key: Key,
): { document: ConsistencyDocument; value: NonNullable<PublicFacts[Key]> } | null {
  for (const document of newestFirst(documents)) {
    if (document.type !== type) continue;
    const value = document.read?.publicFacts[key];
    if (value !== undefined && value !== null) return { document, value };
  }
  return null;
}

function point(
  kind: ConsistencyKind,
  declared: string | null,
  found: string | null,
  documents: readonly ConsistencyDocument[],
  note: ConsistencyPoint["note"] = null,
): ConsistencyPoint {
  return {
    kind,
    field:
      t.fields[kind === "dispute_mentioned" || kind === "dispute_not_found" ? "dispute" : kind],
    declared,
    found,
    documents: pick(documents),
    severity: "check",
    note,
  };
}

/** The dispute said at step 2 against the minutes read (DECISIONS.md 2026-12-04). */
function disputePoint(
  declarations: Declarations,
  documents: readonly ConsistencyDocument[],
): ConsistencyPoint | null {
  if (!declarations.coOwnership) return null;
  const read = documents.filter((document) => document.type === "pv_ag" && document.read);
  const mentioning = read.filter(
    (document) => document.read?.publicFacts.procedure_en_cours === "oui",
  );
  const declared = declarations.coproDispute;
  if (mentioning.length > 0 && declared !== true) {
    return point(
      "dispute_mentioned",
      declared === false ? t.values.no : null,
      t.values.dispute,
      mentioning,
    );
  }
  if (declared === true && read.length > 0 && mentioning.length === 0) {
    return point("dispute_not_found", t.values.yes, null, read);
  }
  return null;
}

/**
 * The points to check of a property: its declarations against its
 * documents, in the order of the fields of step 2, then the lease, then
 * the occupancy and the co-ownership.
 */
export function consistencyPoints(
  declarations: Declarations,
  documents: readonly ConsistencyDocument[],
): ConsistencyPoint[] {
  const points: ConsistencyPoint[] = [];
  const read = documents.filter((document) => document.read !== null);

  // The DPE: its classes, its figures, the surface it is made for.
  const energyClass = latestChecked(read, DPE_SOURCES, "classe_energie");
  if (declarations.dpe && energyClass && energyClass.value !== declarations.dpe) {
    points.push(point("dpe_class", declarations.dpe, energyClass.value, [energyClass.document]));
  }
  const gesClass = latestChecked(read, DPE_SOURCES, "classe_ges");
  if (declarations.ges && gesClass && gesClass.value !== declarations.ges) {
    points.push(point("ges_class", declarations.ges, gesClass.value, [gesClass.document]));
  }
  const energy = latestChecked(read, DPE_SOURCES, "conso_kwh_m2");
  if (
    declarations.energyKwhM2Year !== null &&
    energy &&
    beyond(declarations.energyKwhM2Year, energy.value, TOLERANCES.energy)
  ) {
    points.push(
      point(
        "energy",
        t.values.kwh(number(declarations.energyKwhM2Year)),
        t.values.kwh(number(energy.value)),
        [energy.document],
      ),
    );
  }
  const emissions = latestChecked(read, DPE_SOURCES, "emissions_kg_m2");
  if (
    declarations.gesKgM2Year !== null &&
    emissions &&
    beyond(declarations.gesKgM2Year, emissions.value, TOLERANCES.emissions)
  ) {
    points.push(
      point(
        "emissions",
        t.values.kg(number(declarations.gesKgM2Year)),
        t.values.kg(number(emissions.value)),
        [emissions.document],
      ),
    );
  }
  const surface = latestChecked(read, DPE_SOURCES, "surface_m2");
  if (
    declarations.surfaceM2 !== null &&
    surface &&
    beyond(declarations.surfaceM2, surface.value, TOLERANCES.surface)
  ) {
    points.push(
      point("surface", formatSurface(declarations.surfaceM2, 2), formatSurface(surface.value, 2), [
        surface.document,
      ]),
    );
  }

  // The Carrez measurement.
  const carrez = latestPublic(read, "carrez", "surface_carrez");
  if (
    declarations.carrezM2 !== null &&
    carrez &&
    beyond(declarations.carrezM2, carrez.value, TOLERANCES.carrez)
  ) {
    points.push(
      point("carrez", formatSurface(declarations.carrezM2, 2), formatSurface(carrez.value, 2), [
        carrez.document,
      ]),
    );
  }

  // The charges of the co-ownership, compared as a month (stored so).
  const charges = latestPublic(read, "appel_charges", "charges");
  if (declarations.chargesYearlyEuros !== null && charges) {
    const monthly = monthlyOf(charges.value);
    // Declared per year (DECISIONS.md 2026-12-20); its month, as it is stored.
    const declaredMonthly = chargesMonthlyCents(declarations.chargesYearlyEuros) / 100;
    if (beyond(declaredMonthly, monthly, TOLERANCES.charges)) {
      points.push(
        point(
          "charges",
          // As the seller declared them: the year, then its month.
          t.values.chargesDeclared(
            euros(declarations.chargesYearlyEuros),
            euros(Math.round(declaredMonthly)),
          ),
          charges.value.periode === "mois"
            ? t.values.monthly(euros(charges.value.montant))
            : t.values.recurring(
                euros(charges.value.montant),
                charges.value.periode,
                euros(Math.round(monthly * 100) / 100),
              ),
          [charges.document],
        ),
      );
    }
  }

  // The property tax.
  const tax = latestPublic(read, "taxe_fonciere", "taxe_fonciere");
  if (
    declarations.propertyTaxYearlyEuros !== null &&
    tax &&
    beyond(declarations.propertyTaxYearlyEuros, tax.value.montant, TOLERANCES.propertyTax)
  ) {
    points.push(
      point(
        "property_tax",
        t.values.yearly(euros(declarations.propertyTaxYearlyEuros)),
        t.values.taxYear(euros(tax.value.montant), tax.value.annee),
        [tax.document],
      ),
    );
  }

  // The lease, for a property sold rented.
  if (declarations.occupancy === "loue") {
    const kind = latestChecked(read, ["bail"], "nature");
    if (declarations.leaseKind && kind && kind.value !== declarations.leaseKind) {
      points.push(
        point(
          "lease_kind",
          t.values.leaseKinds[declarations.leaseKind],
          t.values.leaseKinds[kind.value],
          [kind.document],
        ),
      );
    }
    const rent = latestChecked(read, ["bail"], "loyer_mensuel");
    if (
      declarations.rentMonthlyEuros !== null &&
      rent &&
      beyond(declarations.rentMonthlyEuros, rent.value, TOLERANCES.rent)
    ) {
      // The rent of today may be the rent of the lease revised: a question, not an error.
      points.push(
        point(
          "rent",
          t.values.monthly(euros(declarations.rentMonthlyEuros)),
          t.values.monthly(euros(rent.value)),
          [rent.document],
          "rent_revision",
        ),
      );
    }
    const deposit = latestChecked(read, ["bail"], "depot_garantie");
    if (
      declarations.depositEuros !== null &&
      deposit &&
      Math.abs(deposit.value - declarations.depositEuros) > 0.005
    ) {
      points.push(
        point("deposit", euros(declarations.depositEuros), euros(deposit.value), [
          deposit.document,
        ]),
      );
    }
    const start = latestChecked(read, ["bail"], "date_effet");
    if (declarations.leaseStart && start && start.value !== declarations.leaseStart) {
      points.push(
        point("lease_start", formatDay(declarations.leaseStart), formatDay(start.value), [
          start.document,
        ]),
      );
    }
  }

  // Said free at the sale, and a lease filed (read or not).
  if (declarations.occupancy === "libre") {
    const leases = documents.filter((document) => document.type === "bail");
    if (leases.length > 0) points.push(point("occupancy", t.values.free, t.values.lease, leases));
  }

  // The dispute in the co-ownership.
  const dispute = disputePoint(declarations, documents);
  if (dispute) points.push(dispute);

  // Said outside a co-ownership, and co-ownership documents filed (read or not).
  if (!declarations.coOwnership) {
    const filed = documents.filter((document) => CO_OWNERSHIP_DOCUMENTS.includes(document.type));
    if (filed.length > 0) {
      points.push(
        point("coownership", t.values.notCoOwnership, t.values.coOwnershipDocument, filed),
      );
    }
  }
  return points;
}

/** A document of the file as the engine reads it, from its analysis as the seller's tab has it. */
export function consistencyDocumentOf(document: {
  id: string;
  type: DocumentType;
  title: string;
  createdAt: string;
  analysis: { status: string; analysis: DocumentAnalysis | null } | null;
}): ConsistencyDocument {
  const analysis = document.analysis?.status === "done" ? document.analysis.analysis : null;
  return {
    id: document.id,
    type: document.type,
    title: document.title,
    filedAt: document.createdAt,
    read:
      analysis && analysis.quality === "ok"
        ? {
            date: analysis.date,
            publicFacts: analysis.public_facts,
            checkedFacts: analysis.checked_facts ?? {},
          }
        : null,
  };
}

/** The sentence of a point (« Vous avez indiqué X ; le document « titre » indique Y. »). */
export function consistencySentence(point: ConsistencyPoint, reader: "seller" | "team"): string {
  const sentence = t.sentence(
    reader,
    point.kind,
    point.declared,
    point.documents.map((document) => document.title),
    point.found,
  );
  return point.note === "rent_revision" ? `${sentence} ${t.rentRevision}` : sentence;
}
