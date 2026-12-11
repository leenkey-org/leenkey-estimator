"use server";

import { revalidatePath } from "next/cache";
import { render } from "@react-email/components";
import type { PostgrestError } from "@supabase/supabase-js";
import { getProfile } from "@/core/auth/session";
import { sendEmail } from "@/core/notifications/email";
import { emailSafeText } from "@/core/notifications/user-text";
import { EMAIL_PLAIN_TEXT } from "@/emails/components/email-layout";
import { NotaryFileEmail, notaryFileSubject } from "@/emails/notary-file";
import { legalDate } from "@/leenkey/billing/withdrawal";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { absoluteUrl, siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import {
  notaryDecisionSchema,
  notarySelectionSchema,
  notaryTransmissionSchema,
} from "@/lib/validations/notary-transmission";
import { notaryPagePath } from "./notary-link";

// The sale file sent to the notary (DECISIONS.md 2026-12-10), with the
// session of the user: the database decides (functions of
// 20261212110000_notary_transmissions.sql: the owner of the property, an
// active account; the check of the team on the plan that has it; the team
// alone decides on a check, in audit_log). Every plan sends: it is part of
// « finaliser » (SPEC-V2 11 bis). The token of a link is known once, from
// notary_transmission_send or _resend, and goes only into the email.

type SellerError = "auth" | "invalid" | "not_found" | "no_notary" | "review_needed" | "unavailable";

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
  if (error.code === "22023") return "invalid" as const;
  console.error("[sale-file] notary transmission refused", {
    user_id: context.userId,
    entity_id: context.entityId,
    code: error.code,
  });
  return "unavailable" as const;
}

/**
 * The email to the notary of a transmission just sent, with its token. The
 * notary, the property and the seller are read with the session of the
 * seller; the names typed by people go in only when a mail client cannot
 * make a link of them. False when it could not leave (logged).
 */
async function emailNotary(
  supabase: Awaited<ReturnType<typeof createClient>>,
  transmissionId: string,
  propertyId: string,
  token: string,
  seller: { firstName: string | null; lastName?: string | null },
): Promise<{ email: string; emailed: boolean } | null> {
  const t = frNotaryTransmission.email;
  const [transmission, property] = await Promise.all([
    supabase
      .from("notary_transmissions")
      .select("notary_name, notary_email, document_ids, expires_at")
      .eq("id", transmissionId)
      .maybeSingle(),
    supabase
      .from("properties")
      .select("address_line, postal_code, city")
      .eq("id", propertyId)
      .maybeSingle(),
  ]);
  const row = transmission.data;
  if (transmission.error || property.error || !row?.notary_email || !row.expires_at) {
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
  const element = NotaryFileEmail({
    notaryName: emailSafeText(row.notary_name),
    sellerName,
    address,
    count: row.document_ids.length,
    validUntil: legalDate(row.expires_at),
    url: absoluteUrl(notaryPagePath(token)),
    siteUrl: siteUrl(),
  });
  const [html, text] = await Promise.all([render(element), render(element, EMAIL_PLAIN_TEXT)]);
  const delivery = await sendEmail({
    to: row.notary_email,
    subject: notaryFileSubject(shortAddress),
    html,
    text,
    replyTo: frNotaryTransmission.contactEmail,
    idempotencyKey: `notary-file-${transmissionId}`,
  });
  return { email: row.notary_email, emailed: delivery !== "failed" };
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
  const supabase = await createClient();
  const prepared = await supabase.rpc("notary_transmission_prepare", {
    p_property: propertyId,
    p_document_ids: documentIds,
  });
  if (prepared.error) return { ok: false, error: sellerError(prepared.error, context) };
  const sent = await supabase.rpc("notary_transmission_send", { p_id: prepared.data });
  if (sent.error) return { ok: false, error: sellerError(sent.error, context) };
  const emailed = await emailNotary(supabase, prepared.data, propertyId, sent.data, profile);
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
    p_document_ids: documentIds,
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
    ? await emailNotary(supabase, latest.data.id, propertyId, sent.data, profile)
    : null;
  revalidateFile(propertyId);
  return {
    ok: true,
    data: { email: emailed?.email ?? "", emailed: emailed?.emailed ?? false },
  };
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
