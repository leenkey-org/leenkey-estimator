// Copies what the site and the Expo shell share (APP-01, DECISIONS.md
// 2026-12-25) to mobile-app/shared/: the identifiers and the pages of the
// application, the rules of the links it opens, and the contract of its
// bridge. One source of truth, in the site; mobile-app/ is a separate npm
// project and imports nothing outside its folder (EAS builds it alone).
//
//   npm run mobile:sync            writes the copies
//   node scripts/sync-mobile-shared.mjs --check   fails when one is stale
//
// tests/unit/platform/native-app.test.ts runs the same comparison.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Source in the site → file of mobile-app/shared/. */
export const SHARED_FILES = [
  ["lib/native-app.ts", "native-app.ts"],
  ["core/native/links.ts", "links.ts"],
  ["core/native/bridge.ts", "bridge.ts"],
];

export function sharedCopy(source) {
  const header =
    `// GENERATED from ${source} by scripts/sync-mobile-shared.mjs: do not edit.\n` +
    `// Change the source, then run \`npm run mobile:sync\` at the root of the repository.\n\n`;
  return header + readFileSync(join(root, source), "utf8");
}

/**
 * The constants app.config.ts needs, as JSON: Expo reads its configuration
 * file alone and cannot import another TypeScript file from it.
 */
export async function sharedConfigJson() {
  // Node 22.18 and later read a TypeScript file whose types can be erased.
  const app = await import(new URL("../lib/native-app.ts", import.meta.url).href);
  return (
    JSON.stringify(
      {
        appId: app.APP_ID,
        linkHosts: app.APP_LINK_HOSTS,
        linkPathPrefixes: app.APP_LINK_PATH_PREFIXES,
        webOnlyPaths: app.APP_WEB_ONLY_PATHS,
      },
      null,
      2,
    ) + "\n"
  );
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const check = process.argv.includes("--check");
  let stale = 0;
  const files = [
    ...SHARED_FILES.map(([source, target]) => [source, target, sharedCopy(source)]),
    ["lib/native-app.ts", "app-config.json", await sharedConfigJson()],
  ];
  for (const [source, target, expected] of files) {
    const path = join(root, "mobile-app/shared", target);
    if (check) {
      let current = "";
      try {
        current = readFileSync(path, "utf8");
      } catch {
        // Missing: stale.
      }
      if (current !== expected) {
        stale += 1;
        console.error(`stale: mobile-app/shared/${target} (source: ${source})`);
      }
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, expected);
      console.log(`mobile-app/shared/${target} <- ${source}`);
    }
  }
  if (stale) {
    console.error("Run `npm run mobile:sync` and commit the result.");
    process.exit(1);
  }
}
