// The logo of the emails (« Refonte des e-mails », avenant n° 2, DECISIONS.md
// 2026-12-08): public/brand/logo-white.svg drawn as a PNG, since most mail
// clients (Gmail, Outlook) show no SVG. Twice the size it is shown at (124 × 32
// in emails/components/email-layout.tsx), on the night of the header, opaque:
// a client in dark mode that recolours the band leaves an image alone, a white
// logo on a transparent background could vanish.
//
// Regenerate after a change of the logo: npm run email:logo
// (tests/unit/notifications/email-layout.test.ts checks the file and its size).

import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const NIGHT = "#020D21";
const WIDTH = 248;
const HEIGHT = 64;

const info = await sharp(`${root}public/brand/logo-white.svg`, { density: 300 })
  .resize({ width: WIDTH, height: HEIGHT, fit: "contain", background: NIGHT })
  .flatten({ background: NIGHT })
  .png({ compressionLevel: 9 })
  .toFile(`${root}public/brand/logo-email.png`);

console.log(`public/brand/logo-email.png: ${info.width} × ${info.height}, ${info.size} octets`);
