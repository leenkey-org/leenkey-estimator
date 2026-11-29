import "server-only";
import { sellerAnalysis } from "@/leenkey/sale-file/analysis-view";
import type { createClient } from "@/lib/supabase/server";
import type { KnowledgeDocument } from "./property-knowledge";

// The documents of the sale file of a property and their analyses, read
// with the session of its seller (RLS: their own documents and shares;
// document_analyses() answers the owner of the property only), for a
// suggested reply (property-knowledge.ts). Only public.documents: never a
// financing document, never an identity document, which live in other
// tables. The file itself is never read here, nor its extracted text: what
// the assistant knows of a document is the analysis already stored (L3-05).

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Rows read at most: far above what a property holds. */
const ROWS_MAX = 200;

export async function sellerKnowledgeDocuments(
  supabase: Supabase,
  propertyId: string,
): Promise<{ ok: true; data: KnowledgeDocument[] } | { ok: false }> {
  const [documents, analyses] = await Promise.all([
    supabase
      .from("documents")
      .select("id, property_id, type, title, created_at, covers, shares:document_shares(buyer_id)")
      .eq("property_id", propertyId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(ROWS_MAX),
    supabase.rpc("document_analyses", { p_property: propertyId }),
  ]);
  if (documents.error) {
    console.error("[ai] knowledge documents read failed", {
      entity_id: propertyId,
      code: documents.error.code,
    });
    return { ok: false };
  }
  // Without the analyses the documents are still named, as not analysed.
  if (analyses.error) {
    console.error("[ai] knowledge analyses read failed", {
      entity_id: propertyId,
      code: analyses.error.code,
    });
  }
  const analysisOf = new Map((analyses.data ?? []).map((row) => [row.document_id, row]));
  return {
    ok: true,
    data: documents.data.map((row) => {
      const analysis = analysisOf.get(row.id);
      return {
        id: row.id,
        propertyId: row.property_id,
        type: row.type,
        title: row.title,
        createdAt: row.created_at,
        covers: row.covers,
        sharedWith: row.shares.map((share) => share.buyer_id),
        // Checked again as the tab of the seller does: done and readable, or nothing.
        analysis: analysis ? sellerAnalysis(analysis, row.type).analysis : null,
      };
    }),
  };
}
