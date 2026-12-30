"use server";

import { revalidatePath } from "next/cache";
import type { EmailDelivery } from "@/core/notifications/email";
import { getProfile } from "@/core/auth/session";
import { emailTwoFactorChanged } from "@/leenkey/account/two-factor-emails";
import { recordCreditNotes } from "@/leenkey/billing/credit-notes";
import { emailCreditNotes, type RefundEmails } from "@/leenkey/billing/refund-emails";
import { openWithdrawal } from "@/leenkey/billing/withdrawal-open";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { SuggestionResult } from "@/leenkey/ai/types";
import {
  complianceSchema,
  creditNoteRetrySchema,
  listingEditInvalidFields,
  listingEditSchema,
  moderationSchema,
  rejectionDraftSchema,
  type ComplianceAction,
  type ListingEditField,
  type ModerationAction,
} from "@/lib/validations/admin";
import { twoFactorRemovalSchema } from "@/lib/validations/two-factor";
import type { Database } from "@/types/database";
import { emailSellerAboutDecision } from "./listing-emails";
import { moderationError, type ModerationError } from "./moderation";
import { draftRejectionReason } from "./rejection-draft";

// Server actions of the back office (L1-19). The status changes go through
// the SQL functions of L1-04 (listing_publish, listing_reject,
// listing_suspend, listing_unsuspend), which check is_admin(), validate the
// transition and write audit_log. No service role, except for the credit
// note asked again (retryCreditNote below, CLAUDE.md section 14).

type ListingStatus = Database["public"]["Enums"]["listing_status"];

export type ModerationResult =
  | { ok: true; data: { status: ListingStatus; email: EmailDelivery | null } }
  /** dpe: published without its DPE, refused by listing_publish (L1-65). */
  | { ok: false; error: ModerationError | "dpe" };

const DECISION = {
  publish: "published",
  reject: "rejected",
  suspend: "suspended",
  unsuspend: null,
} as const satisfies Record<ModerationAction, "published" | "rejected" | "suspended" | null>;

export async function moderateListing(input: unknown): Promise<ModerationResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = moderationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const command = parsed.data;
  const supabase = await createClient();
  const { data: status, error } =
    command.action === "publish"
      ? await supabase.rpc("listing_publish", { p_listing_id: command.listingId })
      : command.action === "reject"
        ? await supabase.rpc("listing_reject", {
            p_listing_id: command.listingId,
            p_reason: command.reason,
          })
        : command.action === "suspend"
          ? await supabase.rpc("listing_suspend", {
              p_listing_id: command.listingId,
              p_reason: command.reason,
            })
          : // Back online, as SPEC-V2 section 17 says, even when paused before (Q45).
            await supabase.rpc("listing_unsuspend", {
              p_listing_id: command.listingId,
              p_to: "published",
            });
  if (error) {
    console.error("[admin] moderation failed", {
      user_id: profile.id,
      entity_id: command.listingId,
      action: command.action,
      code: error.code,
    });
    const dpe = error.code === "22023" && error.message.startsWith("dpe: ");
    return { ok: false, error: dpe ? "dpe" : moderationError(error.code) };
  }

  const decision = DECISION[command.action];
  const email = decision
    ? await emailSellerAboutDecision({
        listingId: command.listingId,
        decision,
        reason: "reason" in command ? command.reason : undefined,
      })
    : null;
  revalidatePath("/admin/annonces");
  revalidatePath(`/admin/annonces/${command.listingId}`);
  return { ok: true, data: { status, email } };
}

/**
 * « Rédiger avec l'assistant » in the refusal of a listing (L1-30d): a motive
 * proposed to the team, never sent by itself. Nothing changes: no
 * revalidatePath.
 */
export async function draftRejectionAction(input: unknown): Promise<SuggestionResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "auth" };
  const parsed = rejectionDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  return draftRejectionReason(profile, parsed.data.listingId, parsed.data.notes);
}

export type ComplianceError =
  | ModerationError
  /** The deadline has not passed, or the listing changed since the request. */
  | "deadline"
  | "changed"
  /** Offers wait for an answer, or one is accepted: not deleted. */
  | "offers_waiting"
  | "offer_accepted"
  /** A paid plan of the property may still be renounced (L1-40): the deletion waits. */
  | "withdrawal_open";

export type ComplianceResult =
  | { ok: true; data: { action: ComplianceAction } }
  | { ok: false; error: ComplianceError };

/** The refusals of the SQL functions (55000), by their message. */
function complianceError(error: { code: string; message: string }): ComplianceError {
  if (error.code !== "55000") return moderationError(error.code);
  if (/deadline/.test(error.message)) return "deadline";
  if (/changed since/.test(error.message)) return "changed";
  if (/accepted/.test(error.message)) return "offer_accepted";
  if (/wait for an answer/.test(error.message)) return "offers_waiting";
  // No request any more: lifted meanwhile.
  return "conflict";
}

/**
 * « Demander une mise en conformité », « Lever la demande », « Supprimer
 * l'annonce » after the deadline (DECISIONS.md 2026-11-22). The SQL functions
 * check is_admin(), the status, the deadline and the changes, write
 * audit_log and the notifications of the seller (bell, and email through the
 * cron of the notifications). No service role.
 */
export async function listingComplianceAction(input: unknown): Promise<ComplianceResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = complianceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const command = parsed.data;
  const supabase = await createClient();
  if (command.action === "delete") {
    // « Renoncer au contrat » lives on the page of the plan of a property that
    // is not deleted: the deletion waits for the end of the withdrawal period
    // of L1-40, or the seller's request (DECISIONS.md 2026-11-22).
    try {
      const { data: listing, error } = await supabase
        .from("listings")
        .select("property_id")
        .eq("id", command.listingId)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw new Error(`listings: ${error.code}`);
      if (!listing) return { ok: false, error: "not_found" };
      if (await openWithdrawal(supabase, listing.property_id)) {
        return { ok: false, error: "withdrawal_open" };
      }
    } catch (error) {
      console.error("[admin] compliance check failed", {
        user_id: profile.id,
        entity_id: command.listingId,
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false, error: "unavailable" };
    }
  }
  const { error } =
    command.action === "request"
      ? await supabase.rpc("listing_compliance_request", {
          p_listing_id: command.listingId,
          p_reason: command.reason,
        })
      : command.action === "clear"
        ? await supabase.rpc("listing_compliance_clear", { p_listing_id: command.listingId })
        : await supabase.rpc("listing_admin_delete", { p_listing_id: command.listingId });
  if (error) {
    console.error("[admin] compliance failed", {
      user_id: profile.id,
      entity_id: command.listingId,
      action: command.action,
      code: error.code,
    });
    return { ok: false, error: complianceError(error) };
  }
  revalidatePath("/admin/annonces");
  revalidatePath(`/admin/annonces/${command.listingId}`);
  if (command.action === "delete") revalidatePath("/sitemap.xml");
  return { ok: true, data: { action: command.action } };
}

export type ListingEditError =
  | ModerationError
  /** Nothing differs from the listing as it is: nothing written. */
  | "unchanged";

export type ListingEditResult =
  | { ok: true; data: { fields: string[] } }
  | { ok: false; error: ListingEditError; fields?: ListingEditField[] };

/**
 * « Modifier » a listing from the back office (L1-30e, DECISIONS.md
 * 2026-11-24): its title, description and price, with a reason the seller
 * reads. listing_admin_edit checks is_admin(), the status (in review, online,
 * paused or suspended) and the values, writes the history of L1-35 with the
 * reason, audit_log and the notice of the seller (bell, and email through the
 * cron of the notifications). No service role.
 */
export async function editListingAction(input: unknown): Promise<ListingEditResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = listingEditSchema.safeParse(input);
  if (!parsed.success) {
    const fields = listingEditInvalidFields(input);
    // No field refused: none was sent (the refinement « nothing »).
    return fields.length > 0
      ? { ok: false, error: "invalid", fields }
      : { ok: false, error: "unchanged" };
  }
  const command = parsed.data;
  const supabase = await createClient();
  // Only the fields the team changed: a field not sent stays as it is in base.
  const { data: fields, error } = await supabase.rpc("listing_admin_edit", {
    p_listing_id: command.listingId,
    p_reason: command.reason,
    ...(command.title != null ? { p_title: command.title } : {}),
    ...(command.description != null ? { p_description: command.description } : {}),
    ...(command.priceEuros != null ? { p_price_cents: command.priceEuros * 100 } : {}),
  });
  if (error) {
    console.error("[admin] listing edit failed", {
      user_id: profile.id,
      entity_id: command.listingId,
      code: error.code,
    });
    return { ok: false, error: moderationError(error.code) };
  }
  if (!fields || fields.length === 0) return { ok: false, error: "unchanged" };
  revalidatePath("/admin/annonces");
  revalidatePath(`/admin/annonces/${command.listingId}`);
  // The seller's sheet of the property shows the new values and the reason.
  revalidatePath("/vendeur", "layout");
  return { ok: true, data: { fields } };
}

export type CreditNoteRetryResult =
  /** `emails`: the confirmations of refund this call sent to the seller, and those that did not leave. */
  | { ok: true; data: { created: number; emails: RefundEmails } }
  | { ok: false; error: "forbidden" | "invalid" | "not_found" | "no_invoice" | "unavailable" };

/**
 * « Créer l'avoir » on /admin/remboursements (DECISIONS.md 2026-11-25): the
 * credit note of a refund whose creation failed in the webhook, asked again.
 * Stripe is asked for the refunds without one only (never a second refund
 * nor a second credit note). The subscription is read with the admin's
 * session; credit_notes_record is open to the service role alone (nobody
 * writes credit notes from a client), and writes who asked in audit_log.
 */
export async function retryCreditNote(input: unknown): Promise<CreditNoteRetryResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = creditNoteRetrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data: subscription, error } = await supabase
    .from("subscriptions")
    .select("id, stripe_payment_intent_id")
    .eq("id", parsed.data.subscriptionId)
    .maybeSingle();
  if (error) {
    console.error("[admin] credit note retry read failed", {
      user_id: profile.id,
      entity_id: parsed.data.subscriptionId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!subscription?.stripe_payment_intent_id) return { ok: false, error: "not_found" };
  const outcome = await recordCreditNotes(
    createAdminClient(),
    subscription.stripe_payment_intent_id,
    { actorId: profile.id },
  );
  revalidatePath("/admin/remboursements");
  if (outcome.status === "recorded") {
    return { ok: true, data: { created: outcome.created, emails: outcome.emails } };
  }
  if (outcome.status === "no_invoice") return { ok: false, error: "no_invoice" };
  if (outcome.status === "unknown") return { ok: false, error: "not_found" };
  return { ok: false, error: "unavailable" };
}

export type RefundEmailResendResult =
  /** What left now, and what still could not; both 0 when nothing was to send. */
  | { ok: true; data: RefundEmails }
  | { ok: false; error: "forbidden" | "invalid" | "not_found" | "unavailable" };

/**
 * « Renvoyer l'email » on /admin/remboursements (DECISIONS.md 2026-11-26):
 * the confirmations of refund of a plan that did not leave (the mail
 * service refused, or their sender died) are sent again to the seller, each
 * with its credit note; those already sent never leave twice
 * (credit_note_email_claim). The subscription is read with the admin's
 * session; the emails need the service role (the address of the seller, the
 * marks of credit_notes), as the credit note asked again above. Who asked
 * and what left is written in audit_log (refund_email_resent).
 */
export async function resendRefundEmail(input: unknown): Promise<RefundEmailResendResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = creditNoteRetrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data: subscription, error } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("id", parsed.data.subscriptionId)
    .maybeSingle();
  if (error) {
    console.error("[admin] refund email resend read failed", {
      user_id: profile.id,
      entity_id: parsed.data.subscriptionId,
      code: error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  if (!subscription) return { ok: false, error: "not_found" };
  const emails = await emailCreditNotes(createAdminClient(), subscription.id);
  const audit = await supabase.rpc("refund_email_resent", {
    p_subscription_id: subscription.id,
    p_sent: emails.sent,
    p_failed: emails.failed,
  });
  if (audit.error) {
    console.error("[admin] refund email resend not written in the audit log", {
      user_id: profile.id,
      entity_id: subscription.id,
      code: audit.error.code,
    });
  }
  revalidatePath("/admin/remboursements");
  return { ok: true, data: emails };
}

export type TwoFactorRemovalResult =
  /** `email`: the notice to the holder of the account, and whether it left. */
  | { ok: true; data: { removed: number; email: EmailDelivery | null } }
  | {
      ok: false;
      error: "forbidden" | "invalid" | "self" | "team" | "none" | "unavailable";
    };

/** PostgREST: no such function (a base that has not received admin_mfa_removal_begin yet). */
const NO_SUCH_FUNCTION = "PGRST202";

/**
 * « Retirer la double authentification » on the sheet of an account
 * (DECISIONS.md 2026-12-18): for a person who lost or changed their phone,
 * once the team has checked who they are. Never one's own account (an admin
 * does not lift their own protection this way), never an account of the team
 * (S-17, docs/SECURITE.md 2026-12-27: its factor is removed from the Supabase
 * dashboard); the SQL refuses both too. The account is read with the admin's
 * session (admin_user_contact checks is_admin(), which asks for a session at
 * aal2); the factors are removed by the administration of Supabase Auth,
 * which needs the service role (CLAUDE.md section 14: here only).
 *
 * In this order (S-19): the request is written in audit_log first
 * (admin_mfa_removal_begin, which also checks that there is a verified
 * factor), and nothing is removed when that fails; then the factors go; then
 * the removal is confirmed (admin_mfa_removed: only once the account has no
 * verified factor left, which also closes its sessions), and the holder is
 * told by email. A base that does not have admin_mfa_removal_begin yet (the
 * code deployed before the migration) keeps the order of before.
 */
export async function removeTwoFactor(input: unknown): Promise<TwoFactorRemovalResult> {
  const profile = await getProfile();
  if (!profile?.roles.includes("admin")) return { ok: false, error: "forbidden" };
  const parsed = twoFactorRemovalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { profileId } = parsed.data;
  if (profileId === profile.id) return { ok: false, error: "self" };

  const supabase = await createClient();
  const [contact, holder] = await Promise.all([
    supabase.rpc("admin_user_contact", { p_profile_id: profileId }),
    supabase.from("profiles").select("first_name, roles").eq("id", profileId).maybeSingle(),
  ]);
  if (contact.error || holder.error) {
    console.error("[admin] two-factor removal read failed", {
      user_id: profile.id,
      entity_id: profileId,
      code: contact.error?.code ?? holder.error?.code,
    });
    // 42501: no longer an admin for the database (session, role).
    return { ok: false, error: contact.error?.code === "42501" ? "forbidden" : "unavailable" };
  }
  if (contact.data.length === 0 || !holder.data) return { ok: false, error: "invalid" };
  if (holder.data.roles.includes("admin")) return { ok: false, error: "team" };

  const admin = createAdminClient();
  const factors = await admin.auth.admin.mfa.listFactors({ userId: profileId });
  if (factors.error) {
    console.error("[admin] two-factor factors not read", {
      user_id: profile.id,
      entity_id: profileId,
      code: factors.error.code,
    });
    return { ok: false, error: "unavailable" };
  }
  const verified = factors.data.factors.filter((factor) => factor.status === "verified");
  if (verified.length === 0) return { ok: false, error: "none" };

  // Written before anything is removed; nothing is removed when it fails.
  const begun = await supabase.rpc("admin_mfa_removal_begin", { p_profile_id: profileId });
  if (begun.error && begun.error.code !== NO_SUCH_FUNCTION) {
    if (begun.error.code === "LKM01") return { ok: false, error: "team" };
    if (begun.error.code === "LKM02") return { ok: false, error: "none" };
    if (begun.error.code === "42501") return { ok: false, error: "forbidden" };
    console.error("[admin] two-factor removal not written in the audit log: nothing removed", {
      user_id: profile.id,
      entity_id: profileId,
      code: begun.error.code,
    });
    return { ok: false, error: "unavailable" };
  }

  let removed = 0;
  // Every factor, a setup never confirmed included: the account starts again from nothing.
  for (const factor of factors.data.factors) {
    const { error } = await admin.auth.admin.mfa.deleteFactor({
      id: factor.id,
      userId: profileId,
    });
    if (error) {
      console.error("[admin] two-factor factor not removed", {
        user_id: profile.id,
        entity_id: profileId,
        code: error.code,
      });
    } else if (factor.status === "verified") {
      removed += 1;
    }
  }
  // Confirmed only when every verified factor is gone (the database checks
  // it): a removal that stopped halfway keeps its request in audit_log, no
  // more. Before the migration, the function of before writes the removal.
  if (removed === verified.length || (begun.error && removed > 0)) {
    const audit = await supabase.rpc("admin_mfa_removed", {
      p_profile_id: profileId,
      p_factors: removed,
    });
    if (audit.error) {
      console.error("[admin] two-factor removal not confirmed in the audit log", {
        user_id: profile.id,
        entity_id: profileId,
        code: audit.error.code,
      });
    }
  }
  revalidatePath(`/admin/utilisateurs/${profileId}`);
  if (removed < verified.length) return { ok: false, error: "unavailable" };

  const to = contact.data[0]?.email;
  const email = to
    ? await emailTwoFactorChanged({
        to,
        firstName: holder.data?.first_name ?? null,
        change: "removed",
        accountId: profileId,
      })
    : null;
  return { ok: true, data: { removed, email } };
}
