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
  const whyUsIndex = html.indexOf('id="why-us"');
  const faqIndex = html.indexOf('id="faq"');

  expect(heroIndex).toBeGreaterThan(-1);
  expect(pricingIndex).toBeGreaterThan(heroIndex);
  expect(bookingIndex).toBeGreaterThan(pricingIndex);
  expect(contactIndex).toBeGreaterThan(bookingIndex);
  expect(whyUsIndex).toBeGreaterThan(contactIndex);
  expect(faqIndex).toBeGreaterThan(whyUsIndex);

  const pricingSectionMatch = html.match(/<section[^>]+id="pricing"[^>]*>([\s\S]*?)<\/section>/i);
  expect(pricingSectionMatch).not.toBeNull();
  const pricingHtml = pricingSectionMatch![1];

  const pricingHeadings = extractHeadingLevels(pricingHtml);
  expect(pricingHeadings).toEqual([2, 3, 3, 3, 3, 3, 3]);
  expect(pricingHtml).toContain('id="pricing-title"');
  expect(pricingHtml).toContain("Bảng giá tham khảo");
  for (const staleCopy of ["760.000đ", "800.000đ", "Bảng giá mẫu", "Mức giá mẫu"]) {
    expect(html).not.toContain(staleCopy);
  }
  expect(pricingHtml).toContain('<ul class="pricing-grid"');
  expect(pricingHtml).not.toContain('class="pricing-table-wrap"');

  const cards = pricingHtml.match(/<li\b[^>]*class="pricing-card"[^>]*>[\s\S]*?<\/li>/gi) ?? [];
  expect(cards).toHaveLength(6);

  expect(PRICING_TIERS.map((tier) => tier.name)).toEqual([
    "Bạn uống tôi lái",
    "Đăng kiểm hộ",
    "Thuê tài xế theo giờ",
    "Thuê tài xế theo ngày",
    "Thuê tài xế đường dài",
    "Thuê tài xế tháng"
  ]);
  expect(PRICING_TIERS.map((tier) => tier.priceLabel)).toEqual([
    "Từ 200.000đ / 5 km đầu",
    "Từ 900.000đ / lượt",
    "Từ 500.000đ / 3 giờ",
    "Từ 1.000.000đ / ngày",
    "Liên hệ báo giá",
    "Báo giá theo gói tháng"
  ]);

  expect(pricingHtml).toContain('data-featured="true"');
  expect(pricingHtml).toContain(PRICING_DISCLAIMER);

  const pricingCtaMatches = pricingHtml.match(/<a[^>]+href="#booking"[^>]+pricing-card-cta[^>]*>/gi) ?? [];
  expect(pricingCtaMatches).toHaveLength(6);

  PRICING_TIERS.forEach((tier, index) => {
    const cardHtml = cards[index];
    expect(cardHtml).toContain(tier.name);
    expect(cardHtml).toContain(tier.description.replace(/&/g, "&amp;"));
    expect(cardHtml).toContain(tier.priceLabel);
    expect(cardHtml).toContain(tier.ctaLabel);
    expect(cardHtml).toContain(`aria-label="${tier.ctaLabel} — ${tier.name}"`);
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
      { "@type": "City", name: "Thành phố Hồ Chí Minh" }
    ]);
    expect(organization?.contactPoint).toHaveLength(2);
    expect(
      organization?.hasOfferCatalog?.itemListElement.map(({ itemOffered }) => [itemOffered.name, itemOffered.description])
    ).toEqual([
      ["Bạn uống tôi lái", "Đã uống rượu bia"],
      ["Đăng kiểm hộ", "Nhận xe tận nơi, đưa đi đăng kiểm và giao lại xe"],
      ["Thuê tài xế theo giờ", "Cần tài xế vài giờ đi họp, đi sự kiện, đưa đón khách hay chạy việc trong phố"],
      ["Thuê tài xế theo ngày", "Đi công tác, du lịch, sự kiện cả ngày"],
      ["Thuê tài xế đường dài", "Về quê, đi công tác tỉnh xa, du lịch nhiều ngày"],
      ["Thuê tài xế tháng", "Cần một tài xế cố định đưa đón hằng ngày cho gia đình, sếp hoặc doanh nghiệp"]
    ]);
    for (const offer of organization?.hasOfferCatalog?.itemListElement ?? []) {
      expect(offer.itemOffered.provider).toEqual({ "@id": "https://www.xeho247.com/#organization" });
      expect(offer.itemOffered.areaServed).toEqual({
        "@type": "City",
        name: "Thành phố Hồ Chí Minh"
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
      expect(serializedGraph).not.toContain(tier.priceLabel);
    }
    expect(serializedGraph).not.toMatch(/\d{1,3}(?:\.\d{3})+\s*(?:đ|₫|VND)/i);
    expect(serializedGraph).not.toContain("priceSpecification");
  });

  it("SSR renders complete HTML with valid heading hierarchy, section ordering, pricing table, spotlight hotline, booking selects and FAQ", () => {
    const html = render();
    assertValidHeadingHierarchy(html);

    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    expect(h1Match?.[1].toLowerCase()).toContain("lái xe hộ");

    expect(html).not.toContain('id="services"');
    expect(html).not.toContain('href="#services"');
    expect(html).not.toContain('class="booking-info"');
    expect(html).not.toContain('class="contact-form"');
    expect(html).not.toContain('class="brand-text"');
    expect(html).not.toContain('id="process"');
    expect(html).not.toContain('id="service-areas"');
    expect(html).not.toContain('id="reviews"');
    expect(html).not.toContain("tỉnh lân cận");

    assertSectionOrderAndPricing(html);

    expect(html).toContain('href="tel:0964344322"');
    expect(html.toLowerCase()).not.toContain("toàn quốc");

    const headerHotline = html.match(/<a[^>]+class="header-hotline"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
    const dialedNumber = headerHotline.match(/href="tel:(\d+)"/)?.[1];
    const shownNumber = headerHotline.match(/<strong>([^<]+)<\/strong>/)?.[1].replace(/\D/g, "");
    expect(dialedNumber).toBe("0819062262");
    expect(shownNumber).toBe(dialedNumber);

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

    const webpLogoMatches = html.match(/<source[^>]+srcSet="\/images\/logo-horizontal-light\.webp"[^>]+type="image\/webp"/gi) ?? [];
    const pngLogoMatches = html.match(/<img[^>]+src="\/images\/logo-horizontal-light\.png"[^>]*>/gi) ?? [];
    expect(webpLogoMatches).toHaveLength(2);
    expect(pngLogoMatches).toHaveLength(2);
    for (const imgTag of pngLogoMatches) {
      expect(imgTag).toContain('width="164"');
      expect(imgTag).toContain('height="73"');
      expect(imgTag).toContain('alt="Logo Xế Hộ 24/7 TP. Hồ Chí Minh"');
    }

    expect(html).toContain('name="serviceType"');
    expect(html).toContain("Chọn loại dịch vụ...");
    expect(html).toContain("Bạn uống tôi lái");
    expect(html).toContain("Đăng kiểm hộ");
    expect(html).toContain("Thuê tài xế theo giờ");
    expect(html).toContain("Thuê tài xế theo ngày");
    expect(html).toContain("Thuê tài xế đường dài");
    expect(html).toContain("Thuê tài xế tháng");

    expect(html).not.toContain('name="vehicleType"');
    expect(html).not.toContain('name="serviceTime"');

    const serviceTypeIndex = html.indexOf('name="serviceType"');
    const pickupIndex = html.indexOf('name="pickup"');
    expect(serviceTypeIndex).toBeGreaterThan(-1);
    expect(pickupIndex).toBeGreaterThan(serviceTypeIndex);

    for (const item of faqItems) {
      expect(html).toContain(item.question);
    }
  });

  it("renders public/404.html with only the logo image inside .brand-mark", () => {
    const indexHtml = fs.readFileSync(path.join(appDir, "index.html"), "utf8");
    expect(indexHtml).toContain(`<title>${PAGE_TITLE}</title>`);
    expect(indexHtml).toContain(`content="${PAGE_DESCRIPTION}"`);
    expect(indexHtml).not.toContain("tỉnh lân cận");

    const notFoundHtml = fs.readFileSync(path.join(publicDir, "404.html"), "utf8");

    expect(notFoundHtml).toContain("tại TP. Hồ Chí Minh");
    expect(notFoundHtml).not.toContain("tỉnh lân cận");

    expect(notFoundHtml).toContain('name="theme-color" content="#ffffff"');
    expect(notFoundHtml).toContain("color-scheme: light;");
    expect(notFoundHtml).toContain('srcset="/images/logo-horizontal-light.webp"');
    expect(notFoundHtml).toContain('src="/images/logo-horizontal-light.png"');
    expect(notFoundHtml).toContain('width="240" height="107"');
    expect(notFoundHtml).toContain('alt="Logo Xế Hộ 24/7 TP. Hồ Chí Minh"');

    const brandMarkMatch = notFoundHtml.match(/<a[^>]+class="brand-mark"[^>]*>([\s\S]*?)<\/a>/i);
    expect(brandMarkMatch).not.toBeNull();
    const brandMarkInner = brandMarkMatch![1];

    expect(brandMarkInner.replace(/<picture>[\s\S]*?<\/picture>/i, "").trim()).toBe("");
  });
});

describe.skipIf(!hasDistBuild)("landing-page built dist/ SEO artifacts", () => {
  it("contains prerendered HTML, canonical, OG/Twitter tags, LCP preload and valid JSON-LD", () => {
    const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");

    expect(html).not.toContain("<!--app-html-->");
    expect(html).toContain('<link rel="canonical" href="https://www.xeho247.com/">');
    expect(html).toContain('name="robots"');
    expect(html).toContain('name="geo.region" content="VN-SG"');
    expect(html).toContain('name="geo.placename" content="TP. Hồ Chí Minh"');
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
      expect(jsonLdMatch![1]).not.toContain(tier.priceLabel);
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
    expect(manifest.short_name).toBe("Xế Hộ 247 TPHCM");
    expect(manifest.description).toContain("TP. Hồ Chí Minh");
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
    expect(notFoundHtml).toContain('srcset="/images/logo-horizontal-light.webp"');
    expect(notFoundHtml).toContain('src="/images/logo-horizontal-light.png"');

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
      "images/logo-horizontal.webp",
      "images/logo-horizontal.png",
      "images/logo-horizontal-light.webp",
      "images/logo-horizontal-light.png",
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
