import { NextResponse, type NextRequest } from "next/server";
import { notaryFiles, notaryPieceResponse } from "@/leenkey/sale-file/notary-files";
import { isNotaryToken, notaryPagePath } from "@/leenkey/sale-file/notary-link";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { allowRequest } from "@/lib/rate-limit";

// One piece of a sale file sent to a notary (DECISIONS.md 2026-12-10),
// downloaded through its link: the database checks the token and that the
// document is of that transmission, and records the opening; the file is
// then streamed under a name made from its title (leenkey/sale-file/
// notary-files.ts). A wrong, cut or expired link goes back to its page,
// which says so. Limited per address.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const toPage = (request: NextRequest, token: string) =>
  NextResponse.redirect(new URL(isNotaryToken(token) ? notaryPagePath(token) : "/", request.url), {
    status: 303,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await params;
  if (!isNotaryToken(token) || !UUID.test(id)) return toPage(request, token);
  if (!(await allowRequest("notary", request.headers))) {
    return new NextResponse(frNotaryTransmission.page.tooMany, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const files = await notaryFiles(token, id);
  if (!files.ok) return toPage(request, token);
  const [file] = files.files;
  const response = file ? await notaryPieceResponse(file) : null;
  return response ?? toPage(request, token);
}
