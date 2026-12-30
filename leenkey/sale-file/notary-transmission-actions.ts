"use server";

import { revalidatePath } from "next/cache";
import { render } from "@react-email/components";
import type { PostgrestError } from "@supabase/supabase-js";
import { getProfile } from "@/core/auth/session";
import { sendEmail } from "@/core/notifications/email";
import { emailSafeText } from "@/core/notifications/user-text";
import { EMAIL_PLAIN_TEXT, withOutlookTables } from "@/emails/components/email-layout";
import {
  NotaryFileEmail,
  notaryFileCompletedSubject,
  notaryFileSubject,
} from "@/emails/notary-file";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { allowAccount } from "@/lib/rate-limit";
import { absoluteUrl, siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import {
  notaryCompletionSchema,
  notaryDecisionSchema,
  notarySelectionSchema,
  notaryTransmissionSchema,
} from "@/lib/validations/notary-transmission";
import { notaryEmailPieces, notaryEmailView } from "./notary-email";
import { notaryPagePath } from "./notary-link";
import { orderForNotary } from "./notary-pieces";
import { readNotaryDetails } from "./notary-transmission-queries";

// The sale file sent to the notary (DECISIONS.md 2026-12-10), with the
// session of the user: the database decides (functions of
// 20261212110000_notary_transmissions.sql: the owner of the property, an
// active account; the check of the team on the plan that has it; the team
// alone decides on a check, in audit_log). Every plan sends: it is part of
// « finaliser » (SPEC-V2 11 bis). The token of a link is known once, from
// notary_transmission_send or _resend, and goes only into the email. Since
// 2026-12-13 (DECISIONS.md): the pieces in the order of the file, the
// accepted offer and the summary of the sale (taken by the database), the
// file completed after its sending (« Ajouter des pièces », the same link).
// The emails to the notary are counted (S-16, docs/SECURITE.md 2026-12-27):
// per account here (bucket « notary_send », before anything is written), per
// property and per account by the database (LKN04), which is also called
// without this site.

type SellerError =
  | "auth"
  | "invalid"
  | "not_found"
  | "no_notary"
  | "review_needed"
  | "closed"
  | "too_many"
  | "unavailable";

type Client = Awaited<ReturnType<typeof createClient>>;

export type NotarySendResult =
  | { ok: true; data: { email: string; emailed: boolean } }
  | { ok: false; error: SellerError };

export type NotaryStepResult = { ok: true; data: null } | { ok: false; error: SellerError };

const revalidateFile = (propertyId: string) =>
  revalidatePath(`/vendeur/biens/${propertyId}/documents`);

/** What a refusal of the database means for the seller. */
function sellerError(error: PostgrestError, context: { userId: string; entityId: string }) {
  if (error.code === "42501") return "not_found" as const;
  if (error.code === "LKN01") return "no_notary" as const;
  if (error.code === "LKN02") return "review_needed" as const;
  if (error.code === "LKN03") return "closed" as const;
  if (error.code === "LKN04") return "too_many" as const;
  if (error.code === "22023") return "invalid" as const;
  console.error("[sale-file] notary transmission refused", {
    user_id: context.userId,
    entity_id: context.entityId,
    code: error.code,
  });
  return "unavailable" as const;
}

/**
 * Documents in the order of the file (the order of the checklist), read with
 * the session of the seller: the database keeps the order it is given, and
 * the pieces are numbered from it. Unknown ids stay last: the database
 * refuses them.
 */
async function inFileOrder(supabase: Client, propertyId: string, ids: readonly string[]) {
  const { data, error } = await supabase
    .from("documents")
    .select("id, type, title")
    .eq("property_id", propertyId)
    .in("id", [...ids]);
  if (error || !data) return [...ids];
  const ordered = orderForNotary(data).map((document) => document.id);
  return [...ordered, ...ids.filter((id) => !ordered.includes(id))];
}

/**
 * The email to the notary of a transmission sent (with its token) or
 * completed (without: the token is never stored, the email sends back to
 * the link of the first one). The notary, the property, the summary and the
 * pieces are read with the session of the seller (notary_transmission_details);
 * the words typed by people go in only when a mail client cannot make a link
 * of them. False when it could not leave (logged).
 */
async function emailNotary(
  supabase: Client,
  transmissionId: string,
  propertyId: string,
  link:
    | { token: string }
    | { completed: { addedIds: readonly string[]; replacing: readonly string[] } },
  seller: { firstName: string | null; lastName?: string | null },
): Promise<{ email: string; emailed: boolean } | null> {
  const t = frNotaryTransmission.email;
  const [details, property, transmission] = await Promise.all([
    supabase.rpc("notary_transmission_details", { p_id: transmissionId }),
    supabase
      .from("properties")
      .select("address_line, postal_code, city")
      .eq("id", propertyId)
      .maybeSingle(),
    supabase
      .from("notary_transmissions")
      .select("sent_at, completed_at")
      .eq("id", transmissionId)
      .maybeSingle(),
  ]);
  const read = details.error ? null : readNotaryDetails(details.data);
  if (property.error || transmission.error || !read?.notaryEmail || !read.expiresAt) {
    console.error("[sale-file] notary email not prepared", { entity_id: transmissionId });
    return null;
  }
  const street = emailSafeText(property.data?.address_line);
  const city = emailSafeText(property.data?.city);
  const postal = property.data?.postal_code ?? "";
  const address = [street, [postal, city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const shortAddress = [street, city].filter(Boolean).join(", ") || address;
  const sellerName =
    emailSafeText([seller.firstName, seller.lastName].filter(Boolean).join(" ")) ?? t.someSeller;
  // The pieces by their number and the label of their type, as on the page
  // of the notary; the sale from the snapshot of the summary
  // (notary_summary_build), taken when the file left, was sent again or was
  // completed.
  const pieces = notaryEmailPieces(read.offer, read.documents);
  const completed =
    "completed" in link
      ? {
          added: pieces
            .filter((piece) => piece.id !== null && link.completed.addedIds.includes(piece.id))
            .map((piece) => ({
              ...piece,
              replaces: piece.id !== null && link.completed.replacing.includes(piece.id),
            })),
          sentOn: transmission.data?.sent_at ? legalDate(transmission.data.sent_at) : "",
        }
      : null;
  const element = NotaryFileEmail({
    notaryName: emailSafeText(read.notaryName),
    sellerName,
    address,
    view: notaryEmailView(read.summary),
    count: pieces.length,
    validUntil: legalDate(read.expiresAt),
    url: "token" in link ? absoluteUrl(notaryPagePath(link.token)) : null,
    siteUrl: siteUrl(),
    pieces,
    completed,
  });
  const [rendered, text] = await Promise.all([render(element), render(element, EMAIL_PLAIN_TEXT)]);
  // The columns of the email held in place in Outlook on Windows.
  const html = withOutlookTables(rendered);
  const delivery = await sendEmail({
    to: read.notaryEmail,
    subject: completed ? notaryFileCompletedSubject(shortAddress) : notaryFileSubject(shortAddress),
    html,
    text,
    replyTo: frNotaryTransmission.contactEmail,
    idempotencyKey: completed
      ? `notary-file-${transmissionId}-completed-${transmission.data?.completed_at ?? ""}`
      : `notary-file-${transmissionId}`,
  });
  return { email: read.notaryEmail, emailed: delivery !== "failed" };
}

/**
 * « Envoyer au notaire »: the selection prepared (the same as the one the
 * team checked keeps its check), then sent, then the email. On the plan with
 * the check, a selection not checked is refused (review_needed).
 */
export async function sendNotaryFile(input: unknown): Promise<NotarySendResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notarySelectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, documentIds } = parsed.data;
  const context = { userId: profile.id, entityId: propertyId };
  if (!(await allowAccount("notary_send", profile.id))) return { ok: false, error: "too_many" };
  const supabase = await createClient();
  const prepared = await supabase.rpc("notary_transmission_prepare", {
    p_property: propertyId,
    p_document_ids: await inFileOrder(supabase, propertyId, documentIds),
  });
  if (prepared.error) return { ok: false, error: sellerError(prepared.error, context) };
  const sent = await supabase.rpc("notary_transmission_send", { p_id: prepared.data });
  if (sent.error) return { ok: false, error: sellerError(sent.error, context) };
  const emailed = await emailNotary(
    supabase,
    prepared.data,
    propertyId,
    { token: sent.data },
    profile,
  );
  revalidateFile(propertyId);
  return {
    ok: true,
    data: { email: emailed?.email ?? "", emailed: emailed?.emailed ?? false },
  };
}

/** « Faire vérifier par l'équipe » (the plan with the check): the selection, then the request. */
export async function requestNotaryReview(input: unknown): Promise<NotaryStepResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notarySelectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, documentIds } = parsed.data;
  const context = { userId: profile.id, entityId: propertyId };
  const supabase = await createClient();
  const prepared = await supabase.rpc("notary_transmission_prepare", {
    p_property: propertyId,
    p_document_ids: await inFileOrder(supabase, propertyId, documentIds),
  });
  if (prepared.error) return { ok: false, error: sellerError(prepared.error, context) };
  const asked = await supabase.rpc("notary_transmission_request_review", { p_id: prepared.data });
  if (asked.error) return { ok: false, error: sellerError(asked.error, context) };
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

/** « Couper l'accès »: the link no longer opens. */
export async function revokeNotaryFile(input: unknown): Promise<NotaryStepResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notaryTransmissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, transmissionId } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("notary_transmission_revoke", { p_id: transmissionId });
  if (error) {
    return {
      ok: false,
      error: sellerError(error, { userId: profile.id, entityId: transmissionId }),
    };
  }
  revalidateFile(propertyId);
  return { ok: true, data: null };
}

/** « Renvoyer »: a new link to the notary recorded now, the old one cut. */
export async function resendNotaryFile(input: unknown): Promise<NotarySendResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notaryTransmissionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, transmissionId } = parsed.data;
  const context = { userId: profile.id, entityId: transmissionId };
  if (!(await allowAccount("notary_send", profile.id))) return { ok: false, error: "too_many" };
  const supabase = await createClient();
  const sent = await supabase.rpc("notary_transmission_resend", { p_id: transmissionId });
  if (sent.error) return { ok: false, error: sellerError(sent.error, context) };
  // The new transmission: the latest sent of the property.
  const latest = await supabase
    .from("notary_transmissions")
    .select("id")
    .eq("property_id", propertyId)
    .eq("status", "sent")
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const emailed = latest.data
    ? await emailNotary(supabase, latest.data.id, propertyId, { token: sent.data }, profile)
    : null;
  revalidateFile(propertyId);
  return {
    ok: true,
    data: { email: emailed?.email ?? "", emailed: emailed?.emailed ?? false },
  };
}

/**
 * « Ajouter des pièces » to a file sent (DECISIONS.md 2026-12-13): documents
 * not yet in it, some replacing a piece of their type; the same link, 30
 * days again; the email « Votre dossier a été complété ». No new check of
 * the team (the team is told by the database). `closed`: the link is cut or
 * expired (« Renvoyer » makes a new one).
 */
export async function completeNotaryFile(input: unknown): Promise<NotarySendResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "auth" };
  const parsed = notaryCompletionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { propertyId, transmissionId, documentIds, replacedIds } = parsed.data;
  const context = { userId: profile.id, entityId: transmissionId };
  if (!(await allowAccount("notary_send", profile.id))) return { ok: false, error: "too_many" };
  const supabase = await createClient();
  const ordered = await inFileOrder(supabase, propertyId, documentIds);
  const added = await supabase.rpc("notary_transmission_add_documents", {
    p_id: transmissionId,
    p_document_ids: ordered,
    p_replaced_ids: replacedIds,
  });
  if (added.error) return { ok: false, error: sellerError(added.error, context) };
  const emailed = await emailNotary(
    supabase,
    transmissionId,
    propertyId,
    {
      completed: {
        addedIds: ordered,
        replacing: await replacingIds(supabase, replacedIds, ordered),
      },
    },
    profile,
  );
  revalidateFile(propertyId);
  return {
    ok: true,
    data: { email: emailed?.email ?? "", emailed: emailed?.emailed ?? false },
  };
}

/**
 * Among the documents added (in their order), those that take the place of
 * a piece replaced: the first of its type, as notary_transmission_add_documents
 * picks them.
 */
async function replacingIds(
  supabase: Client,
  replacedIds: readonly string[],
  addedIds: readonly string[],
): Promise<string[]> {
  if (replacedIds.length === 0 || addedIds.length === 0) return [];
  const { data, error } = await supabase
    .from("documents")
    .select("id, type")
    .in("id", [...replacedIds, ...addedIds]);
  if (error || !data) return [];
  const typeOf = new Map(data.map((row) => [row.id, row.type]));
  const left = replacedIds.map((id) => typeOf.get(id));
  return addedIds.filter((id) => {
    const at = left.indexOf(typeOf.get(id));
    if (at < 0) return false;
    left.splice(at, 1);
    return true;
  });
}

export type NotaryDecisionResult =
  | { ok: true; data: null }
  | { ok: false; error: "auth" | "invalid" | "stale" | "unavailable" };

/**
 * The team decides on a check asked: « Dossier vérifié » or « Pièce
 * manquante » with a note (the database checks the role, writes audit_log
 * and tells the seller).
 */
export async function decideNotaryFile(input: unknown): Promise<NotaryDecisionResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const parsed = notaryDecisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const decision = parsed.data;
  const supabase = await createClient();
  const { error } =
    decision.decision === "checked"
      ? await supabase.rpc("notary_transmission_check", {
          p_id: decision.transmissionId,
          ...(decision.note ? { p_note: decision.note } : {}),
        })
      : await supabase.rpc("notary_transmission_missing", {
          p_id: decision.transmissionId,
          p_note: decision.note,
        });
  if (error) {
    if (error.code === "22023") return { ok: false, error: "stale" };
    if (error.code === "42501") return { ok: false, error: "auth" };
    console.error("[admin] notary decision failed", {
      user_id: profile.id,
      entity_id: decision.transmissionId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  revalidatePath("/admin/annonces", "layout");
  revalidatePath("/admin");
  return { ok: true, data: null };
}
