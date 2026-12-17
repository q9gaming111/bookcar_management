import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveContactConfig } from "../config/contact-defaults";
import {
  buildJsonLd,
  DEFAULT_SITE_URL,
  HERO_IMAGE_PATH,
  LOGO_IMAGE_HEIGHT,
  LOGO_IMAGE_PATH,
  LOGO_IMAGE_WIDTH,
  normalizeSiteUrl,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  serializeJsonLd,
  toE164VietnamPhone
} from "../config/seo";
import { faqItems } from "../data/faq";
import { PRICING_DISCLAIMER, PRICING_TIERS } from "../data/pricing";
import { render } from "../entry-server";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(testDir, "../..");
const publicDir = path.join(appDir, "public");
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

function assertValidHeadingHierarchy(html: string) {
  const levels = extractHeadingLevels(html);
  expect(levels.filter((level) => level === 1)).toHaveLength(1);
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i += 1) {
    expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  }
}

function assertSectionOrderAndPricing(html: string) {
  const heroIndex = html.indexOf('id="hero"');
  const pricingIndex = html.indexOf('id="pricing"');
  const bookingIndex = html.indexOf('id="booking"');
  const contactIndex = html.indexOf('id="contact"');
  const servicesIndex = html.indexOf('id="services"');
  const whyUsIndex = html.indexOf('id="why-us"');
  const faqIndex = html.indexOf('id="faq"');

  expect(heroIndex).toBeGreaterThan(-1);
  expect(pricingIndex).toBeGreaterThan(heroIndex);
  expect(bookingIndex).toBeGreaterThan(pricingIndex);
  expect(contactIndex).toBeGreaterThan(bookingIndex);
  expect(servicesIndex).toBeGreaterThan(contactIndex);
  expect(whyUsIndex).toBeGreaterThan(servicesIndex);
  expect(faqIndex).toBeGreaterThan(whyUsIndex);

  const pricingSectionMatch = html.match(/<section[^>]+id="pricing"[^>]*>([\s\S]*?)<\/section>/i);
  expect(pricingSectionMatch).not.toBeNull();
  const pricingHtml = pricingSectionMatch![1];

  const pricingHeadings = extractHeadingLevels(pricingHtml);
  expect(pricingHeadings).toEqual([2]);
  expect(pricingHtml).toContain('id="pricing-title"');
  expect(pricingHtml).toContain("Bảng giá tham khảo");
  expect(pricingHtml).toContain('<div class="pricing-table-wrap"');
  expect(pricingHtml).not.toContain('class="pricing-card"');
  expect(pricingHtml).not.toContain('class="pricing-grid"');

  const tableMatch = pricingHtml.match(/<table[^>]+class="pricing-table"[^>]*>([\s\S]*?)<\/table>/i);
  expect(tableMatch).not.toBeNull();
  const tableHtml = tableMatch![1];

  const theadMatch = tableHtml.match(/<thead[^>]*>([\s\S]*?)<\/thead>/i);
  expect(theadMatch).not.toBeNull();
  const colHeaders = theadMatch![1].match(/<th[^>]+scope="col"[^>]*>/gi) ?? [];
  expect(colHeaders).toHaveLength(4);
  expect(theadMatch![1]).toContain("Dịch vụ");
  expect(theadMatch![1]).toContain("Phạm vi &amp; Quyền lợi");
  expect(theadMatch![1]).toContain("Giá tham khảo");
  expect(theadMatch![1]).toContain("Đặt chuyến");

  const tbodyMatch = tableHtml.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  expect(tbodyMatch).not.toBeNull();
  const tbodyRows = tbodyMatch![1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  expect(tbodyRows).toHaveLength(4);

  expect(PRICING_TIERS.map((tier) => tier.name)).toEqual([
    "Lái hộ nội thành",
    "Lái hộ sau tiệc",
    "Lái hộ đi tỉnh",
    "Giao nhận xe hộ"
  ]);
  expect(PRICING_TIERS.map((tier) => tier.priceAmount)).toEqual([
    "199.000đ",
    "299.000đ",
    "799.000đ",
    "249.000đ"
  ]);

  expect(tbodyMatch![1]).toContain('data-featured="true"');
  expect(tbodyMatch![1]).toContain("Phổ biến nhất");
  expect(pricingHtml).toContain(PRICING_DISCLAIMER);

  const pricingCtaMatches = tbodyMatch![1].match(/<a[^>]+href="#booking"[^>]+pricing-cta[^>]*>/gi) ?? [];
  expect(pricingCtaMatches).toHaveLength(4);

  PRICING_TIERS.forEach((tier, index) => {
    const rowHtml = tbodyRows[index];
    expect(rowHtml).toContain('<th scope="row"');
    expect(rowHtml).toContain(tier.name);
    expect(rowHtml).toContain(tier.scopeNote.replace(/&/g, "&amp;"));
    expect(rowHtml).toContain(tier.pricePrefix);
    expect(rowHtml).toContain(tier.priceAmount);
    expect(rowHtml).toContain(tier.priceUnit);
    expect(rowHtml).toContain(tier.ctaLabel);
    expect(rowHtml).toContain(tier.mobileCtaLabel);
    expect(rowHtml).toContain(`aria-label="${tier.ctaLabel} — ${tier.name}"`);
  });

  const primaryMenuMatch = html.match(/<nav[^>]+id="primary-menu"[^>]*>([\s\S]*?)<\/nav>/i);
  expect(primaryMenuMatch).not.toBeNull();
  expect(primaryMenuMatch![1]).toContain('href="#pricing"');
  expect(primaryMenuMatch![1]).toContain("Bảng giá");

  const footerNavMatch = html.match(/<nav[^>]+class="site-footer-nav"[^>]*>([\s\S]*?)<\/nav>/i);
  expect(footerNavMatch).not.toBeNull();
  expect(footerNavMatch![1]).toContain('href="#pricing"');
  expect(footerNavMatch![1]).toContain("Bảng giá");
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

  it("builds valid WebSite, Organization (nationwide) and FAQPage JSON-LD", () => {
    const contact = resolveContactConfig({});
    const jsonLd = buildJsonLd(DEFAULT_SITE_URL, contact);

    expect(jsonLd["@context"]).toBe("https://schema.org");
    expect(jsonLd["@graph"]).toHaveLength(3);

    const website = jsonLd["@graph"].find((node) => node["@type"] === "WebSite");
    const organization = jsonLd["@graph"].find((node) => node["@type"] === "Organization");
    const faqPage = jsonLd["@graph"].find((node) => node["@type"] === "FAQPage");

    expect(website?.url).toBe("https://www.xeho247.com/");
    expect(website?.publisher).toEqual({ "@id": "https://www.xeho247.com/#organization" });
    expect(organization?.logo).toEqual(
      expect.objectContaining({
        "@type": "ImageObject",
        url: `https://www.xeho247.com${LOGO_IMAGE_PATH}`,
        contentUrl: `https://www.xeho247.com${LOGO_IMAGE_PATH}`,
        width: LOGO_IMAGE_WIDTH,
        height: LOGO_IMAGE_HEIGHT
      })
    );
    expect(organization?.image).toEqual([
      `https://www.xeho247.com${OG_IMAGE_PATH}`,
      `https://www.xeho247.com${HERO_IMAGE_PATH}`
    ]);
    expect(organization?.telephone).toBe("+84819062262");
    expect(organization?.address).toEqual({
      "@type": "PostalAddress",
      addressCountry: "VN"
    });
    expect(organization?.address).not.toHaveProperty("streetAddress");
    expect(organization?.address).not.toHaveProperty("addressLocality");
    expect(organization?.areaServed).toEqual([
      { "@type": "Country", name: "Việt Nam" },
      { "@type": "AdministrativeArea", name: "Thành phố Hồ Chí Minh" },
      { "@type": "AdministrativeArea", name: "Thành phố Hà Nội" },
      { "@type": "AdministrativeArea", name: "Thành phố Đà Nẵng" },
      { "@type": "AdministrativeArea", name: "Thành phố Hải Phòng" },
      { "@type": "AdministrativeArea", name: "Thành phố Cần Thơ" },
      { "@type": "AdministrativeArea", name: "Bình Dương" },
      { "@type": "AdministrativeArea", name: "Đồng Nai" }
    ]);
    expect(organization?.contactPoint).toHaveLength(2);
    expect(organization?.hasOfferCatalog?.itemListElement).toHaveLength(4);
    for (const offer of organization?.hasOfferCatalog?.itemListElement ?? []) {
      expect(offer.itemOffered.provider).toEqual({ "@id": "https://www.xeho247.com/#organization" });
      expect(offer.itemOffered.areaServed).toEqual({
        "@type": "Country",
        name: "Việt Nam"
      });
    }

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

    const serializedGraph = JSON.stringify(jsonLd);
    for (const tier of PRICING_TIERS) {
      expect(serializedGraph).not.toContain(tier.priceAmount);
    }
    expect(serializedGraph).not.toContain("priceSpecification");
  });

  it("SSR renders complete HTML with valid heading hierarchy, section ordering, pricing table, spotlight hotline, booking selects and FAQ", () => {
    const html = render();
    assertValidHeadingHierarchy(html);

    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    expect(h1Match?.[1].toLowerCase()).toContain("lái xe hộ");

    expect(html).not.toContain('id="process"');
    expect(html).not.toContain('id="service-areas"');
    expect(html).not.toContain('id="reviews"');
    expect(html).not.toContain("tỉnh lân cận");

    assertSectionOrderAndPricing(html);

    expect(html).toContain('href="tel:0964344322"');

    const brandIndex = html.indexOf('class="brand"');
    const spotlightIndex = html.indexOf('class="header-spotlight"');
    const spotlightHotlineIndex = html.indexOf('class="header-hotline"');
    const spotlightBookingIndex = html.indexOf('class="header-booking-cta"');
    const primaryMenuIndex = html.indexOf('id="primary-menu"');
    expect(brandIndex).toBeGreaterThan(-1);
    expect(spotlightIndex).toBeGreaterThan(brandIndex);
    expect(spotlightHotlineIndex).toBeGreaterThan(spotlightIndex);
    expect(spotlightBookingIndex).toBeGreaterThan(spotlightHotlineIndex);
    expect(primaryMenuIndex).toBeGreaterThan(spotlightBookingIndex);

    const webpLogoMatches = html.match(/<source[^>]+srcSet="\/images\/logo-96\.webp"[^>]+type="image\/webp"/gi) ?? [];
    const pngLogoMatches = html.match(/<img[^>]+src="\/images\/logo-96\.png"[^>]*>/gi) ?? [];
    expect(webpLogoMatches).toHaveLength(2);
    expect(pngLogoMatches).toHaveLength(2);
    for (const imgTag of pngLogoMatches) {
      expect(imgTag).toContain('width="48"');
      expect(imgTag).toContain('height="48"');
      expect(imgTag).toContain('alt="Logo Xeho247"');
    }

    expect(html).toContain('name="serviceType"');
    expect(html).toContain("Chọn loại dịch vụ...");
    expect(html).toContain("Lái hộ sau tiệc");
    expect(html).toContain("Lái hộ nội thành");
    expect(html).toContain("Lái hộ đi tỉnh");
    expect(html).toContain("Giao nhận xe hộ");

    expect(html).toContain('name="vehicleType"');
    expect(html).toContain("Chọn loại xe...");
    expect(html).toContain("Xe 4–5 chỗ (Số tự động AT)");
    expect(html).toContain("Xe 4–5 chỗ (Số sàn MT)");
    expect(html).toContain("Xe 7 chỗ / Bán tải (Số tự động AT)");
    expect(html).toContain("Xe 7 chỗ / Bán tải (Số sàn MT)");
    expect(html).toContain("Xe 16 chỗ");

    expect(html).toContain('name="serviceTime"');
    expect(html).toContain("Đặt ngay (15–20 phút)");
    expect(html).toContain("Trong hôm nay");
    expect(html).toContain("Đặt lịch trước");

    const serviceTypeIndex = html.indexOf('name="serviceType"');
    const vehicleTypeIndex = html.indexOf('name="vehicleType"');
    const serviceTimeIndex = html.indexOf('name="serviceTime"');
    const pickupIndex = html.indexOf('name="pickup"');
    expect(serviceTypeIndex).toBeGreaterThan(-1);
    expect(vehicleTypeIndex).toBeGreaterThan(serviceTypeIndex);
    expect(serviceTimeIndex).toBeGreaterThan(vehicleTypeIndex);
    expect(pickupIndex).toBeGreaterThan(serviceTimeIndex);

    for (const item of faqItems) {
      expect(html).toContain(item.question);
    }
  });

  it("renders public/404.html with responsive logo and single-child Xeho247 wordmark inside .brand-mark", () => {
    const indexHtml = fs.readFileSync(path.join(appDir, "index.html"), "utf8");
    expect(indexHtml).toContain(`<title>${PAGE_TITLE}</title>`);
    expect(indexHtml).toContain(`content="${PAGE_DESCRIPTION}"`);
    expect(indexHtml).not.toContain("tỉnh lân cận");

    const notFoundHtml = fs.readFileSync(path.join(publicDir, "404.html"), "utf8");

    expect(notFoundHtml).toContain("trên toàn quốc");
    expect(notFoundHtml).not.toContain("tỉnh lân cận");

    expect(notFoundHtml).toContain('srcset="/images/logo-96.webp"');
    expect(notFoundHtml).toContain('src="/images/logo-96.png"');
    expect(notFoundHtml).toContain('alt="Logo Xeho247"');
    expect(notFoundHtml).toContain(".brand-mark .brand-accent");
    expect(notFoundHtml).not.toMatch(/\.brand-mark\s+span\s*\{/);

    const brandMarkMatch = notFoundHtml.match(/<a[^>]+class="brand-mark"[^>]*>([\s\S]*?)<\/a>/i);
    expect(brandMarkMatch).not.toBeNull();
    const brandMarkInner = brandMarkMatch![1];

    expect(brandMarkInner).toContain('<span class="brand-text">Xeho<span class="brand-accent">247</span></span>');
    expect(brandMarkInner).not.toContain("Xeho<span>247</span>");

    const withoutPictureAndWordmark = brandMarkInner
      .replace(/<picture>[\s\S]*?<\/picture>/i, "")
      .replace('<span class="brand-text">Xeho<span class="brand-accent">247</span></span>', "")
      .trim();
    expect(withoutPictureAndWordmark).toBe("");
  });
});

describe.skipIf(!hasDistBuild)("landing-page built dist/ SEO artifacts", () => {
  it("contains prerendered HTML, canonical, OG/Twitter tags, LCP preload and valid JSON-LD", () => {
    const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");

    expect(html).not.toContain("<!--app-html-->");
    expect(html).toContain('<link rel="canonical" href="https://www.xeho247.com/">');
    expect(html).toContain('name="robots"');
    expect(html).toContain('name="geo.region" content="VN"');
    expect(html).toContain('name="geo.placename" content="Việt Nam"');
    expect(html).not.toContain('content="VN-SG"');
    expect(html).toContain('property="og:url" content="https://www.xeho247.com/"');
    expect(html).toContain(`property="og:image" content="https://www.xeho247.com${OG_IMAGE_PATH}"`);
    expect(html).toContain(`property="og:image:width" content="${OG_IMAGE_WIDTH}"`);
    expect(html).toContain(`property="og:image:height" content="${OG_IMAGE_HEIGHT}"`);
    expect(html).toContain(`property="og:image:alt" content="${OG_IMAGE_ALT}"`);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain(`name="twitter:image" content="https://www.xeho247.com${OG_IMAGE_PATH}"`);
    expect(html).toContain(`name="twitter:image:alt" content="${OG_IMAGE_ALT}"`);
    expect(html).toContain('rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png"');
    expect(html).toContain('rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png"');
    expect(html).toContain('rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"');
    expect(html).toContain('rel="preload" as="image" href="/images/top_banner.webp"');
    expect(html).toContain('rel="manifest" href="/site.webmanifest"');
    expect(html).toContain("<main id=\"main\"");
    assertValidHeadingHierarchy(html);
    assertSectionOrderAndPricing(html);

    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(jsonLdMatch).not.toBeNull();
    for (const tier of PRICING_TIERS) {
      expect(jsonLdMatch![1]).not.toContain(tier.priceAmount);
    }
    const parsed = JSON.parse(jsonLdMatch![1]);
    expect(parsed["@graph"]).toHaveLength(3);
    const parsedOrganization = parsed["@graph"].find((node: { "@type"?: string }) => node["@type"] === "Organization");
    expect(parsedOrganization?.logo).toEqual(
      expect.objectContaining({
        "@type": "ImageObject",
        url: `https://www.xeho247.com${LOGO_IMAGE_PATH}`,
        width: LOGO_IMAGE_WIDTH,
        height: LOGO_IMAGE_HEIGHT
      })
    );
  });

  it("emits robots.txt, sitemap.xml, site.webmanifest, 404.html and optimized images", () => {
    const robots = fs.readFileSync(path.join(distDir, "robots.txt"), "utf8");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Sitemap: https://www.xeho247.com/sitemap.xml");

    const sitemap = fs.readFileSync(path.join(distDir, "sitemap.xml"), "utf8");
    expect(sitemap).toContain("<loc>https://www.xeho247.com/</loc>");

    const manifest = JSON.parse(fs.readFileSync(path.join(distDir, "site.webmanifest"), "utf8"));
    expect(manifest.short_name).toBe("Xeho247");
    expect(manifest.description).toContain("toàn quốc");
    expect(manifest.description).not.toContain("tỉnh lân cận");
    expect(manifest.icons).toEqual([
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
    ]);
    for (const icon of manifest.icons) {
      expect(icon.purpose).toBe("any");
      expect(icon.purpose).not.toContain("maskable");
    }

    const notFoundHtml = fs.readFileSync(path.join(distDir, "404.html"), "utf8");
    expect(notFoundHtml).toContain('name="robots" content="noindex, nofollow"');
    expect(notFoundHtml).toContain('href="/favicon-32x32.png"');
    expect(notFoundHtml).toContain('href="/apple-touch-icon.png"');
    expect(notFoundHtml).toContain('srcset="/images/logo-96.webp"');
    expect(notFoundHtml).toContain('src="/images/logo-96.png"');

    const distImagesDir = path.join(distDir, "images");
    expect(fs.existsSync(path.join(distImagesDir, "og-xeho247.jpg"))).toBe(true);
    expect(fs.existsSync(path.join(distImagesDir, "top_banner.webp"))).toBe(true);
    expect(fs.existsSync(path.join(distImagesDir, "hero-driver.jpg"))).toBe(false);

    const syncedBrandAssets = [
      "favicon-32x32.png",
      "favicon-192x192.png",
      "favicon-512x512.png",
      "apple-touch-icon.png",
      "images/logo.jpg",
      "images/logo-96.webp",
      "images/logo-96.png",
      "images/og-xeho247.jpg",
      "404.html"
    ];
    for (const relPath of syncedBrandAssets) {
      const publicBuf = fs.readFileSync(path.join(publicDir, relPath));
      const distBuf = fs.readFileSync(path.join(distDir, relPath));
      expect(distBuf.equals(publicBuf), `${relPath} in dist/ is out of sync with public/`).toBe(true);
    }

    for (const file of fs.readdirSync(distImagesDir)) {
      const sizeBytes = fs.statSync(path.join(distImagesDir, file)).size;
      expect(sizeBytes, `${file} exceeds 200KB SEO budget`).toBeLessThanOrEqual(200 * 1024);
    }
  });
});
