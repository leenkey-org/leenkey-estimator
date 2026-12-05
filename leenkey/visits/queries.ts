import "server-only";
import type { FinancingStatus } from "@/components/shared/financing-badge";
import type { IdentityStatus } from "@/components/shared/identity-label";
import { diagnosticsRefusal } from "@/leenkey/sale-file/diagnostic-refusal";
import { createClient } from "@/lib/supabase/server";
import { VISIT_TOKEN, type VisitInterest } from "@/lib/validations/visit";
import type { Database } from "@/types/database";
import { interestOf } from "./feedback";
import { sheetAvailable, sheetShowsAddress, type SheetRole } from "./sheet";

// Visits as their parties read them (L3-02, SPEC-V2 14), with the session of
// the user (RLS): the seller the slots, the invitations and the visits of
// their property; the buyer their own visits and, with the token of an
// invitation, the free slots. The exact address only through visit_address
// (the buyer of a confirmed visit, the seller). The columns of visits are
// named: the note of the seller is not readable by a buyer (L3-03), a read
// of every column is refused. The identity of a buyer (DECISIONS.md
// 2026-11-23): the seller reads a status only, through
// buyer_identity_for_seller, for the buyers they invited or who booked.

export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: "unavailable" };
export type VisitStatus = Database["public"]["Enums"]["visit_status"];

export type Slot = { id: string; startsAt: string; endsAt: string };

export type SellerSlot = Slot & {
  /** The first name of the buyer of its confirmed visit, when it has one. */
  bookedBy: string | null;
  visitId: string | null;
};

export type SellerVisit = {
  id: string;
  slotId: string;
  startsAt: string;
  endsAt: string;
  status: VisitStatus;
  buyerId: string;
  buyerFirstName: string | null;
  financingStatus: FinancingStatus;
  /** Where the identity of the buyer stands: a label, never the document. */
  identityStatus: IdentityStatus;
  /** What the buyer said after the visit (L3-03), as given: 1 to 5, a comment. */
  buyerInterest: VisitInterest | null;
  buyerFeedback: string | null;
};

export type Contact = {
  buyerId: string;
  firstName: string | null;
  financingStatus: FinancingStatus;
  /** Where their identity stands, once invited or with a visit; null before. */
  identityStatus: IdentityStatus | null;
  /** An invitation still valid: its end. */
  invitedUntil: string | null;
  /** A visit to come is booked. */
  hasVisit: boolean;
};

export type SellerVisits = { slots: SellerSlot[]; visits: SellerVisit[]; contacts: Contact[] };

/** Everything the tab « Visites » of a property shows to its seller. */
export async function sellerVisits(propertyId: string): Promise<QueryResult<SellerVisits>> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [slots, visits, buyers, invitations, identities] = await Promise.all([
    supabase
      .from("visit_slots")
      .select("id, starts_at, ends_at")
      .eq("property_id", propertyId)
      .is("removed_at", null)
      .gt("starts_at", now)
      .order("starts_at"),
    supabase
      .from("visits")
      .select(
        "id, status, buyer_id, slot_id, buyer_interest, buyer_feedback, slot:visit_slots!inner(starts_at, ends_at)",
      )
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.rpc("buyer_summary_for_seller", { p_property_id: propertyId }),
    supabase
      .from("visit_invitations")
      .select("buyer_id, expires_at")
      .eq("property_id", propertyId)
      .gt("expires_at", now),
    supabase.rpc("buyer_identity_for_seller", { p_property_id: propertyId }),
  ]);
  const failed =
    slots.error ?? visits.error ?? buyers.error ?? invitations.error ?? identities.error;
  if (failed) {
    console.error("[visits] seller visits read failed", {
      entity_id: propertyId,
      code: failed.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const buyerOf = new Map((buyers.data ?? []).map((buyer) => [buyer.buyer_id, buyer]));
  const invited = new Map((invitations.data ?? []).map((row) => [row.buyer_id, row.expires_at]));
  const identityOf = new Map(
    (identities.data ?? []).map((row) => [row.buyer_id, row.identity_status]),
  );
  const visitRows: SellerVisit[] = (visits.data ?? []).map((row) => ({
    id: row.id,
    slotId: row.slot_id,
    startsAt: row.slot.starts_at,
    endsAt: row.slot.ends_at,
    status: row.status,
    buyerId: row.buyer_id,
    buyerFirstName: buyerOf.get(row.buyer_id)?.first_name ?? null,
    financingStatus: buyerOf.get(row.buyer_id)?.financing_status ?? "not_provided",
    identityStatus: identityOf.get(row.buyer_id) ?? "not_provided",
    buyerInterest: interestOf(row.buyer_interest),
    buyerFeedback: row.buyer_feedback,
  }));
  const upcoming = visitRows.filter(
    (visit) => visit.status === "confirmed" && Date.parse(visit.startsAt) > Date.now(),
  );
  const bySlot = new Map(upcoming.map((visit) => [visit.slotId, visit]));
  return {
    ok: true,
    data: {
      slots: (slots.data ?? []).map((slot) => {
        const visit = bySlot.get(slot.id);
        return {
          id: slot.id,
          startsAt: slot.starts_at,
          endsAt: slot.ends_at,
          bookedBy: visit ? (visit.buyerFirstName ?? "") : null,
          visitId: visit?.id ?? null,
        };
      }),
      visits: visitRows.sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
      contacts: (buyers.data ?? []).map((buyer) => ({
        buyerId: buyer.buyer_id,
        firstName: buyer.first_name,
        financingStatus: buyer.financing_status,
        identityStatus: identityOf.get(buyer.buyer_id) ?? null,
        invitedUntil: invited.get(buyer.buyer_id) ?? null,
        hasVisit: upcoming.some((visit) => visit.buyerId === buyer.buyer_id),
      })),
    },
  };
}

/** The listing a visit is about; its slug while it is online. */
export type VisitListing = { title: string; slug: string | null; city: string };

export type Invitation = {
  propertyId: string;
  expiresAt: string;
  listing: VisitListing | null;
  slots: Slot[];
  /** A visit to come already booked on the property: its id. */
  bookedVisitId: string | null;
};

/**
 * The invitation of the caller for this token and its free slots; `none` when
 * the token is not theirs, has expired, or was replaced by a new invitation;
 * `offline` when the listing left the site; `notReady` while the
 * diagnostics of its DDT are missing (DECISIONS.md 2026-11-27): no slot is offered until then.
 */
export async function invitationForBooking(
  token: string,
  profileId: string,
): Promise<QueryResult<Invitation | "none" | "offline" | "notReady">> {
  if (!VISIT_TOKEN.test(token)) return { ok: true, data: "none" };
  const supabase = await createClient();
  const { data: invitation, error } = await supabase
    .from("visit_invitations")
    .select("property_id, expires_at")
    .eq("token", token)
    .eq("buyer_id", profileId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) {
    console.error("[visits] invitation read failed", { user_id: profileId, code: error.code });
    return { ok: false, error: "unavailable" };
  }
  if (!invitation) return { ok: true, data: "none" };
  const now = new Date().toISOString();
  const [slots, listing, booked] = await Promise.all([
    supabase.rpc("visit_open_slots", { p_token: token }),
    supabase.rpc("visit_listing", { p_property: invitation.property_id }),
    supabase
      .from("visits")
      .select("id, slot:visit_slots!inner(starts_at)")
      .eq("property_id", invitation.property_id)
      .eq("buyer_id", profileId)
      .eq("status", "confirmed")
      .gt("slot.starts_at", now)
      .limit(1),
  ]);
  if (slots.error) {
    // LKD02: the diagnostics of the DDT are missing (DECISIONS.md 2026-11-27).
    if (diagnosticsRefusal(slots.error, "first_visit")) return { ok: true, data: "notReady" };
    // 22023: the listing is no longer online.
    if (slots.error.code === "22023") return { ok: true, data: "offline" };
    console.error("[visits] open slots read failed", {
      user_id: profileId,
      code: slots.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  return {
    ok: true,
    data: {
      propertyId: invitation.property_id,
      expiresAt: invitation.expires_at,
      listing: listing.data?.[0] ?? null,
      slots: (slots.data ?? []).map((slot) => ({
        id: slot.slot_id,
        startsAt: slot.starts_at,
        endsAt: slot.ends_at,
      })),
      bookedVisitId: booked.data?.[0]?.id ?? null,
    },
  };
}

export type VisitDetail = {
  id: string;
  propertyId: string;
  status: VisitStatus;
  startsAt: string;
  endsAt: string;
  role: "buyer" | "seller";
  listing: VisitListing | null;
  /** The exact address: the buyer of a confirmed visit, the seller. */
  address: { line: string; postalCode: string; city: string } | null;
  /** What the buyer said after the visit (L3-03): both parties read it. */
  buyerInterest: VisitInterest | null;
  buyerFeedback: string | null;
  /** The note of the seller: always null for the buyer (visit_seller_note). */
  sellerNote: string | null;
};

/** A visit as one of its two parties reads it; null when it is not theirs. */
export async function visitDetail(
  visitId: string,
  profileId: string,
): Promise<QueryResult<VisitDetail | null>> {
  const supabase = await createClient();
  const { data: visit, error } = await supabase
    .from("visits")
    .select(
      "id, property_id, buyer_id, status, buyer_interest, buyer_feedback, slot:visit_slots!inner(starts_at, ends_at)",
    )
    .eq("id", visitId)
    .maybeSingle();
  if (error) {
    console.error("[visits] visit read failed", {
      user_id: profileId,
      entity_id: visitId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!visit) return { ok: true, data: null };
  const role = visit.buyer_id === profileId ? "buyer" : "seller";
  const [address, listing, note] = await Promise.all([
    role === "seller" || visit.status === "confirmed"
      ? supabase.rpc("visit_address", { p_visit: visitId })
      : Promise.resolve({ data: null, error: null }),
    supabase.rpc("visit_listing", { p_property: visit.property_id }),
    role === "seller"
      ? supabase.rpc("visit_seller_note", { p_visit: visitId })
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (note.error) {
    console.error("[visits] seller note read failed", {
      user_id: profileId,
      entity_id: visitId,
      code: note.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const place = address.data?.[0] ?? null;
  // Neither its buyer nor the seller of the property (an admin reads the row): not their page.
  if (role === "seller" && !listing.data?.[0]) return { ok: true, data: null };
  return {
    ok: true,
    data: {
      id: visit.id,
      propertyId: visit.property_id,
      status: visit.status,
      startsAt: visit.slot.starts_at,
      endsAt: visit.slot.ends_at,
      role,
      listing: listing.data?.[0] ?? null,
      address: place
        ? { line: place.address_line, postalCode: place.postal_code, city: place.city }
        : null,
      buyerInterest: interestOf(visit.buyer_interest),
      buyerFeedback: visit.buyer_feedback,
      sellerNote: note.data ?? null,
    },
  };
}

export type VisitForSheet = {
  id: string;
  status: VisitStatus;
  startsAt: string;
  endsAt: string;
  role: SheetRole;
  /** The slug of the listing while it is online: the sheet is drawn from it. */
  slug: string | null;
  /** The exact address, for who reads it on the page of the visit. */
  address: { line: string; postalCode: string; city: string } | null;
  /**
   * The dispute in the co-ownership said by the seller (DECISIONS.md
   * 2026-12-05): on the sheet, never on the listing; null when not said.
   */
  coownershipDispute: boolean | null;
};

/**
 * What the technical sheet of a visit needs (DECISIONS.md 2026-11-24), read
 * with the session of the caller: the RLS of `visits` gives the row to its
 * buyer, to the seller of the property and to the team only. Null for anyone
 * else, and for a visit that is not booked any more (cancelled). The exact
 * address through visit_address, as on the page of the visit: the seller,
 * the buyer of a confirmed visit; never more.
 */
export async function visitForSheet(
  visitId: string,
  profile: { id: string; roles: readonly string[] },
): Promise<QueryResult<VisitForSheet | null>> {
  const supabase = await createClient();
  const { data: visit, error } = await supabase
    .from("visits")
    .select("id, property_id, buyer_id, status, slot:visit_slots!inner(starts_at, ends_at)")
    .eq("id", visitId)
    .maybeSingle();
  if (error) {
    console.error("[visits] sheet visit read failed", {
      user_id: profile.id,
      entity_id: visitId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!visit || !sheetAvailable(visit.status)) return { ok: true, data: null };
  const buyer = visit.buyer_id === profile.id;
  // The buyer and the seller of the property; no row for anyone else.
  const listing = await supabase.rpc("visit_listing", { p_property: visit.property_id });
  if (listing.error) {
    console.error("[visits] sheet listing read failed", {
      user_id: profile.id,
      entity_id: visitId,
      code: listing.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const own = listing.data?.[0] ?? null;
  let role: SheetRole;
  let slug: string | null;
  if (buyer || own) {
    role = buyer ? "buyer" : "seller";
    slug = own?.slug ?? null;
  } else {
    // The team: the RLS of `visits` gave the row, the one of `listings` gives the slug.
    if (!profile.roles.includes("admin")) return { ok: true, data: null };
    role = "admin";
    const online = await supabase
      .from("listings")
      .select("slug")
      .eq("property_id", visit.property_id)
      .eq("status", "published")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    if (online.error) {
      console.error("[visits] sheet listing read failed", {
        user_id: profile.id,
        entity_id: visitId,
        code: online.error.code,
      });
      return { ok: false, error: "unavailable" };
    }
    slug = online.data[0]?.slug ?? null;
  }
  let address: VisitForSheet["address"] = null;
  if (sheetShowsAddress(role, visit.status)) {
    const place = await supabase.rpc("visit_address", { p_visit: visitId });
    // Refused for who does not read the address (visit_address checks it
    // again): the sheet goes without it, the refusal is logged.
    if (place.error) {
      console.error("[visits] sheet address not read", {
        user_id: profile.id,
        entity_id: visitId,
        code: place.error.code,
      });
    }
    const row = place.data?.[0];
    if (row) address = { line: row.address_line, postalCode: row.postal_code, city: row.city };
  }
  // Without it the sheet still goes: logged, left out.
  const dispute = await supabase.rpc("visit_coownership_dispute", { p_visit: visitId });
  if (dispute.error) {
    console.error("[visits] sheet dispute not read", {
      user_id: profile.id,
      entity_id: visitId,
      code: dispute.error.code,
    });
  }
  return {
    ok: true,
    data: {
      id: visit.id,
      status: visit.status,
      startsAt: visit.slot.starts_at,
      endsAt: visit.slot.ends_at,
      role,
      slug,
      address,
      coownershipDispute: dispute.error ? null : (dispute.data ?? null),
    },
  };
}

export type BuyerVisit = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: VisitStatus;
  title: string | null;
  city: string | null;
};

/** The visits to come of a buyer, the next one first. */
export async function buyerUpcomingVisits(profileId: string): Promise<QueryResult<BuyerVisit[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, status, property_id, slot:visit_slots!inner(starts_at, ends_at)")
    .eq("buyer_id", profileId)
    .eq("status", "confirmed")
    .gt("slot.starts_at", new Date().toISOString())
    .limit(20);
  if (error) {
    console.error("[visits] buyer visits read failed", { user_id: profileId, code: error.code });
    return { ok: false, error: "unavailable" };
  }
  const properties = [...new Set(data.map((row) => row.property_id))];
  const listings = await Promise.all(
    properties.map(async (id) => {
      const { data: rows } = await supabase.rpc("visit_listing", { p_property: id });
      return [id, rows?.[0] ?? null] as const;
    }),
  );
  const listingOf = new Map(listings);
  return {
    ok: true,
    data: data
      .map((row) => ({
        id: row.id,
        startsAt: row.slot.starts_at,
        endsAt: row.slot.ends_at,
        status: row.status,
        title: listingOf.get(row.property_id)?.title ?? null,
        city: listingOf.get(row.property_id)?.city ?? null,
      }))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  };
}

/**
 * The link of the invitation of a buyer on a property, while it is valid:
 * what the notice of the conversation opens.
 */
export async function invitationLink(
  propertyId: string,
  profileId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("visit_invitations")
    .select("token")
    .eq("property_id", propertyId)
    .eq("buyer_id", profileId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data ? `/visites/reserver/${data.token}` : null;
}
