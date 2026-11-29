import { NextResponse } from "next/server";
import { appleAppSiteAssociation } from "@/core/native/app-links";
import { APP_ID } from "@/lib/native-app";

// Universal links of the iOS application (APP-01, docs/APPLICATION-MOBILE.md):
// read by Apple (its CDN) to let the links of leenkey.fr open the
// application. JSON without extension; APPLE_TEAM_ID (the Team ID of the
// Apple Developer account of SAS LEENKEY) missing: 404.

export const dynamic = "force-dynamic";

export function GET() {
  const body = appleAppSiteAssociation(process.env.APPLE_TEAM_ID, APP_ID);
  if (!body) return new NextResponse(null, { status: 404 });
  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
