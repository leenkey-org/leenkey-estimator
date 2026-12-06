import "server-only";
import { LEASE_KINDS, OCCUPANCY_OPTIONS } from "@/lib/validations/property";
import { DPE_CLASSES } from "@/lib/validations/search";
import { createClient } from "@/lib/supabase/server";
import { sellerAnalysis } from "./analysis-view";
import {
  consistencyDocumentOf,
  consistencyPoints,
  type ConsistencyPoint,
  type Declarations,
} from "./consistency";

// The points to check of a property (« Détection des incohérences »,
// DECISIONS.md 2026-12-06) where the tab « Documents » is not open: the next
// action of the seller's dashboard, the seller's assistant, the back office.
// Read with the session (RLS): the documents of the property and its lease
// for its owner and the team; document_analyses() answers the owner and the
// team only. Never for a buyer.

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: "unavailable" };

/** Rows read at most: far above what a property holds. */
const ROWS_MAX = 200;

/** The documents of a property with their analyses, as the engine reads them. */
async function readDocuments(supabase: Supabase, propertyId: string) {
  const [documents, analyses] = await Promise.all([
    supabase
      .from("documents")
      .select("id, type, title, created_at")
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
  return documents.data.map((row) => {
    const analysis = analysisOf.get(row.id);
    return consistencyDocumentOf({
      id: row.id,
      type: row.type,
      title: row.title,
      createdAt: row.created_at,
      analysis: analysis ? sellerAnalysis(analysis, row.type) : null,
    });
  });
}

/**
 * The points to check of a property whose declarations the caller already
 * has (the seller's own property, as sellerProperty reads it).
 */
export async function propertyConsistency(
  propertyId: string,
  declarations: Declarations,
): Promise<QueryResult<ConsistencyPoint[]>> {
  const supabase = await createClient();
  const documents = await readDocuments(supabase, propertyId);
  if (!documents) return { ok: false, error: "unavailable" };
  return { ok: true, data: consistencyPoints(declarations, documents) };
}

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  values.find((candidate) => candidate === value) ?? null;
const euros = (cents: number | null) => (cents === null ? null : cents / 100);

/**
 * The points to check of a property for the team (back office, read only):
 * its declarations read here, with the session of the admin (RLS: the team
 * reads every property, its lease and its documents).
 */
export async function teamPropertyConsistency(
  propertyId: string,
): Promise<QueryResult<ConsistencyPoint[]>> {
  const supabase = await createClient();
  const [property, documents] = await Promise.all([
    supabase
      .from("properties")
      .select(
        "surface_m2, carrez_m2, dpe_class, ges_class, energy_kwh_m2_year, ges_kg_m2_year, charges_monthly_cents, property_tax_yearly_cents, is_coownership, coownership_dispute, occupancy, lease:property_leases(lease_kind, start_date, rent_monthly_cents, deposit_cents)",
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
  if (!row) return { ok: true, data: [] };
  const lease = (Array.isArray(row.lease) ? row.lease[0] : row.lease) ?? null;
  return {
    ok: true,
    data: consistencyPoints(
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
      documents,
    ),
  };
}
