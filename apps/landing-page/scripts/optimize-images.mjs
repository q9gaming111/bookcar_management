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
// Framed horizontal logo (transparent outside the rounded frame): legacy dark asset & OG image
const horizontalLogoSourcePath = path.join(scriptDir, "assets", "logo-horizontal-source.png");
// Framed horizontal light-background logo: header, footer & 404 page
const horizontalLightLogoSourcePath = path.join(scriptDir, "assets", "logo-horizontal-light-source.png");
// Square stacked logo (1024x1024, opaque) in the logo_v5 colors: structured data
const squareLogoSourcePath = path.join(scriptDir, "assets", "logo-square-source.png");
// Square stacked logo (1024x1024, opaque): app icons
const iconSourcePath = path.join(scriptDir, "assets", "logo-icon-source.png");
// Driver + car only (1024x1024): the wordmark is illegible in a browser tab
const faviconSourcePath = path.join(scriptDir, "assets", "logo-favicon-source.png");

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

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
  const webpPath = path.join(imagesDir, `${baseName}.webp`);
  const meta = await sharp(inputBuffer).metadata();

  if (
    (await fileExists(webpPath)) &&
    (meta.width ?? 0) <= width &&
    (meta.height ?? 0) <= height &&
    inputBuffer.length <= 180 * 1024
  ) {
    console.log(
      `[image] ${baseName}: skipped re-encode (already ${meta.width}x${meta.height}, ${(inputBuffer.length / 1024).toFixed(1)}KB)`
    );
    return;
  }

  const pipeline = sharp(inputBuffer).resize({
    width,
    height,
    fit: "inside",
    withoutEnlargement: true
  });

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

async function generateLightHorizontalLogo() {
  // Header, footer & 404 light-theme logo: at least 2.5x the largest displayed width
  const displayLightLogo = sharp(await fs.readFile(horizontalLightLogoSourcePath))
    .resize({ width: 600, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.8, m2: 1.5 });

  const webpInfo = await displayLightLogo
    .clone()
    .webp({ quality: 86, alphaQuality: 70, effort: 6 })
    .toFile(path.join(imagesDir, "logo-horizontal-light.webp"));

  const pngInfo = await displayLightLogo
    .clone()
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toFile(path.join(imagesDir, "logo-horizontal-light.png"));

  console.log(
    `[image] generated logo-horizontal-light.webp (${(webpInfo.size / 1024).toFixed(1)}KB, ${webpInfo.width}x${webpInfo.height}) and logo-horizontal-light.png (${(pngInfo.size / 1024).toFixed(1)}KB, ${pngInfo.width}x${pngInfo.height})`
  );
}

async function generateLogosAndFavicons() {
  const logoBuffer = await fs.readFile(iconSourcePath);

  // Header, footer & 404 logo: at least 2.5x the largest displayed width
  const displayLogo = sharp(await fs.readFile(horizontalLogoSourcePath))
    .resize({ width: 600, kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.8, m2: 1.5 });

  const webpInfo = await displayLogo
    .clone()
    .webp({ quality: 86, alphaQuality: 70, effort: 6 })
    .toFile(path.join(imagesDir, "logo-horizontal.webp"));

  const pngInfo = await displayLogo
    .clone()
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toFile(path.join(imagesDir, "logo-horizontal.png"));

  // Square logo referenced by the structured data
  await sharp(await fs.readFile(squareLogoSourcePath))
    .resize(512, 512, { kernel: sharp.kernel.lanczos3 })
    .jpeg({ quality: 90, mozjpeg: true, progressive: true })
    .toFile(path.join(imagesDir, "logo.jpg"));

  // Rounded browser tab favicon, transparent outside the frame
  const faviconMask = Buffer.from(
    '<svg width="32" height="32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#fff"/></svg>'
  );
  await sharp(await fs.readFile(faviconSourcePath))
    .resize(32, 32, { kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.55, m1: 0.7, m2: 1.4 })
    .ensureAlpha()
    .composite([{ input: faviconMask, blend: "dest-in" }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, "favicon-32x32.png"));

  // Opaque icons for Apple Touch Icon (iOS applies squircle mask) and PWA manifest ("purpose": "any")
  const opaqueIconTargets = [
    { file: "apple-touch-icon.png", size: 180 },
    { file: "favicon-192x192.png", size: 192 },
    { file: "favicon-512x512.png", size: 512 }
  ];

  for (const { file, size } of opaqueIconTargets) {
    await sharp(logoBuffer)
      .resize(size, size, { kernel: sharp.kernel.lanczos3 })
      .png({ compressionLevel: 9 })
      .toFile(path.join(publicDir, file));
  }

  console.log(
    `[image] generated logo-horizontal.webp (${(webpInfo.size / 1024).toFixed(1)}KB), logo-horizontal.png (${(pngInfo.size / 1024).toFixed(1)}KB) and favicon set`
  );
}

async function generateOgImage() {
  const width = 1200;
  const height = 630;
  const rightWidth = 570;

  const heroBuffer = await fs.readFile(path.join(imagesDir, "top_banner.jpg"));
  const logoBuffer = await fs.readFile(horizontalLogoSourcePath);

  const rightPhoto = await sharp(heroBuffer)
    .resize(rightWidth, height, { fit: "cover", position: "attention" })
    .toBuffer();

  const ogLogoLeft = 56;
  const ogLogoTop = 36;

  const ogLogo = await sharp(logoBuffer)
    .resize({ width: 236, kernel: sharp.kernel.lanczos3 })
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

      <text x="316" y="96" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="1.5" fill="#cbbfb5">WWW.XEHO247.COM</text>

      <rect x="56" y="164" width="276" height="36" rx="18" fill="#ff8a39" fill-opacity="0.16" stroke="#ff8a39" stroke-opacity="0.55" />
      <circle cx="78" cy="182" r="5" fill="#ff8a39" />
      <text x="94" y="188" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="800" letter-spacing="1" fill="#ff8a39">DỊCH VỤ LÁI XE HỘ 24/7</text>

      <text x="56" y="266" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="800" fill="#fff4eb">Lái Xe Hộ TP. Hồ Chí Minh</text>
      <text x="56" y="324" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#ff8a39">Xế An Toàn · Trọn An Tâm</text>

      <text x="56" y="384" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#e6dbd1">• Điều phối nhanh 24/7, có mặt sau 15–20 phút trong nội thành</text>
      <text x="56" y="420" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#e6dbd1">• Tài xế GPLX B1–D, lái thạo xe 4–7 chỗ AT / MT</text>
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
      { input: ogLogo, left: ogLogoLeft, top: ogLogoTop }
    ])
    .jpeg({ quality: 86, mozjpeg: true, progressive: true })
    .toFile(ogPath);

  console.log(`[image] og-xeho247.jpg: ${(info.size / 1024).toFixed(1)}KB (${info.width}x${info.height})`);
}

async function main() {
  if (process.argv.includes("--light-logo-only")) {
    await generateLightHorizontalLogo();
    return;
  }
  // Generate OG image first from crisp full-res source before resizing top_banner
  await generateOgImage();
  await generateLogosAndFavicons();
  await generateLightHorizontalLogo();
  await optimizePhoto({ fileName: "top_banner.jpg", width: 960, height: 960, webpQuality: 74, jpegQuality: 78 });
  await optimizePhoto({ fileName: "service-handover.jpg", width: 960, height: 720, webpQuality: 80, jpegQuality: 78 });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
