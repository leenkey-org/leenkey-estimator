// The logo of the PDF drawn by the site (offer, technical sheet of a visit;
// Cédric, DECISIONS.md 2026-12-09): public/brand/logo.svg (blue #1156FC and
// dark ink, the blue of the PDF while Q65 is open) drawn as a PNG, since the
// PDF engine (@react-pdf/renderer) draws no SVG file. On white, opaque: the
// page of the PDF is white. 620 × 160 pixels, shown at 93 × 24 points in
// leenkey/offers/pdf.tsx: sharp in print.
//
// Regenerate after a change of the logo: npm run pdf:logo
// (tests/unit/visits/sheet.test.ts checks that the PDF carries it).

import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const WIDTH = 620;
const HEIGHT = 160;
const WHITE = "#FFFFFF";

const info = await sharp(`${root}public/brand/logo.svg`, { density: 300 })
  .resize({ width: WIDTH, height: HEIGHT, fit: "contain", background: WHITE })
  .flatten({ background: WHITE })
  .png({ compressionLevel: 9 })
  .toFile(`${root}public/brand/logo-pdf.png`);

console.log(`public/brand/logo-pdf.png: ${info.width} × ${info.height}, ${info.size} octets`);
