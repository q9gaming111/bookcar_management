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

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function createCircleMask(size, radius) {
  const center = size / 2;
  return Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${center}" cy="${center}" r="${radius}" fill="#fff"/></svg>`
  );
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

async function generateLogosAndFavicons() {
  const logoPath = path.join(imagesDir, "logo.jpg");
  const logoBuffer = await fs.readFile(logoPath);
  const logoMeta = await sharp(logoBuffer).metadata();

  // Crisp 2x retina circular logo for header & footer (displayed up to 48x48)
  // Outer metallic ring sits at ~95.9% radius; 47.4/48 (98.75%) mask preserves full rim + glow with zero corner seams.
  const logo96Mask = createCircleMask(96, 47.4);
  const logo96Pipeline = sharp(logoBuffer)
    .resize(96, 96, { fit: "cover", kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.6, m1: 0.8, m2: 1.5 })
    .ensureAlpha()
    .composite([{ input: logo96Mask, blend: "dest-in" }]);

  const logo96Webp = await logo96Pipeline
    .clone()
    .webp({ quality: 90, alphaQuality: 100, effort: 6 })
    .toFile(path.join(imagesDir, "logo-96.webp"));

  const logo96Png = await logo96Pipeline
    .clone()
    .png({ compressionLevel: 9 })
    .toFile(path.join(imagesDir, "logo-96.png"));

  // Preserve master 512x512 logo.jpg without generational re-compression if already within size & budget
  if (
    (logoMeta.width ?? 0) > 512 ||
    (logoMeta.height ?? 0) > 512 ||
    logoBuffer.length > 160 * 1024
  ) {
    const info = await sharp(logoBuffer)
      .resize(512, 512, { fit: "cover", withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
      .jpeg({ quality: 90, mozjpeg: true, progressive: true })
      .toFile(logoPath);
    console.log(`[image] logo.jpg re-encoded: ${(info.size / 1024).toFixed(1)}KB (${info.width}x${info.height})`);
  } else {
    console.log(
      `[image] logo.jpg preserved untouched: ${(logoBuffer.length / 1024).toFixed(1)}KB (${logoMeta.width}x${logoMeta.height})`
    );
  }

  // Browser tab favicon: circular transparent badge so it looks clean on both light & dark tabs
  const favicon32Mask = createCircleMask(32, 15.4);
  await sharp(logoBuffer)
    .resize(32, 32, { fit: "cover", kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.55, m1: 0.7, m2: 1.4 })
    .ensureAlpha()
    .composite([{ input: favicon32Mask, blend: "dest-in" }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, "favicon-32x32.png"));

  // Opaque icons for Apple Touch Icon (iOS applies squircle mask) and PWA manifest ("purpose": "any")
  const opaqueIconTargets = [
    { file: "apple-touch-icon.png", size: 180, sharpen: true },
    { file: "favicon-192x192.png", size: 192, sharpen: true },
    { file: "favicon-512x512.png", size: 512, sharpen: false }
  ];

  for (const { file, size, sharpen } of opaqueIconTargets) {
    let pipeline = sharp(logoBuffer).resize(size, size, {
      fit: "cover",
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3
    });
    if (sharpen) {
      pipeline = pipeline.sharpen({ sigma: 0.5, m1: 0.6, m2: 1.2 });
    }
    await pipeline
      .png({ compressionLevel: 9 })
      .toFile(path.join(publicDir, file));
  }

  console.log(
    `[image] generated logo-96.webp (${(logo96Webp.size / 1024).toFixed(1)}KB), logo-96.png (${(logo96Png.size / 1024).toFixed(1)}KB) and favicon set`
  );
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

  // Circular badge for OG card (92x92): mask at 45.2/46 (98.3%) keeps full metallic rim + glow with zero square seams
  const ogLogoSize = 92;
  const ogLogoLeft = 56;
  const ogLogoTop = 52;
  const ogLogoCx = ogLogoLeft + ogLogoSize / 2;
  const ogLogoCy = ogLogoTop + ogLogoSize / 2;
  const logoCircleMask = createCircleMask(ogLogoSize, 45.2);

  const logoRounded = await sharp(logoBuffer)
    .resize(ogLogoSize, ogLogoSize, { fit: "cover", kernel: sharp.kernel.lanczos3 })
    .sharpen({ sigma: 0.55, m1: 0.7, m2: 1.3 })
    .ensureAlpha()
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
        <radialGradient id="badgeAura" cx="50%" cy="50%" r="50%">
          <stop offset="55%" stop-color="#ff8a39" stop-opacity="0.32" />
          <stop offset="82%" stop-color="#ff8a39" stop-opacity="0.10" />
          <stop offset="100%" stop-color="#11100f" stop-opacity="0" />
        </radialGradient>
      </defs>

      <rect width="${width}" height="${height}" fill="url(#bgFade)" />
      <rect width="760" height="${height}" fill="url(#warmGlow)" />
      <rect x="0" y="0" width="8" height="${height}" fill="#ff8a39" />

      <circle cx="${ogLogoCx}" cy="${ogLogoCy}" r="58" fill="url(#badgeAura)" />

      <text x="166" y="94" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="#fff4eb">Xeho<tspan fill="#ff8a39">247</tspan></text>
      <text x="166" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="1.5" fill="#cbbfb5">WWW.XEHO247.COM</text>

      <rect x="56" y="164" width="276" height="36" rx="18" fill="#ff8a39" fill-opacity="0.16" stroke="#ff8a39" stroke-opacity="0.55" />
      <circle cx="78" cy="182" r="5" fill="#ff8a39" />
      <text x="94" y="188" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="800" letter-spacing="1" fill="#ff8a39">DỊCH VỤ LÁI XE HỘ 24/7</text>

      <text x="56" y="266" font-family="Segoe UI, Arial, sans-serif" font-size="48" font-weight="800" fill="#fff4eb">Lái Xe Hộ Toàn Quốc</text>
      <text x="56" y="324" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#ff8a39">Xế An Toàn · Trọn An Tâm</text>

      <text x="56" y="384" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#e6dbd1">• Điều phối nhanh 24/7 trên toàn quốc (Bắc – Trung – Nam)</text>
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
      { input: logoRounded, left: ogLogoLeft, top: ogLogoTop }
    ])
    .jpeg({ quality: 86, mozjpeg: true, progressive: true })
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
