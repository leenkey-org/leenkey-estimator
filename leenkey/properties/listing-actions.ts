"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { ZodIssue } from "zod";
import { getProfile, getUser } from "@/core/auth/session";
import { diagnosticsRefusal } from "@/leenkey/sale-file/diagnostic-refusal";
import type { DocumentType } from "@/lib/config/documents";
import { createClient } from "@/lib/supabase/server";
import {
  listingDraftSchema,
  listingIntentSchema,
  missingListing,
  submitListingSchema,
  type ListingDraftField,
} from "@/lib/validations/listing";
import {
  missingCharacteristics,
  propertyDpeIssue,
  type DpeIssue,
} from "@/lib/validations/property";
import type { TablesInsert } from "@/types/database";
import { inCreation } from "./creation";
import { getDpeSettings } from "./dpe-rules";
import { readDraft } from "./drafts";
import { emailListingSubmitted } from "./listing-emails";
import { propertyLineOfRow } from "./property-line";

// Server actions of steps 3 and 4 of the creation (L1-13), with the seller's
// session: RLS and the column grants of L1-04 decide what they may write
// (price, title and description; the status through listing_submit only).
// As the other steps, only a draft or a rejected listing of the seller; its
// price, title and description also once it is sent, from the page of the
// property (L1-14b): it stays in review, online or paused.

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type SaveListingResult =
  | { ok: true; data: { complete: boolean } }
  | {
      ok: false;
      error: "auth" | "invalid" | "incomplete" | "not_found" | "unavailable";
      /** Field and message key (fr.properties.price.errors). */
      fieldErrors?: Partial<Record<ListingDraftField, string>>;
    };

/** Message key of a refused field (fr.properties.price.errors). */
function errorKey(field: ListingDraftField, issue: ZodIssue): string {
  if (issue.code === "custom") return issue.message;
  if (field === "title") return "titleLength";
  if (field === "description") return "descriptionLength";
  return issue.code === "too_big" ? "priceTooHigh" : "price";
}

/** The listing of the property, if step 3 created it. */
async function listingOf(supabase: Supabase, propertyId: string) {
  return supabase
    .from("listings")
    .select("id")
    .eq("property_id", propertyId)
    .is("deleted_at", null)
    .maybeSingle();
}

/**
 * Step 3, saved as a draft at any time (« Enregistrer », « Précédent »). The
 * first save creates the listing, which needs its price (a required column
 * of listings, with the title and the description); `next` also asks for the
 * description, and so does a listing already sent (L1-14b).
 */
export async function saveListingDraft(
  input: unknown,
  intent: unknown,
): Promise<SaveListingResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const step = listingIntentSchema.safeParse(intent);
  const parsed = listingDraftSchema.safeParse(input);
  if (!step.success || !parsed.success) {
    const fieldErrors: Partial<Record<ListingDraftField, string>> = {};
    for (const issue of parsed.error?.issues ?? []) {
      const field = issue.path[0];
      if (field === "priceEuros" || field === "title" || field === "description") {
        fieldErrors[field] ??= errorKey(field, issue);
      }
    }
    return { ok: false, error: "invalid", fieldErrors };
  }
  const value = parsed.data;
  const missing = missingListing(value);
  const required: ListingDraftField[] =
    step.data === "next" ? missing : value.priceEuros === null ? ["priceEuros"] : [];
  if (required.length > 0 || value.priceEuros === null) {
    return {
      ok: false,
      error: "incomplete",
      fieldErrors: Object.fromEntries(required.map((field) => [field, "required"])),
    };
  }

  const supabase = await createClient();
  const draft = await readDraft(supabase, value.propertyId, profile.id, { sent: true });
  if (!draft.ok) return draft;
  if (!inCreation(draft.status) && missing.length > 0) {
    return {
      ok: false,
      error: "incomplete",
      fieldErrors: Object.fromEntries(missing.map((field) => [field, "required"])),
    };
  }

  const values = {
    title: value.title,
    description: value.description,
    price_cents: value.priceEuros * 100,
  };
  const update = (id: string) =>
    supabase.from("listings").update(values).eq("id", id).select("id").maybeSingle();
  // reference and slug are set by listings_before_insert (the seller has no
  // grant on them): the generated type asks for them, the table does not.
  const created = { property_id: value.propertyId, ...values } as TablesInsert<"listings">;
  const existing = await listingOf(supabase, value.propertyId);
  let write = existing.error
    ? existing
    : existing.data
      ? await update(existing.data.id)
      : await supabase.from("listings").insert(created).select("id").maybeSingle();
  // Created at the same moment by another save (a second tab): update it.
  if (write.error?.code === "23505") {
    const created = await listingOf(supabase, value.propertyId);
    write = created.data ? await update(created.data.id) : created;
  }
  if (write.error) {
    console.error("[properties] listing save failed", {
      user_id: profile.id,
      entity_id: value.propertyId,
      code: write.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  // Nothing written: suspended in the meantime (RLS of the update).
  if (!write.data) return { ok: false, error: "not_found" };
  // The page of the property too (L1-14b), under /vendeur.
  revalidatePath("/vendeur", "layout");
  return { ok: true, data: { complete: missing.length === 0 } };
}

export type SubmitListingResult =
  | { ok: true }
  | {
      ok: false;
      /**
       * characteristics: type, surface or rooms missing (step 2); listing: no
       * price or description yet (step 3).
       */
      error: "auth" | "invalid" | "not_found" | "characteristics" | "listing" | "unavailable";
    }
  | {
      ok: false;
      /** The DPE to complete at step 2 (L1-65): what is missing. */
      error: "dpe";
      issue: DpeIssue;
    }
  | {
      ok: false;
      /**
       * The rules of the diagnostics hold the sending back (DECISIONS.md
       * 2026-11-27, listing_submit refuses with LKD01): these to deposit,
       * the report of the DPE (or a DDT that holds it) by default.
       */
      error: "diagnostics";
      missing: DocumentType[];
    };

const DPE_ISSUES: readonly DpeIssue[] = ["dpe_missing", "dpe_outdated", "exemption_reason"];

/**
 * Step 4: « Envoyer en validation ». listing_submit checks the property and
 * the transition again (and notifies Leenkey, L1-22); then « Annonce reçue »
 * (SPEC section 18), sent after the answer (after()): the seller does not
 * wait for it.
 */
export async function submitListing(input: unknown): Promise<SubmitListingResult> {
  const [profile, user] = await Promise.all([getProfile(), getUser()]);
  if (!profile) return { ok: false, error: "auth" };
  const parsed = submitListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId } = parsed.data;
  const supabase = await createClient();
  const draft = await readDraft(supabase, propertyId, profile.id);
  if (!draft.ok) return draft;

  const { data: listing, error } = await supabase
    .from("listings")
    .select(
      "id, reference, title, description, property:properties!inner(type, surface_m2, rooms, city, dpe_class, ges_class, dpe_exempt, dpe_exemption_reason, dpe_date, energy_cost_min_cents, energy_cost_max_cents, energy_price_year, dpe_number, dpe_kind, energy_kwh_m2_year, ges_kg_m2_year)",
    )
    .eq("property_id", propertyId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) {
    console.error("[properties] listing read failed", {
      user_id: profile.id,
      entity_id: propertyId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!listing || listing.description.trim() === "") return { ok: false, error: "listing" };
  const property = listing.property;
  const characteristics = {
    type: property.type,
    surfaceM2: property.surface_m2,
    rooms: property.rooms,
  };
  if (missingCharacteristics(characteristics).length > 0) {
    return { ok: false, error: "characteristics" };
  }
  // The rules of the base (dpe_rules), as listing_submit applies them.
  const dpe = await getDpeSettings();
  if (!dpe) return { ok: false, error: "unavailable" };
  const issue = propertyDpeIssue(property, dpe.rules);
  if (issue) return { ok: false, error: "dpe", issue };

  const sent = await supabase.rpc("listing_submit", { p_listing_id: listing.id });
  if (sent.error) {
    console.error("[properties] listing submit failed", {
      user_id: profile.id,
      entity_id: listing.id,
      code: sent.error.code,
    });
    // LKD01: a diagnostic the rules ask before the sending is missing.
    const missing = diagnosticsRefusal(sent.error, "publication");
    if (missing) return { ok: false, error: "diagnostics", missing };
    // 22023: the DPE changed meanwhile (« dpe: <issue> »), no longer a draft
    // (sent from another tab), or changed meanwhile.
    const late = DPE_ISSUES.find((value) => sent.error.message === `dpe: ${value}`);
    if (sent.error.code === "22023" && late) return { ok: false, error: "dpe", issue: late };
    return { ok: false, error: sent.error.code === "22023" ? "not_found" : "unavailable" };
  }

  after(() =>
    emailListingSubmitted({
      propertyId,
      listingId: listing.id,
      reference: listing.reference,
      title: listing.title,
      propertyLine: propertyLineOfRow(property),
      seller: { email: user?.email ?? null, firstName: profile.firstName },
    }),
  );
  revalidatePath("/vendeur");
  return { ok: true };
}
