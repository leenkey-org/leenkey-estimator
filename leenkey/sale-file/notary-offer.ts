import "server-only";
import { readOffer, readPropertySnapshot } from "@/leenkey/offers/content";
import { buildOfferDocument } from "@/leenkey/offers/document";
import { renderOfferPdf } from "@/leenkey/offers/pdf";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { createPublicClient } from "@/lib/supabase/public";
import { isNotaryToken, tokenReference } from "./notary-link";
import { notaryPieceName, parisDay } from "./notary-pieces";

// The accepted offer of a sale file sent to the notary (DECISIONS.md
// 2026-12-13): the piece 1 of the file, its PDF drawn on the fly from the
// frozen offer by the renderer of /offres/[id]/pdf (never a stored file).
// The database checks the token and gives the offer while it stays accepted
// (notary_transmission_offer, with the anonymous client: no service role),
// and records the opening unless the PDF goes in a ZIP already recorded.

export type NotaryOfferPdf = { name: string; bytes: Uint8Array };

export type NotaryOfferResult =
  | { ok: true; data: NotaryOfferPdf | null }
  | { ok: false; error: "unavailable" };

/** The PDF of the accepted offer of a link; null for a wrong, cut or expired link, or no offer. */
export async function notaryOfferPdf(token: string, record = true): Promise<NotaryOfferResult> {
  if (!isNotaryToken(token)) return { ok: true, data: null };
  const { data, error } = await createPublicClient().rpc("notary_transmission_offer", {
    p_token: token,
    p_record: record,
  });
  if (error) {
    console.error("[notary] offer not read", { link: tokenReference(token), code: error.code });
    return { ok: false, error: "unavailable" };
  }
  const [row] = data;
  if (!row) return { ok: true, data: null };
  const property = readPropertySnapshot(row.property_snapshot, row.property_address_line ?? "");
  if (!property) return { ok: true, data: null };
  // Generated types declare the columns of a function result as never null.
  const acceptedAt: string | null = row.answered_at ?? null;
  try {
    const pdf = await renderOfferPdf(
      buildOfferDocument(readOffer(row), property, { sellerAcceptedAt: acceptedAt }),
    );
    return {
      ok: true,
      data: {
        name: notaryPieceName({
          number: 1,
          label: frNotaryTransmission.offerPiece,
          date: acceptedAt ? parisDay(acceptedAt) : null,
          mimeType: "application/pdf",
        }),
        bytes: new Uint8Array(pdf),
      },
    };
  } catch (failure) {
    console.error("[notary] offer pdf not rendered", {
      link: tokenReference(token),
      entity_id: row.id,
      error: failure instanceof Error ? failure.message : String(failure),
    });
    return { ok: false, error: "unavailable" };
  }
}
