// The files that let the links of a site open its mobile application
// (APP-01), generic: Apple's (universal links,
// /.well-known/apple-app-site-association) and Android's (App Links,
// /.well-known/assetlinks.json). Every page of the site, never its API
// routes. Null when the identifiers of the application are not configured:
// the route answers 404 and the links stay in the browser.

const TEAM_ID = /^[A-Z0-9]{10}$/;
const BUNDLE_ID = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** apple-app-site-association: the application « <team>.<bundle> », the site except /api/*. */
export function appleAppSiteAssociation(teamId: string | undefined, bundleId: string) {
  const team = teamId?.trim().toUpperCase();
  if (!team || !TEAM_ID.test(team) || !BUNDLE_ID.test(bundleId)) return null;
  const appId = `${team}.${bundleId}`;
  return {
    applinks: {
      // « apps » stays empty (format of iOS 12 and before, still read).
      apps: [] as string[],
      details: [
        {
          appIDs: [appId],
          components: [{ "/": "/api/*", exclude: true }, { "/": "*" }],
          // iOS 12 and before.
          appID: appId,
          paths: ["NOT /api/*", "*"],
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
