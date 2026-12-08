import "server-only";
import { render } from "@react-email/components";
import { sendEmail, type EmailDelivery } from "@/core/notifications/email";
import { EMAIL_PLAIN_TEXT } from "@/emails/components/email-layout";
import {
  ListingDecisionEmail,
  listingDecisionSubject,
  type ListingDecision,
} from "@/emails/listing-decision";
import { createClient } from "@/lib/supabase/server";
import { frLegal } from "@/lib/i18n/sections/legal";
import { readPropertyLine } from "@/leenkey/properties/property-line";
import { sheetHref } from "@/leenkey/properties/sheet";
import { absoluteUrl, siteUrl } from "@/lib/site";

// The texts this module shows (lib/i18n/sections, P-06).
const fr = { legal: frLegal } as const;

// Email to the seller after a decision of the back office (SPEC-V2 sections
// 17 and 18), with the admin's session: admin_listing_seller_contact checks
// is_admin() and gives the address kept in auth.users. An answer goes to the
// contact address of Leenkey, not to the sender.

export async function emailSellerAboutDecision({
  listingId,
  decision,
  reason,
}: {
  listingId: string;
  decision: ListingDecision;
  reason?: string;
}): Promise<EmailDelivery> {
  try {
    const supabase = await createClient();
    const [contact, listing] = await Promise.all([
      supabase.rpc("admin_listing_seller_contact", { p_listing_id: listingId }),
      supabase
        .from("listings")
        .select("title, slug, reference, property_id")
        .eq("id", listingId)
        .maybeSingle(),
    ]);
    if (contact.error) throw new Error(`contact: ${contact.error.code} ${contact.error.message}`);
    if (listing.error) throw new Error(`listing: ${listing.error.code} ${listing.error.message}`);
    const seller = contact.data[0];
    if (!seller?.email || !listing.data) throw new Error("no seller email or listing");

    // « Appartement · 3 pièces · Épinay-sur-Orge » (DECISIONS.md 2026-12-09).
    const propertyLine = await readPropertyLine(supabase, listing.data.property_id);
    const element = ListingDecisionEmail({
      decision,
      firstName: seller.first_name,
      title: listing.data.title,
      propertyLine,
      reference: listing.data.reference,
      reason,
      listingUrl: absoluteUrl(`/annonce/${listing.data.slug}`),
      // The page of the property: the decision, its motive, what to do (L1-14).
      sellerUrl: absoluteUrl(sheetHref(listing.data.property_id)),
      contactEmail: fr.legal.contactEmail,
      siteUrl: siteUrl(),
    });
    const [html, text] = await Promise.all([render(element), render(element, EMAIL_PLAIN_TEXT)]);
    return await sendEmail({
      to: seller.email,
      subject: listingDecisionSubject(decision, listing.data.reference),
      html,
      text,
      replyTo: fr.legal.contactEmail,
    });
  } catch (error) {
    console.error("[admin] decision email failed", {
      entity_id: listingId,
      decision,
      error: error instanceof Error ? error.message : String(error),
    });
    return "failed";
  }
}
