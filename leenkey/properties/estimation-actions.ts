"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/core/auth/session";
import { createClient } from "@/lib/supabase/server";
import { claimEstimationSchema, linkEstimationSchema } from "@/lib/validations/estimation";
import { sheetHref } from "./sheet";

export type ClaimEstimationResult =
  | { ok: true }
  | { ok: false; error: "auth" | "invalid" | "used" | "unavailable" };

/**
 * Attaches an anonymous analysis of value to the signed-in account, with the
 * token this browser kept (estimation_claim, L1-13b). A token works once.
 */
export async function claimEstimation(input: unknown): Promise<ClaimEstimationResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = claimEstimationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("estimation_claim", { p_token: parsed.data.token });
  if (error) {
    // 22023: already attached, or unknown.
    if (error.code === "22023") return { ok: false, error: "used" };
    console.error("[properties] estimation claim failed", {
      user_id: profile.id,
      entity_id: parsed.data.estimationId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  // The token of another analysis of this browser: attached, but not this one.
  return data === parsed.data.estimationId ? { ok: true } : { ok: false, error: "used" };
}

export type LinkEstimationResult =
  | { ok: true; data: { valueCents: number | null } }
  | { ok: false; error: "auth" | "invalid" | "not_found" | "unavailable" };

/**
 * « Valoriser ce bien » (DECISIONS.md 2026-12-02): the analysis of value the
 * seller has just made from their property becomes the one of the property
 * (its value and range, recalled at step 3 and on its page). Read and written
 * with their session: their own analysis (RLS of estimations, checked again
 * by properties_before_write), their own property, never one suspended
 * (property_is_editable), never a value sent by the browser.
 */
export async function linkEstimationToProperty(input: unknown): Promise<LinkEstimationResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = linkEstimationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, estimationId } = parsed.data;
  const supabase = await createClient();
  const estimation = await supabase
    .from("estimations")
    .select("id, value_cents, low_cents, high_cents")
    .eq("id", estimationId)
    .maybeSingle();
  if (estimation.error) {
    console.error("[properties] estimation read failed", {
      user_id: profile.id,
      entity_id: estimationId,
      code: estimation.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!estimation.data) return { ok: false, error: "not_found" };
  const { data, error } = await supabase
    .from("properties")
    .update({
      estimation_id: estimation.data.id,
      estimation_value_cents: estimation.data.value_cents,
      estimation_low_cents: estimation.data.low_cents,
      estimation_high_cents: estimation.data.high_cents,
    })
    .eq("id", propertyId)
    .eq("owner_id", profile.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("[properties] estimation link failed", {
      user_id: profile.id,
      entity_id: propertyId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  // Someone else's, deleted, or suspended (read-only for the seller).
  if (!data) return { ok: false, error: "not_found" };
  revalidatePath(sheetHref(propertyId, "infos"));
  return {
    ok: true,
    data: {
      valueCents: estimation.data.value_cents === null ? null : Number(estimation.data.value_cents),
    },
  };
}
