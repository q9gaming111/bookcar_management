import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(scriptDir, "..");
const distDir = path.join(appDir, "dist");
const ssrDir = path.join(appDir, ".ssr");

function buildRobotsTxt(siteUrl) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

function buildSitemapXml(siteUrl, lastMod) {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    `  <url>`,
    `    <loc>${siteUrl}/</loc>`,
    `    <lastmod>${lastMod}</lastmod>`,
    `    <changefreq>weekly</changefreq>`,
    `    <priority>1.0</priority>`,
    `  </url>`,
    `</urlset>`,
    ""
  ].join("\n");
}

function buildWebManifest() {
  return (
    JSON.stringify(
      {
        name: "Xế Hộ 247 TPHCM - Dịch vụ lái xe hộ 24/7",
        short_name: "Xế Hộ 247 TPHCM",
        description:
          "Đặt tài xế lái xe hộ 24/7 tại TP. Hồ Chí Minh. Điều phối nhanh trong nội thành, kiểm tra bàn giao xe 4 góc.",
        lang: "vi",
        start_url: "/",
        scope: "/",
        display: "browser",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [
          {
            src: "/favicon-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/favicon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any"
          }
        ]
      },
      null,
      2
    ) + "\n"
  );
}

async function main() {
  const ssrEntryPath = path.join(ssrDir, "entry-server.js");
  const { render, siteUrl } = await import(pathToFileURL(ssrEntryPath).href);

  const indexPath = path.join(distDir, "index.html");
  const template = await fs.readFile(indexPath, "utf8");
  const placeholder = "<!--app-html-->";

  if (!template.includes(placeholder)) {
    throw new Error("Không tìm thấy placeholder <!--app-html--> trong dist/index.html.");
  }

  const appHtml = render();
  const finalHtml = template.replace(placeholder, appHtml);
  await fs.writeFile(indexPath, finalHtml, "utf8");

  const today = new Date().toISOString().slice(0, 10);
  await Promise.all([
    fs.writeFile(path.join(distDir, "robots.txt"), buildRobotsTxt(siteUrl), "utf8"),
    fs.writeFile(path.join(distDir, "sitemap.xml"), buildSitemapXml(siteUrl, today), "utf8"),
    fs.writeFile(path.join(distDir, "site.webmanifest"), buildWebManifest(), "utf8")
  ]);

  await fs.rm(ssrDir, { recursive: true, force: true });
  console.log(`[prerender] Rendered dist/index.html, robots.txt, sitemap.xml, site.webmanifest for ${siteUrl}/`);
}

main().catch(async (error) => {
  await fs.rm(ssrDir, { recursive: true, force: true }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
});
