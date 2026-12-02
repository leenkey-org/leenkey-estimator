"use server";

import { revalidatePath } from "next/cache";
import { getProfile } from "@/core/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  notaryContactSchema,
  notaryPropertySchema,
  type NotaryContactField,
} from "@/lib/validations/notary";

// The notary of a property (DECISIONS.md 2026-12-02, « Coordonnées du
// notaire »): entered, changed or removed by the seller from the tab
// « Documents » of the property, with their session. The database decides
// who writes (property_notaries: the owner of a property not deleted, from
// an active account); the team reads, never writes.

export type SaveNotaryResult =
  | { ok: true; data: null }
  | { ok: false; error: "auth" | "not_found" | "unavailable" }
  | { ok: false; error: "invalid"; fields: NotaryContactField[] };

const revalidateFile = (propertyId: string) =>
  revalidatePath(`/vendeur/biens/${propertyId}/documents`);

/** Enters or changes the notary of the property: one per property. */
export async function saveNotaryContact(input: unknown): Promise<SaveNotaryResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notaryContactSchema.safeParse(input);
  if (!parsed.success) {
    const fields = [
      ...new Set(
        parsed.error.issues
          .map((issue) => String(issue.path[0]))
          .filter((field): field is NotaryContactField => field !== "propertyId"),
      ),
    ];
    return fields.length > 0
      ? { ok: false, error: "invalid", fields }
      : { ok: false, error: "not_found" };
  }
  const { propertyId, ...contact } = parsed.data;
  const supabase = await createClient();
  // The contact changed when there is one, entered otherwise (the property
  // never changes: an upsert would write it again, which nobody may).
  const updated = await supabase
    .from("property_notaries")
    .update(contact)
    .eq("property_id", propertyId)
    .select("id")
    .maybeSingle();
  const { error } =
    updated.error || updated.data
      ? updated
      : await supabase.from("property_notaries").insert({ property_id: propertyId, ...contact });
  if (error) {
    // 42501: not their property, deleted, or their account suspended.
    if (error.code === "42501") return { ok: false, error: "not_found" };
    console.error("[sale-file] notary not saved", {
      user_id: profile.id,
      entity_id: propertyId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

export type RemoveNotaryResult =
  | { ok: true; data: null }
  | { ok: false; error: "auth" | "invalid" | "unavailable" };

/** Removes the notary of the property. */
export async function removeNotaryContact(input: unknown): Promise<RemoveNotaryResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notaryPropertySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("property_notaries")
    .delete()
    .eq("property_id", parsed.data.propertyId);
  if (error) {
    console.error("[sale-file] notary not removed", {
      user_id: profile.id,
      entity_id: parsed.data.propertyId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  revalidateFile(parsed.data.propertyId);
  return { ok: true, data: null };
}
