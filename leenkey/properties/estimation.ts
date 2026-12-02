import "server-only";
import { requireProfile } from "@/core/auth/session";
import { createClient } from "@/lib/supabase/server";
import { creationStep, inCreation } from "./creation";
import { answersFromEstimation } from "./from-estimation";
import { sellerProperty } from "./queries";

export type EstimationStart =
  /** Not readable: an anonymous analysis to attach first (or someone else's). */
  | { state: "claim" }
  /** A property was already made from it: its step, never a second one. */
  | { state: "resume"; href: string }
  | { state: "new"; madeAt: string; address: string | null };

/**
 * /vendeur/biens/nouveau?estimation= (L1-13b, SPEC-V2 8.2 and 8.3), with the
 * seller's session: their analysis starts the creation. null when it cannot
 * be read: the creation goes on without it.
 */
export async function estimationStart(estimationId: string): Promise<EstimationStart | null> {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [estimation, existing] = await Promise.all([
    supabase
      .from("estimations")
      .select("id, input, created_at")
      .eq("id", estimationId)
      .maybeSingle(),
    supabase
      .from("properties")
      .select("id")
      .eq("estimation_id", estimationId)
      .eq("owner_id", profile.id)
      .is("deleted_at", null)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  ]);
  if (estimation.error || existing.error) {
    console.error("[properties] estimation start failed", {
      user_id: profile.id,
      entity_id: estimationId,
      code: estimation.error?.code ?? existing.error?.code,
    });
    return null;
  }
  if (!estimation.data) return { state: "claim" };
  if (existing.data) {
    const property = await sellerProperty(existing.data.id);
    // Unreadable: the creation without the analysis, never a second property from it.
    if (!property.ok || !property.data) return null;
    const { id, characteristics, listing, listingStatus } = property.data;
    return {
      state: "resume",
      href: inCreation(listingStatus)
        ? `/vendeur/biens/${id}/${creationStep(characteristics, listing)}`
        : "/vendeur",
    };
  }
  return {
    state: "new",
    madeAt: estimation.data.created_at,
    address: answersFromEstimation(estimation.data.input).address,
  };
}

export type UnusedEstimation = { id: string; madeAt: string; address: string | null };

/** Older analyses are not offered again (an anonymous one is erased at 12 months). */
const OFFERED_FOR_DAYS = 365;

/**
 * The latest analysis of value of the seller that no property of theirs was
 * made from (DECISIONS.md 2026-12-02): offered on the creation of a property
 * opened without ?estimation= (from « Ma vente »), so that an analysis made
 * before is never lost. null when there is none, or when it cannot be read.
 */
export async function unusedEstimation(): Promise<UnusedEstimation | null> {
  const profile = await requireProfile();
  const supabase = await createClient();
  const since = new Date(Date.now() - OFFERED_FOR_DAYS * 86_400_000).toISOString();
  const recent = await supabase
    .from("estimations")
    .select("id, input, created_at")
    // An admin reads every analysis: their own only.
    .eq("profile_id", profile.id)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(10);
  if (recent.error) {
    console.error("[properties] estimations read failed", {
      user_id: profile.id,
      code: recent.error.code,
    });
    return null;
  }
  if (recent.data.length === 0) return null;
  const used = await supabase
    .from("properties")
    .select("estimation_id")
    .eq("owner_id", profile.id)
    .is("deleted_at", null)
    .in(
      "estimation_id",
      recent.data.map((estimation) => estimation.id),
    );
  if (used.error) {
    console.error("[properties] estimations read failed", {
      user_id: profile.id,
      code: used.error.code,
    });
    return null;
  }
  const taken = new Set(used.data.map((row) => row.estimation_id));
  const free = recent.data.find((estimation) => !taken.has(estimation.id));
  return free
    ? { id: free.id, madeAt: free.created_at, address: answersFromEstimation(free.input).address }
    : null;
}
