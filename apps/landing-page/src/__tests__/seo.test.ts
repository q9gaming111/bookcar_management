import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveContactConfig } from "../config/contact-defaults";
import {
  buildJsonLd,
  DEFAULT_SITE_URL,
  normalizeSiteUrl,
  OG_IMAGE_PATH,
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  serializeJsonLd,
  toE164VietnamPhone
} from "../config/seo";
import { faqItems } from "../data/faq";
import { render } from "../entry-server";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(testDir, "../..");
const distDir = path.join(appDir, "dist");
const hasDistBuild = fs.existsSync(path.join(distDir, "index.html"));

function extractHeadingLevels(html: string): number[] {
  const levels: number[] = [];
  const regex = /<h([1-6])\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    levels.push(Number(match[1]));
  }
  return levels;
}

describe("landing-page SEO configuration and JSON-LD", () => {
  it("normalizes HTTPS site URLs and rejects non-HTTPS", () => {
    expect(normalizeSiteUrl()).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("https://www.xeho247.com///")).toBe("https://www.xeho247.com");
    expect(() => normalizeSiteUrl("http://www.xeho247.com")).toThrow();
  });

  it("formats Vietnamese phone numbers to E.164", () => {
    expect(toE164VietnamPhone("0819062262")).toBe("+84819062262");
    expect(toE164VietnamPhone("0964 344 322")).toBe("+84964344322");
    expect(toE164VietnamPhone("+84 819-062-262")).toBe("+84819062262");
  });

  it("keeps title and meta description within SEO length targets", () => {
    expect(PAGE_TITLE.length).toBeGreaterThanOrEqual(30);
    expect(PAGE_TITLE.length).toBeLessThanOrEqual(65);
    expect(PAGE_DESCRIPTION.length).toBeGreaterThanOrEqual(110);
    expect(PAGE_DESCRIPTION.length).toBeLessThanOrEqual(165);
  });

  it("builds valid WebSite, LocalBusiness (service-area) and FAQPage JSON-LD", () => {
    const contact = resolveContactConfig({});
    const jsonLd = buildJsonLd(DEFAULT_SITE_URL, contact);

    expect(jsonLd["@context"]).toBe("https://schema.org");
    expect(jsonLd["@graph"]).toHaveLength(3);

    const website = jsonLd["@graph"].find((node) => node["@type"] === "WebSite");
    const business = jsonLd["@graph"].find((node) => node["@type"] === "LocalBusiness");
    const faqPage = jsonLd["@graph"].find((node) => node["@type"] === "FAQPage");

    expect(website?.url).toBe("https://www.xeho247.com/");
    expect(business?.telephone).toBe("+84819062262");
    expect(business?.address).not.toHaveProperty("streetAddress");
    expect(business?.areaServed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Thành phố Hồ Chí Minh" }),
        expect.objectContaining({ name: "Bình Dương" }),
        expect.objectContaining({ name: "Đồng Nai" })
      ])
    );
    expect(business?.contactPoint).toHaveLength(2);
    expect(business?.hasOfferCatalog?.itemListElement).toHaveLength(4);

    expect(faqPage?.mainEntity).toHaveLength(faqItems.length);
    faqItems.forEach((item, index) => {
      expect(faqPage?.mainEntity?.[index]).toEqual({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer
        }
      });
    });

    const serialized = serializeJsonLd({ sample: "</script>" });
    expect(serialized).not.toContain("</script>");
    expect(JSON.parse(serialized)).toEqual({ sample: "</script>" });
  });

  it("SSR renders complete HTML with valid heading hierarchy, service areas and FAQ", () => {
    const html = render();
    const levels = extractHeadingLevels(html);

    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i += 1) {
      expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    }

    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    expect(h1Match?.[1].toLowerCase()).toContain("lái xe hộ");
    expect(html).toContain('id="service-areas"');
    expect(html).toContain('id="faq"');

    for (const item of faqItems) {
      expect(html).toContain(item.question);
    }
  });
});

describe.skipIf(!hasDistBuild)("landing-page built dist/ SEO artifacts", () => {
  it("contains prerendered HTML, canonical, OG/Twitter tags, LCP preload and valid JSON-LD", () => {
    const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");

    expect(html).not.toContain("<!--app-html-->");
    expect(html).toContain('<link rel="canonical" href="https://www.xeho247.com/">');
    expect(html).toContain('name="robots"');
    expect(html).toContain('property="og:url" content="https://www.xeho247.com/"');
    expect(html).toContain(`property="og:image" content="https://www.xeho247.com${OG_IMAGE_PATH}"`);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('rel="preload" as="image" href="/images/top_banner.webp"');
    expect(html).toContain('rel="manifest" href="/site.webmanifest"');
    expect(html).toContain("<main id=\"main\"");

    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(jsonLdMatch).not.toBeNull();
    const parsed = JSON.parse(jsonLdMatch![1]);
    expect(parsed["@graph"]).toHaveLength(3);
  });

  it("emits robots.txt, sitemap.xml, site.webmanifest, 404.html and optimized images", () => {
    const robots = fs.readFileSync(path.join(distDir, "robots.txt"), "utf8");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Sitemap: https://www.xeho247.com/sitemap.xml");

    const sitemap = fs.readFileSync(path.join(distDir, "sitemap.xml"), "utf8");
    expect(sitemap).toContain("<loc>https://www.xeho247.com/</loc>");

    const manifest = JSON.parse(fs.readFileSync(path.join(distDir, "site.webmanifest"), "utf8"));
    expect(manifest.short_name).toBe("Xeho247");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const notFoundHtml = fs.readFileSync(path.join(distDir, "404.html"), "utf8");
    expect(notFoundHtml).toContain('name="robots" content="noindex, nofollow"');

    const distImagesDir = path.join(distDir, "images");
    expect(fs.existsSync(path.join(distImagesDir, "og-xeho247.jpg"))).toBe(true);
    expect(fs.existsSync(path.join(distImagesDir, "top_banner.webp"))).toBe(true);
    expect(fs.existsSync(path.join(distImagesDir, "hero-driver.jpg"))).toBe(false);

    for (const file of fs.readdirSync(distImagesDir)) {
      const sizeBytes = fs.statSync(path.join(distImagesDir, file)).size;
      expect(sizeBytes, `${file} exceeds 200KB SEO budget`).toBeLessThanOrEqual(200 * 1024);
    }
  });
});
