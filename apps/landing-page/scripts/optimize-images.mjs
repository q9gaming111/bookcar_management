import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(scriptDir, "..");
const publicDir = path.join(appDir, "public");
const imagesDir = path.join(publicDir, "images");

async function optimizePhoto({
  fileName,
  width,
  height,
  webpQuality = 82,
  jpegQuality = 80
}) {
  const inputPath = path.join(imagesDir, fileName);
  const inputBuffer = await fs.readFile(inputPath);
  const baseName = path.basename(fileName, path.extname(fileName));

  const pipeline = sharp(inputBuffer).resize({
    width,
    height,
    fit: "inside",
    withoutEnlargement: true
  });

  const webpPath = path.join(imagesDir, `${baseName}.webp`);
  const webpInfo = await pipeline
    .clone()
    .webp({ quality: webpQuality, effort: 5 })
    .toFile(webpPath);

  const jpgInfo = await pipeline
    .clone()
    .jpeg({ quality: jpegQuality, mozjpeg: true, progressive: true })
    .toFile(inputPath);

  console.log(
    `[image] ${baseName}: webp=${(webpInfo.size / 1024).toFixed(1)}KB (${webpInfo.width}x${webpInfo.height}), jpg=${(jpgInfo.size / 1024).toFixed(1)}KB`
  );
}

async function generateLogosAndFavicons() {
  const logoPath = path.join(imagesDir, "logo.jpg");
  const logoBuffer = await fs.readFile(logoPath);

  // Small 2x retina logo for header & footer (displayed at 48x48)
  await sharp(logoBuffer)
    .resize(96, 96, { fit: "cover" })
    .webp({ quality: 86, effort: 5 })
    .toFile(path.join(imagesDir, "logo-96.webp"));

  await sharp(logoBuffer)
    .resize(96, 96, { fit: "cover" })
    .png({ compressionLevel: 9, palette: true })
    .toFile(path.join(imagesDir, "logo-96.png"));

  // Re-optimize full logo.jpg for Schema.org (512x512)
  await sharp(logoBuffer)
    .resize(512, 512, { fit: "cover", withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true, progressive: true })
    .toFile(logoPath);

  const iconTargets = [
    { file: "favicon-32x32.png", size: 32 },
    { file: "apple-touch-icon.png", size: 180 },
    { file: "favicon-192x192.png", size: 192 },
    { file: "favicon-512x512.png", size: 512 }
  ];

  for (const { file, size } of iconTargets) {
    await sharp(logoBuffer)
      .resize(size, size, { fit: "cover" })
      .png({ compressionLevel: 9 })
      .toFile(path.join(publicDir, file));
  }

  console.log("[image] generated logo-96.{webp,png} and favicon set");
}

async function generateOgImage() {
  const width = 1200;
  const height = 630;
  const rightWidth = 570;

  const heroBuffer = await fs.readFile(path.join(imagesDir, "top_banner.jpg"));
  const logoBuffer = await fs.readFile(path.join(imagesDir, "logo.jpg"));

  const rightPhoto = await sharp(heroBuffer)
    .resize(rightWidth, height, { fit: "cover", position: "attention" })
    .toBuffer();

  const logoCircleMask = Buffer.from(
    `<svg width="78" height="78" xmlns="http://www.w3.org/2000/svg"><circle cx="39" cy="39" r="38" fill="#fff"/></svg>`
  );

  const logoRounded = await sharp(logoBuffer)
    .resize(78, 78, { fit: "cover" })
    .composite([{ input: logoCircleMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  const overlaySvg = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgFade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#11100f" stop-opacity="1" />
          <stop offset="52%" stop-color="#11100f" stop-opacity="0.98" />
          <stop offset="66%" stop-color="#11100f" stop-opacity="0.72" />
          <stop offset="80%" stop-color="#11100f" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#11100f" stop-opacity="0" />
        </linearGradient>
        <radialGradient id="warmGlow" cx="15%" cy="18%" r="55%">
          <stop offset="0%" stop-color="#ff8a39" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#11100f" stop-opacity="0" />
        </radialGradient>
      </defs>

      <rect width="${width}" height="${height}" fill="url(#bgFade)" />
      <rect width="760" height="${height}" fill="url(#warmGlow)" />
      <rect x="0" y="0" width="8" height="${height}" fill="#ff8a39" />

      <circle cx="95" cy="95" r="41" fill="none" stroke="#ff8a39" stroke-width="2" opacity="0.85" />

      <text x="152" y="90" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#fff4eb">Xeho<tspan fill="#ff8a39">247</tspan></text>
      <text x="152" y="118" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="1.5" fill="#cbbfb5">WWW.XEHO247.COM</text>

      <rect x="56" y="164" width="276" height="36" rx="18" fill="#ff8a39" fill-opacity="0.16" stroke="#ff8a39" stroke-opacity="0.55" />
      <circle cx="78" cy="182" r="5" fill="#ff8a39" />
      <text x="94" y="188" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="800" letter-spacing="1" fill="#ff8a39">DỊCH VỤ LÁI XE HỘ 24/7</text>

      <text x="56" y="266" font-family="Segoe UI, Arial, sans-serif" font-size="50" font-weight="800" fill="#fff4eb">Lái Xe Hộ TP.HCM</text>
      <text x="56" y="324" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#ff8a39">Xế An Toàn · Trọn An Tâm</text>

      <text x="56" y="384" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#e6dbd1">• Có mặt sau 15–20 phút tại TP.HCM &amp; tỉnh lân cận</text>
      <text x="56" y="420" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#e6dbd1">• Tài xế GPLX B1–D, lái thạo xe 4–16 chỗ AT / MT</text>
      <text x="56" y="456" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#e6dbd1">• Kiểm tra chụp ảnh 4 góc xe, báo giá trước</text>

      <rect x="56" y="504" width="388" height="68" rx="14" fill="#ff8a39" />
      <text x="86" y="547" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="800" fill="#11100f">Hotline 24/7: 0819 062 262</text>
    </svg>
  `);

  const ogPath = path.join(imagesDir, "og-xeho247.jpg");
  const info = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: "#11100f"
    }
  })
    .composite([
      { input: rightPhoto, left: width - rightWidth, top: 0 },
      { input: overlaySvg, left: 0, top: 0 },
      { input: logoRounded, left: 56, top: 56 }
    ])
    .jpeg({ quality: 84, mozjpeg: true, progressive: true })
    .toFile(ogPath);

  console.log(`[image] og-xeho247.jpg: ${(info.size / 1024).toFixed(1)}KB (${info.width}x${info.height})`);
}

async function main() {
  // Generate OG image first from crisp full-res source before resizing top_banner
  await generateOgImage();
  await generateLogosAndFavicons();
  await optimizePhoto({ fileName: "top_banner.jpg", width: 960, height: 960, webpQuality: 74, jpegQuality: 78 });
  await optimizePhoto({ fileName: "service-after-party.jpg", width: 960, height: 720, webpQuality: 80, jpegQuality: 78 });
  await optimizePhoto({ fileName: "service-handover.jpg", width: 960, height: 720, webpQuality: 80, jpegQuality: 78 });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
