import { NextResponse, type NextRequest } from "next/server";
import { attachmentHeader, isNotaryToken, notaryPagePath } from "@/leenkey/sale-file/notary-link";
import { notaryOfferPdf } from "@/leenkey/sale-file/notary-offer";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { allowRequest } from "@/lib/rate-limit";

// The accepted offer of a sale file sent to a notary (DECISIONS.md
// 2026-12-13), piece 1 of the file, downloaded through its link: the
// database checks the token, gives the offer while it stays accepted and
// records the opening; the PDF is drawn on the fly from the frozen offer, as
// /offres/[id]/pdf does (leenkey/sale-file/notary-offer.ts, no service role).
// A wrong, cut or expired link, or an offer no longer accepted, goes back to
// its page. Limited per address.

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const toPage = () =>
    NextResponse.redirect(
      new URL(isNotaryToken(token) ? notaryPagePath(token) : "/", request.url),
      {
        status: 303,
        headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      },
    );
  if (!isNotaryToken(token)) return toPage();
  if (!(await allowRequest("notary", request.headers))) {
    return new NextResponse(frNotaryTransmission.page.tooMany, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const offer = await notaryOfferPdf(token);
  if (!offer.ok || !offer.data) return toPage();
  return new NextResponse(new Uint8Array(offer.data.bytes), {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Type": "application/pdf",
      "Content-Disposition": attachmentHeader(offer.data.name),
      "Content-Length": String(offer.data.bytes.length),
    },
  });
}
