// Builds the icons of the Expo shell (mobile-app/assets/) from the existing
// logo of the site: its mark (house and key), no new artwork. Run from the
// root of the repository, with the sharp of the site:
//
//   node scripts/mobile-app-icons.cjs public/brand/logo.svg mobile-app/assets
//
// icon.png (1024, on white: iOS and the stores), android-icon-foreground.png
// and android-icon-monochrome.png (adaptive icon, mark inside the safe zone),
// splash-icon.png (launch screen), notification-icon.png (Android, all white).
const sharp = require("sharp");
const [, , logo, out] = process.argv;
(async () => {
  const big = await sharp(logo, { density: 1200 }).trim().png().toBuffer();
  const { data, info } = await sharp(big).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // The mark is the first block of inked columns; a wide empty run ends it.
  const inked = (x) => {
    for (let y = 0; y < info.height; y++) if (data[(y * info.width + x) * 4 + 3] > 16) return true;
    return false;
  };
  let end = 0,
    gap = 0;
  for (let x = 0; x < info.width; x++) {
    if (inked(x)) {
      end = x;
      gap = 0;
    } else if (++gap > info.width * 0.02 && end > 0) break;
  }
  const mark = await sharp(big)
    .extract({ left: 0, top: 0, width: end + 1, height: info.height })
    .trim()
    .png()
    .toBuffer();
  const m = await sharp(mark).metadata();
  console.log("mark", m.width, m.height);
  const on = async (size, inner, background, file, tint) => {
    let img = sharp(mark).resize(inner, inner, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
    let buf = await img.png().toBuffer();
    if (tint) {
      // All white, alpha kept (Android notification icon, monochrome layer).
      const { data: d, info: i } = await sharp(buf)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (let p = 0; p < d.length; p += 4) {
        d[p] = d[p + 1] = d[p + 2] = 255;
      }
      buf = await sharp(d, { raw: i }).png().toBuffer();
    }
    const pad = Math.floor((size - inner) / 2);
    let canvas = sharp({
      create: { width: size, height: size, channels: 4, background },
    }).composite([{ input: buf, left: pad, top: pad }]);
    if (background.alpha === 1) canvas = canvas.flatten({ background }).removeAlpha();
    await canvas.png().toFile(`${out}/${file}`);
  };
  const white = { r: 255, g: 255, b: 255, alpha: 1 },
    none = { r: 0, g: 0, b: 0, alpha: 0 };
  await on(1024, 640, white, "icon.png");
  await on(1024, 480, none, "android-icon-foreground.png");
  await on(1024, 480, none, "android-icon-monochrome.png", true);
  await on(1024, 512, none, "splash-icon.png");
  await on(96, 72, none, "notification-icon.png", true);
})();
