// The files that let the links of a site open its mobile application
// (APP-01), generic: Apple's (universal links,
// /.well-known/apple-app-site-association) and Android's (App Links,
// /.well-known/assetlinks.json). Every page of the site, never its API
// routes nor the pages kept for the browser (`webOnly`: each path and what is
// under it). Android reads no path here: its intent filter lists them
// (mobile-app/app.config.ts, from APP_LINK_PATH_PREFIXES). Null when the identifiers of the application are not configured:
// the route answers 404 and the links stay in the browser.

const TEAM_ID = /^[A-Z0-9]{10}$/;
const BUNDLE_ID = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

const PATH = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/;

/**
 * apple-app-site-association: the application « <team>.<bundle> », the site
 * except /api/* and the pages of `webOnly`. The first pattern that matches
 * decides: the exclusions come before « * ».
 */
export function appleAppSiteAssociation(
  teamId: string | undefined,
  bundleId: string,
  webOnly: readonly string[] = [],
) {
  const team = teamId?.trim().toUpperCase();
  if (!team || !TEAM_ID.test(team) || !BUNDLE_ID.test(bundleId)) return null;
  if (!webOnly.every((path) => PATH.test(path))) return null;
  const appId = `${team}.${bundleId}`;
  // A page and what is under it: « /souscrire » and « /souscrire/* » (the
  // query string is not part of what « / » matches).
  const excluded = ["/api/*", ...webOnly.flatMap((path) => [path, `${path}/*`])];
  return {
    applinks: {
      // « apps » stays empty (format of iOS 12 and before, still read).
      apps: [] as string[],
      details: [
        {
          appIDs: [appId],
          components: [...excluded.map((path) => ({ "/": path, exclude: true })), { "/": "*" }],
          // iOS 12 and before.
          appID: appId,
          paths: [...excluded.map((path) => `NOT ${path}`), "*"],
        },
      ],
    },
  };
}

/** The SHA-256 fingerprints of a list (« AA:BB:… », separated by commas or spaces), checked. */
export function certificateFingerprints(value: string | undefined): string[] {
  return [
    ...new Set(
      (value ?? "")
        .split(/[\s,]+/)
        .map((entry) => entry.trim().toUpperCase())
        .filter((entry) => FINGERPRINT.test(entry)),
    ),
  ];
}

/** assetlinks.json: the package, signed by one of these certificates, handles the links of the site. */
export function androidAssetLinks(packageName: string, fingerprints: readonly string[]) {
  if (!BUNDLE_ID.test(packageName) || fingerprints.length === 0) return null;
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: packageName,
        sha256_cert_fingerprints: [...fingerprints],
      },
    },
  ];
}
