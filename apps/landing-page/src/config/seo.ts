import { faqItems } from "../data/faq";
import { SCHEMA_COUNTRY_SERVED, schemaAreaServedNames } from "../data/service-areas";
import type { ContactConfig } from "./contact-defaults";

export const DEFAULT_SITE_URL = "https://www.xeho247.com";
export const SITE_NAME = "Xeho247";
export const BRAND_ALTERNATE_NAMES = ["Xế Hộ 247", "Xeho247 - Dịch vụ lái xe hộ 24/7"] as const;
export const PAGE_TITLE = "Dịch vụ lái xe hộ toàn quốc 24/7 | Thuê tài xế lái hộ Xeho247";
export const PAGE_DESCRIPTION =
  "Thuê tài xế lái xe hộ 24/7 toàn quốc. Điều phối nhanh 15–20 phút tại các đô thị lớn, lái thạo xe 4–16 chỗ AT/MT, chụp ảnh 4 góc, báo giá trước.";
export const OG_IMAGE_PATH = "/images/og-xeho247.jpg";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_ALT = "Xeho247 — Dịch vụ lái xe hộ 24/7 toàn quốc";
export const LOGO_IMAGE_PATH = "/images/logo.jpg";
export const LOGO_IMAGE_WIDTH = 512;
export const LOGO_IMAGE_HEIGHT = 512;
export const LOGO_IMAGE_ALT = "Logo Xeho247";
export const HERO_IMAGE_PATH = "/images/top_banner.jpg";

export const serviceOfferCatalog = [
  {
    name: "Lái hộ sau tiệc",
    description: "Tài xế đến đón và lái chính xe của khách về nhà an toàn sau khi dùng rượu bia."
  },
  {
    name: "Lái hộ nội thành",
    description: "Đưa đón đi làm, gặp đối tác hoặc ra sân bay (Tân Sơn Nhất, Nội Bài, Đà Nẵng...) bằng chính xe của khách."
  },
  {
    name: "Lái hộ đi tỉnh",
    description: "Tài xế đường dài cho chuyến công tác, du lịch gia đình hoặc về quê liên tỉnh."
  },
  {
    name: "Giao nhận xe hộ",
    description: "Nhận và giao xe tận nơi khi khách cần bảo dưỡng, đăng kiểm hoặc chăm sóc xe."
  }
] as const;

export function normalizeSiteUrl(raw?: string): string {
  const value = raw?.trim() || DEFAULT_SITE_URL;
  const parsed = new URL(value);
  if (parsed.protocol !== "https:") {
    throw new Error("VITE_SITE_URL phải là liên kết HTTPS.");
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, "");
}

export function toE164VietnamPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("84")) {
    return `+${digits}`;
  }
  if (digits.startsWith("0")) {
    return `+84${digits.slice(1)}`;
  }
  return `+${digits}`;
}

export function buildJsonLd(siteUrl: string, contactConfig: ContactConfig) {
  const origin = normalizeSiteUrl(siteUrl);
  const canonicalUrl = `${origin}/`;
  const organizationId = `${canonicalUrl}#organization`;
  const websiteId = `${canonicalUrl}#website`;
  const faqId = `${canonicalUrl}#faq`;

  const phones = Array.from(
    new Set([contactConfig.hotline, contactConfig.secondaryHotline].map(toE164VietnamPhone))
  );
  const sameAs = Array.from(
    new Set([contactConfig.facebookUrl, contactConfig.tiktokUrl, contactConfig.zaloUrl].filter(Boolean))
  );

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": websiteId,
        name: SITE_NAME,
        alternateName: [...BRAND_ALTERNATE_NAMES],
        url: canonicalUrl,
        inLanguage: "vi-VN",
        description: PAGE_DESCRIPTION,
        publisher: {
          "@id": organizationId
        }
      },
      {
        "@type": "Organization",
        "@id": organizationId,
        name: "Xeho247 - Dịch vụ lái xe hộ 24/7",
        alternateName: [...BRAND_ALTERNATE_NAMES],
        description: PAGE_DESCRIPTION,
        url: canonicalUrl,
        logo: {
          "@type": "ImageObject",
          "@id": `${canonicalUrl}#logo`,
          url: `${origin}${LOGO_IMAGE_PATH}`,
          contentUrl: `${origin}${LOGO_IMAGE_PATH}`,
          width: LOGO_IMAGE_WIDTH,
          height: LOGO_IMAGE_HEIGHT,
          caption: `${SITE_NAME} — Dịch vụ lái xe hộ 24/7`
        },
        image: [`${origin}${OG_IMAGE_PATH}`, `${origin}${HERO_IMAGE_PATH}`],
        telephone: phones[0],
        address: {
          "@type": "PostalAddress",
          addressCountry: "VN"
        },
        areaServed: [
          {
            "@type": "Country",
            name: SCHEMA_COUNTRY_SERVED
          },
          ...schemaAreaServedNames.map((name) => ({
            "@type": "AdministrativeArea",
            name
          }))
        ],
        contactPoint: phones.map((telephone, index) => ({
          "@type": "ContactPoint",
          telephone,
          contactType: index === 0 ? "customer service" : "reservations",
          areaServed: "VN",
          availableLanguage: ["Vietnamese"],
          hoursAvailable: {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: [
              "Monday",
              "Tuesday",
              "Wednesday",
              "Thursday",
              "Friday",
              "Saturday",
              "Sunday"
            ],
            opens: "00:00",
            closes: "23:59"
          }
        })),
        sameAs,
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Các gói dịch vụ lái xe hộ Xeho247",
          itemListElement: serviceOfferCatalog.map((service) => ({
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: service.name,
              description: service.description,
              provider: {
                "@id": organizationId
              },
              areaServed: {
                "@type": "Country",
                name: SCHEMA_COUNTRY_SERVED
              }
            }
          }))
        }
      },
      {
        "@type": "FAQPage",
        "@id": faqId,
        url: `${canonicalUrl}#faq`,
        inLanguage: "vi-VN",
        mainEntity: faqItems.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer
          }
        }))
      }
    ]
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
