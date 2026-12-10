import "server-only";
import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DataRefs } from "@/leenkey/account/data-view";
import type { Database } from "@/types/database";

// « Mon compte » (L1-39): what the account page shows, read with the session
// of the person (RLS: their own profile only).

export type AccountOverview = {
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  /** A change of address asked and not confirmed yet from both addresses. */
  newEmail: string | null;
  roles: string[];
  /** A suspended account adds no space (profile_add_role refuses it). */
  suspended: boolean;
};

export async function accountOverview(
  supabase: SupabaseClient<Database>,
  user: User,
): Promise<AccountOverview | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("first_name, last_name, phone, roles, suspended_at")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !data) {
    if (error)
      console.error("[account] profile read failed", { user_id: user.id, code: error.code });
    return null;
  }
  return {
    firstName: data.first_name,
    lastName: data.last_name,
    phone: data.phone,
    email: user.email ?? null,
    newEmail: user.new_email ?? null,
    roles: data.roles,
    suspended: data.suspended_at !== null,
  };
}

export type AccountData = { data: Record<string, unknown>; refs: DataRefs };

function idsOf(rows: unknown, key: string): string[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row: unknown) => {
    if (!row || typeof row !== "object") return [];
    const value = (row as Record<string, unknown>)[key];
    return typeof value === "string" ? [value] : [];
  });
}

/**
 * « Mes données » (DECISIONS.md 2026-12-10): what account_export returns,
 * read with the session of the person (the RLS of each table), as the JSON
 * file of /compte/export. Besides, the titles of the listings and documents
 * of other people it names by id, where the person may read them (a listing
 * withdrawn since reads as « Un bien »).
 */
export async function accountData(
  supabase: SupabaseClient<Database>,
  user: User,
): Promise<AccountData | null> {
  const { data, error } = await supabase.rpc("account_export");
  if (error || data === null || typeof data !== "object" || Array.isArray(data)) {
    console.error("[account] data read failed", { user_id: user.id, code: error?.code });
    return null;
  }
  const exported: Record<string, unknown> = {
    account: { email: user.email ?? null, created_at: user.created_at ?? null },
    ...data,
  };
  const own = new Set(idsOf(exported.properties, "id"));
  const ownListings = new Set(idsOf(exported.listings, "id"));
  const listingIds = [
    ...new Set(
      ["favorites", "conversations", "offers_sent"].flatMap((key) =>
        idsOf(exported[key], "listing_id"),
      ),
    ),
  ].filter((id) => !ownListings.has(id));
  const propertyIds = [
    ...new Set(
      ["visits", "visit_invitations", "document_access_requests", "conversations"].flatMap((key) =>
        idsOf(exported[key], "property_id"),
      ),
    ),
  ].filter((id) => !own.has(id));
  const documentIds = [...new Set(idsOf(exported.documents_shared_with_me, "document_id"))];

  const none = { data: [], error: null };
  const [byId, byProperty, documents] = await Promise.all([
    listingIds.length
      ? supabase.from("listings").select("id, title, property_id").in("id", listingIds)
      : none,
    propertyIds.length
      ? supabase.from("listings").select("id, title, property_id").in("property_id", propertyIds)
      : none,
    documentIds.length
      ? supabase.from("documents").select("id, title, type").in("id", documentIds)
      : none,
  ]);
  // Without these titles the page still shows everything, under « Un bien ».
  const failed = byId.error ?? byProperty.error ?? documents.error;
  if (failed) {
    console.error("[account] data titles failed", { user_id: user.id, code: failed.code });
  }

  const refs: DataRefs = { listings: {}, propertyTitles: {}, documents: {} };
  for (const listing of [...(byId.data ?? []), ...(byProperty.data ?? [])]) {
    refs.listings[listing.id] = { title: listing.title, propertyId: listing.property_id };
    refs.propertyTitles[listing.property_id] = listing.title;
  }
  for (const document of documents.data ?? []) {
    refs.documents[document.id] = { title: document.title, type: document.type };
  }
  return { data: exported, refs };
}
