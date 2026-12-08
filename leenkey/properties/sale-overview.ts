import "server-only";
import { cache } from "react";
import type { Progress } from "@/core/steps/types";
import { listConversations } from "@/leenkey/messaging/queries";
import type { ConversationSummary } from "@/leenkey/messaging/types";
import { sellerFileReviews, type SpaceFileReview } from "@/leenkey/sale-file/consistency-data";
import { refreshCount } from "@/leenkey/sale-file/freshness";
import { createClient } from "@/lib/supabase/server";
import { getNextAction, situationOf, type NextAction } from "./next-action";
import type { QueryResult, SellerProperty } from "./queries";
import { salesProgress } from "./sale";
import { saleCounters, type SaleCounters } from "./seller-space";

// What « Mon espace vendeur » and the frame of « Ma vente » read of the sales
// of a seller (avenant n° 2, DECISIONS.md 2026-12-08), with their session
// (RLS: their own properties only): for every property at once, never one
// read per property: the progress (salesProgress), the conversations
// (listConversations, once), the offers to answer (offer_for_seller), the
// visits to come and, when asked, the files (sellerFileReviews).

export type SaleOverview = {
  /** null: no progress for this property yet. */
  progress: Progress | null;
  /** null: nothing to do but wait, or sold (the recap takes its place). */
  nextAction: NextAction | null;
  counters: SaleCounters;
  /** The review of its file; null when not read (sold, not asked, unavailable). */
  review: SpaceFileReview | null;
};

export type SalesOverview = {
  sales: Map<string, SaleOverview>;
  /** The conversations of the seller, all their properties (already read). */
  conversations: ConversationSummary[];
};

export async function salesOverview(
  properties: readonly SellerProperty[],
  {
    now = new Date(),
    files = true,
  }: {
    now?: Date;
    /** Read the files (documents missing, to refresh, points to check): heavier. */
    files?: boolean;
  } = {},
): Promise<QueryResult<SalesOverview>> {
  const ids = properties.map((property) => property.id);
  if (ids.length === 0) return { ok: true, data: { sales: new Map(), conversations: [] } };
  const supabase = await createClient();
  // A sold property: its file is no longer worked on (as saleSituation).
  const reviewed = properties.filter((property) => property.listingStatus !== "sold");
  const [progress, conversations, offers, visits, reviews] = await Promise.all([
    salesProgress(ids),
    listConversations(),
    supabase.from("offer_for_seller").select("property_id, status").in("property_id", ids),
    supabase
      .from("visits")
      .select("property_id, slot:visit_slots!inner(starts_at)")
      .in("property_id", ids)
      .eq("status", "confirmed")
      .gt("slot.starts_at", now.toISOString()),
    files ? sellerFileReviews(reviewed) : Promise.resolve(null),
  ]);
  if (!progress.ok || !conversations.ok) return { ok: false, error: "unavailable" };
  if (offers.error || visits.error) {
    console.error("[properties] sales overview read failed", {
      code: offers.error?.code ?? visits.error?.code,
    });
    return { ok: false, error: "unavailable" };
  }
  // The files are a help: unread, the counters say nothing of them.
  const reviewOf = reviews?.ok ? reviews.data : null;
  const counters = saleCounters(ids, {
    conversations: conversations.data,
    offers: offers.data.flatMap((row) =>
      row.property_id ? [{ propertyId: row.property_id, status: row.status }] : [],
    ),
    visits: visits.data.map((row) => ({ propertyId: row.property_id })),
    files: reviewOf
      ? new Map(
          [...reviewOf].map(([id, review]) => [
            id,
            {
              missing: review.missing,
              refresh: refreshCount(review.refresh),
              points: review.points.length,
            },
          ]),
        )
      : null,
  });
  const sales = new Map<string, SaleOverview>();
  for (const property of properties) {
    const sale = progress.data.get(property.id) ?? null;
    const review = reviewOf?.get(property.id) ?? null;
    const situation = sale
      ? situationOf(
          property,
          sale,
          conversations.data,
          review ? { points: review.points.length, refresh: refreshCount(review.refresh) } : null,
        )
      : null;
    sales.set(property.id, {
      progress: sale,
      nextAction: situation ? getNextAction(situation, now) : null,
      counters: counters.get(property.id) ?? {
        unread: 0,
        offersToAnswer: 0,
        visitsToCome: 0,
        documentsMissing: null,
        documentsToRefresh: null,
        pointsToCheck: null,
      },
      review,
    });
  }
  return { ok: true, data: { sales, conversations: conversations.data } };
}

/**
 * The overview of one property of the seller, read once per request: the
 * frame of « Ma vente » (header, counters of its sections) and its dashboard
 * share it. Null when it could not be read.
 */
export const propertySaleOverview = cache(async function propertySaleOverview(
  property: SellerProperty,
): Promise<{ sale: SaleOverview; conversations: ConversationSummary[] } | null> {
  const result = await salesOverview([property]);
  const sale = result.ok ? result.data.sales.get(property.id) : undefined;
  return result.ok && sale ? { sale, conversations: result.data.conversations } : null;
});
