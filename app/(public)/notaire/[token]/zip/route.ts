import { NextResponse, type NextRequest } from "next/server";
import { notaryFiles, notaryZipResponse } from "@/leenkey/sale-file/notary-files";
import { isNotaryToken, notaryPagePath } from "@/leenkey/sale-file/notary-link";
import { frNotaryTransmission } from "@/lib/i18n/sections/notaryTransmission";
import { allowRequest } from "@/lib/rate-limit";

// Every piece of a sale file sent to a notary in one ZIP (DECISIONS.md
// 2026-12-10), through its link: the database checks the token and records
// the opening, the archive is built while the files are read
// (leenkey/sale-file/notary-files.ts). Over 100 MB, or for a wrong, cut or
// expired link: back to the page, which offers the pieces one by one or says
// the link no longer holds. Limited per address.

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
  const files = await notaryFiles(token, null);
  if (!files.ok) return toPage();
  return notaryZipResponse(files.files, "dossier-de-vente.zip") ?? toPage();
}
