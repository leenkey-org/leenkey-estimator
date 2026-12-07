import "server-only";
import { LEASE_KINDS, OCCUPANCY_OPTIONS } from "@/lib/validations/property";
import { DPE_CLASSES } from "@/lib/validations/search";
import { createClient } from "@/lib/supabase/server";
import { sellerAnalysis } from "./analysis-view";
import { buildChecklist, type FiledDocument } from "./checklist";
import {
  consistencyDocumentOf,
  consistencyPoints,
  type ConsistencyDocument,
  type ConsistencyPoint,
  type Declarations,
} from "./consistency";
import { refreshList, type RefreshItem } from "./freshness";
import { checklistPropertyOf, diagnosticRequirements, type ChecklistFacts } from "./requirements";

// The points to check of a property (« Détection des incohérences »,
// DECISIONS.md 2026-12-06) and its documents to refresh or to complete
// (avenant n° 2, DECISIONS.md 2026-12-08) where the tab « Documents » is not
// open: the next action of the seller's dashboard, the seller's assistant,
// the back office.
// Read with the session (RLS): the documents of the property and its lease
// for its owner and the team; document_analyses() answers the owner and the
// team only. Never for a buyer.

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: "unavailable" };

/** Rows read at most: far above what a property holds. */
const ROWS_MAX = 200;

/** The documents of a property with their analyses, as the engines read them. */
async function readDocuments(
  supabase: Supabase,
  propertyId: string,
): Promise<{ consistency: ConsistencyDocument[]; filed: FiledDocument[] } | null> {
  const [documents, analyses] = await Promise.all([
    supabase
      .from("documents")
      .select("id, type, title, created_at, covers")
      .eq("property_id", propertyId)
      .is("deleted_at", null)
      .order("created_at")
      .limit(ROWS_MAX),
    supabase.rpc("document_analyses", { p_property: propertyId }),
  ]);
  if (documents.error || analyses.error) {
    console.error("[sale-file] consistency documents read failed", {
      entity_id: propertyId,
      code: documents.error?.code ?? analyses.error?.code,
    });
    return null;
  }
  const analysisOf = new Map(analyses.data.map((row) => [row.document_id, row]));
  const rows = documents.data.map((row) => {
    const found = analysisOf.get(row.id);
    return { row, analysis: found ? sellerAnalysis(found, row.type) : null };
  });
  return {
    consistency: rows.map(({ row, analysis }) =>
      consistencyDocumentOf({
        id: row.id,
        type: row.type,
        title: row.title,
        createdAt: row.created_at,
        analysis,
      }),
    ),
    // « À actualiser »: from the date read in a document that is what it says.
    filed: rows.map(({ row, analysis }) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      createdAt: row.created_at,
      covers: row.covers,
      documentDate: analysis?.analysis?.quality === "ok" ? analysis.analysis.date : null,
    })),
  };
}

/** The list « Documents à actualiser ou à compléter » of a property, from its documents read. */
async function readRefresh(
  supabase: Supabase,
  propertyId: string,
  facts: ChecklistFacts,
  filed: readonly FiledDocument[],
): Promise<RefreshItem[] | null> {
  const requirements = await diagnosticRequirements(propertyId, undefined, supabase);
  if (!requirements.ok) return null;
  const checklist = buildChecklist(checklistPropertyOf(facts, requirements.data), filed, []);
  return refreshList(checklist.groups.flatMap((group) => group.lines));
}

export type FileReview = {
  /** « Points à vérifier » (DECISIONS.md 2026-12-06). */
  points: ConsistencyPoint[];
  /** « Documents à actualiser ou à compléter » (DECISIONS.md 2026-12-08). */
  refresh: RefreshItem[];
};

/**
 * The points to check and the documents to refresh of the seller's own
 * property, whose declarations, type and occupancy the caller already has
 * (sellerProperty). One read of the documents for both.
 */
export async function propertyFileReview(
  propertyId: string,
  declarations: Declarations & Pick<ChecklistFacts, "type">,
): Promise<QueryResult<FileReview>> {
  const supabase = await createClient();
  const documents = await readDocuments(supabase, propertyId);
  if (!documents) return { ok: false, error: "unavailable" };
  const refresh = await readRefresh(
    supabase,
    propertyId,
    { type: declarations.type, occupancy: declarations.occupancy },
    documents.filed,
  );
  if (!refresh) return { ok: false, error: "unavailable" };
  return {
    ok: true,
    data: { points: consistencyPoints(declarations, documents.consistency), refresh },
  };
}

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  values.find((candidate) => candidate === value) ?? null;
const euros = (cents: number | null) => (cents === null ? null : cents / 100);

/**
 * The points to check of a property for the team (back office, read only):
 * its declarations read here, with the session of the admin (RLS: the team
 * reads every property, its lease and its documents).
 */
export async function teamPropertyFileReview(propertyId: string): Promise<QueryResult<FileReview>> {
  const supabase = await createClient();
  const [property, documents] = await Promise.all([
    supabase
      .from("properties")
      .select(
        "type, surface_m2, carrez_m2, dpe_class, ges_class, energy_kwh_m2_year, ges_kg_m2_year, charges_monthly_cents, property_tax_yearly_cents, is_coownership, coownership_dispute, occupancy, lease:property_leases(lease_kind, start_date, rent_monthly_cents, deposit_cents)",
      )
      .eq("id", propertyId)
      .maybeSingle(),
    readDocuments(supabase, propertyId),
  ]);
  if (property.error || !documents) {
    console.error("[sale-file] team consistency read failed", {
      entity_id: propertyId,
      code: property.error?.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const row = property.data;
  if (!row) return { ok: true, data: { points: [], refresh: [] } };
  const lease = (Array.isArray(row.lease) ? row.lease[0] : row.lease) ?? null;
  const refresh = await readRefresh(
    supabase,
    propertyId,
    { type: row.type, occupancy: row.occupancy },
    documents.filed,
  );
  if (!refresh) return { ok: false, error: "unavailable" };
  const points = consistencyPoints(
    {
      surfaceM2: row.surface_m2 === null ? null : Number(row.surface_m2),
      carrezM2: row.carrez_m2 === null ? null : Number(row.carrez_m2),
      dpe: oneOf(DPE_CLASSES, row.dpe_class),
      ges: oneOf(DPE_CLASSES, row.ges_class),
      energyKwhM2Year: row.energy_kwh_m2_year,
      gesKgM2Year: row.ges_kg_m2_year,
      chargesMonthlyEuros: euros(row.charges_monthly_cents),
      propertyTaxYearlyEuros: euros(row.property_tax_yearly_cents),
      coOwnership: row.is_coownership,
      coproDispute: row.coownership_dispute,
      occupancy: oneOf(OCCUPANCY_OPTIONS, row.occupancy),
      leaseKind: oneOf(LEASE_KINDS, lease?.lease_kind ?? null),
      leaseStart: lease?.start_date ?? null,
      rentMonthlyEuros: euros(lease?.rent_monthly_cents ?? null),
      depositEuros: euros(lease?.deposit_cents ?? null),
    },
    documents.consistency,
  );
  return { ok: true, data: { points, refresh } };
}
