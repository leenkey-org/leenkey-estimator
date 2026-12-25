// Checks what `expo config` resolves for the application against the
// constants shared with the site (shared/app-config.json): its identity, the
// links that open it and the permissions it declares. Run by the CI of the
// application (`npm run check:config`); fails with the list of what differs.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const shared = JSON.parse(
  readFileSync(new URL("../shared/app-config.json", import.meta.url), "utf8"),
);
const env = { ...process.env };
delete env.EXPO_PUBLIC_LEENKEY_APP_URL;
delete env.GOOGLE_SERVICES_JSON;
const config = JSON.parse(
  execFileSync("npx", ["expo", "config", "--json", "--type", "public"], { encoding: "utf8", env }),
);

const problems = [];
const expect = (label, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    problems.push(`${label}: ${JSON.stringify(actual)} (expected ${JSON.stringify(expected)})`);
  }
};

expect("name", config.name, "Leenkey");
expect("slug", config.slug, "leenkey");
expect("ios.bundleIdentifier", config.ios?.bundleIdentifier, shared.appId);
expect("android.package", config.android?.package, shared.appId);
expect("extra.appUrl", config.extra?.appUrl, `https://${shared.linkHosts[0]}`);
expect(
  "ios.associatedDomains",
  config.ios?.associatedDomains,
  shared.linkHosts.map((host) => `applinks:${host}`),
);

const filters = config.android?.intentFilters ?? [];
expect("android.intentFilters (count)", filters.length, 1);
const [filter] = filters;
expect("intent filter autoVerify", filter?.autoVerify, true);
expect("intent filter action", filter?.action, "VIEW");
const data = filter?.data ?? [];
expect("intent filter schemes", [...new Set(data.map((entry) => entry.scheme))], ["https"]);
expect("intent filter hosts", [...new Set(data.map((entry) => entry.host))], shared.linkHosts);
expect(
  "intent filter paths",
  data.map((entry) => entry.pathPrefix ?? entry.path),
  shared.linkHosts.flatMap(() => ["/", ...shared.linkPathPrefixes]),
);
// No pattern that would match every path, and never a page kept for the browser.
for (const entry of data) {
  if (entry.pathPattern || entry.pathAdvancedPattern || entry.pathSuffix) {
    problems.push(`intent filter: a pattern (${JSON.stringify(entry)})`);
  }
  const prefix = entry.pathPrefix;
  for (const webOnly of [...shared.webOnlyPaths, "/api", "/img"]) {
    if (prefix && (webOnly.startsWith(prefix) || `${webOnly}/x`.startsWith(prefix))) {
      problems.push(`intent filter: ${prefix} opens ${webOnly}`);
    }
  }
}
if (config.scheme) problems.push(`scheme: ${config.scheme} (no custom scheme is declared)`);
for (const permission of config.android?.permissions ?? []) {
  if (/CAMERA|RECORD_AUDIO|LOCATION|CONTACTS/.test(permission)) {
    problems.push(`android.permissions: ${permission}`);
  }
}
for (const key of ["NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"]) {
  if (!config.ios?.infoPlist?.[key]) problems.push(`ios.infoPlist.${key} is missing`);
}
if (JSON.stringify(config).match(/stripe/i)) problems.push("the configuration mentions Stripe");

if (problems.length) {
  console.error(`mobile-app configuration:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`mobile-app configuration: ok (${data.length} link paths)`);
