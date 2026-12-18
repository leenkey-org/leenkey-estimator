import "server-only";
import type { createClient } from "@/lib/supabase/server";

// The properties of a seller under a paid plan (the right `ai_extended`,
// never the name of a plan) and what each has counted today
// (ai_paid_property_quotas, DECISIONS.md 2026-12-17), read with their
// session: the counts of the assistant of leenkey/ai/quota-counter.ts.

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type PaidPropertyQuota = { propertyId: string; used: number };

/** The most recent first; [] for an account that does not sell; null: unreadable. */
export async function paidPropertyQuotas(
  supabase: Supabase,
  profile: { id: string; roles: readonly string[] },
): Promise<PaidPropertyQuota[] | null> {
  if (!profile.roles.includes("seller") || profile.roles.includes("admin")) return [];
  const { data, error } = await supabase.rpc("ai_paid_property_quotas");
  if (error) {
    console.error("[ai] paid properties read failed", { user_id: profile.id, code: error.code });
    return null;
  }
  return data.map((row) => ({ propertyId: row.property_id, used: row.used }));
}
