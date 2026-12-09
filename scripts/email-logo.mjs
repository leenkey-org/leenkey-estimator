// The logo of the emails (« Refonte des e-mails », avenant n° 2, DECISIONS.md
// 2026-12-08): public/brand/logo-white.svg drawn as a PNG, since most mail
// clients (Gmail, Outlook) show no SVG. Twice the size it is shown at (124 × 32
// in emails/components/email-layout.tsx). On a transparent background since
// the header became the gradient of the brand (Cédric, DECISIONS.md
// 2026-12-09): the logo sits on the gradient, or on its solid blue where a
// client drops gradients (Outlook), never on a band of another colour.
//
// Regenerate after a change of the logo: npm run email:logo
// (tests/unit/notifications/email-layout.test.ts checks the file and its size).

import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const WIDTH = 248;
const HEIGHT = 64;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

const info = await sharp(`${root}public/brand/logo-white.svg`, { density: 300 })
  .resize({ width: WIDTH, height: HEIGHT, fit: "contain", background: TRANSPARENT })
  .ensureAlpha()
  .png({ compressionLevel: 9 })
  .toFile(`${root}public/brand/logo-email.png`);

console.log(`public/brand/logo-email.png: ${info.width} × ${info.height}, ${info.size} octets`);
