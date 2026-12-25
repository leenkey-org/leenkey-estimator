import { NextResponse } from "next/server";
import { androidAssetLinks, certificateFingerprints } from "@/core/native/app-links";
import { APP_ID } from "@/lib/native-app";

// App Links of the Android application (APP-01, docs/APPLICATION-MOBILE.md):
// read by Android at the installation to let the links of leenkey.fr open the
// application. ANDROID_CERT_SHA256: the SHA-256 fingerprints of the signing
// certificates, separated by commas: the keystore EAS keeps for the
// application (`eas credentials -p android`: it signs the test APK and the
// uploads to Google Play) and the app signing key of Google Play (Play
// Console, « Intégrité de l'application »), which signs what the store
// installs; missing: 404.

export const dynamic = "force-dynamic";

export function GET() {
  const body = androidAssetLinks(APP_ID, certificateFingerprints(process.env.ANDROID_CERT_SHA256));
  if (!body) return new NextResponse(null, { status: 404 });
  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
