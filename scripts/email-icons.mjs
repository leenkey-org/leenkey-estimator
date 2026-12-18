// The small icons of the email to the notary (Cédric, 2026-12-17): drawn as
// PNG, since most mail clients (Gmail, Outlook) show no SVG. Twice the size
// they are shown at (EMAIL_ICONS in emails/notary-file.tsx), in the indigo of
// the brand (#4338CA), on a transparent background. Decorative: the email
// shows them with alt="" and reads the same when images are blocked.
//
// Regenerate after a change of an icon: npm run email:icons
// (tests/unit/sale-file/notary-transmission.test.ts checks the files and their size).

import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const SIZE = 40;
const COLOR = "#4338CA";

const ICONS = {
  pin: '<path d="M19 10c0 5.5-7 11.5-7 11.5S5 15.5 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  home: '<path d="M3 11 12 3.5l9 7.5"/><path d="M5.5 9.5V20.5h13V9.5"/><path d="M10 20.5v-6h4v6"/>',
  surface:
    '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8.5 15.5l7-7"/><path d="M11 8.5h4.5V13"/><path d="M8.5 11v4.5H13"/>',
  rooms:
    '<path d="M4 20.5h16"/><path d="M6.5 20.5V3.5h11v17"/><circle cx="14.5" cy="12" r="0.9" fill="currentColor"/>',
  documents:
    '<path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/><path d="M3.5 10h17"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
};

await mkdir(`${root}public/emails`, { recursive: true });
for (const [name, paths] of Object.entries(ICONS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${COLOR}" color="${COLOR}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const info = await sharp(Buffer.from(svg), { density: 600 })
    .resize({ width: SIZE, height: SIZE, fit: "contain" })
    .ensureAlpha()
    .png({ compressionLevel: 9 })
    .toFile(`${root}public/emails/icon-${name}.png`);
  console.log(
    `public/emails/icon-${name}.png: ${info.width} × ${info.height}, ${info.size} octets`,
  );
}
