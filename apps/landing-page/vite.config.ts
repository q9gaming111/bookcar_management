import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from "vite";
import { localGeoApiPlugin } from "./server/local-geo-dev";
import { resolveContactConfig, type ContactConfig } from "./src/config/contact-defaults";
import {
  buildJsonLd,
  normalizeSiteUrl,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  PAGE_DESCRIPTION,
  PAGE_TITLE,
  serializeJsonLd,
  SITE_NAME
} from "./src/config/seo";

function xehoSeoHeadPlugin(siteUrl: string, contactConfig: ContactConfig): Plugin {
  const canonicalUrl = `${siteUrl}/`;
  const ogImageUrl = `${siteUrl}${OG_IMAGE_PATH}`;
  const jsonLd = serializeJsonLd(buildJsonLd(siteUrl, contactConfig));

  const tags: HtmlTagDescriptor[] = [
    { tag: "link", attrs: { rel: "canonical", href: canonicalUrl }, injectTo: "head" },
    {
      tag: "meta",
      attrs: {
        name: "robots",
        content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
      },
      injectTo: "head"
    },
    { tag: "meta", attrs: { name: "geo.region", content: "VN-SG" }, injectTo: "head" },
    { tag: "meta", attrs: { name: "geo.placename", content: "TP. Hồ Chí Minh" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "icon", type: "image/png", sizes: "192x192", href: "/favicon-192x192.png" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" }, injectTo: "head" },
    { tag: "link", attrs: { rel: "manifest", href: "/site.webmanifest" }, injectTo: "head" },
    {
      tag: "link",
      attrs: {
        rel: "preload",
        as: "image",
        href: "/images/top_banner.webp",
        type: "image/webp",
        fetchpriority: "high"
      },
      injectTo: "head"
    },
    { tag: "meta", attrs: { property: "og:type", content: "website" }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:locale", content: "vi_VN" }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:site_name", content: SITE_NAME }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:title", content: PAGE_TITLE }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:description", content: PAGE_DESCRIPTION }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:url", content: canonicalUrl }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image", content: ogImageUrl }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:secure_url", content: ogImageUrl }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:type", content: "image/jpeg" }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:width", content: String(OG_IMAGE_WIDTH) }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:height", content: String(OG_IMAGE_HEIGHT) }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image:alt", content: OG_IMAGE_ALT }, injectTo: "head" },
    { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" }, injectTo: "head" },
    { tag: "meta", attrs: { name: "twitter:title", content: PAGE_TITLE }, injectTo: "head" },
    { tag: "meta", attrs: { name: "twitter:description", content: PAGE_DESCRIPTION }, injectTo: "head" },
    { tag: "meta", attrs: { name: "twitter:image", content: ogImageUrl }, injectTo: "head" },
    { tag: "meta", attrs: { name: "twitter:image:alt", content: OG_IMAGE_ALT }, injectTo: "head" },
    {
      tag: "script",
      attrs: { type: "application/ld+json" },
      children: jsonLd,
      injectTo: "head"
    }
  ];

  return {
    name: "xeho-seo-head",
    transformIndexHtml() {
      return tags;
    }
  };
}

export default defineConfig(({ mode }) => {
  const phoneNames = ["VITE_HOTLINE", "VITE_SECONDARY_HOTLINE"];
  const urlNames = ["VITE_SITE_URL", "VITE_ZALO_URL", "VITE_FACEBOOK_URL", "VITE_TIKTOK_URL"];
  const publicNames = [...phoneNames, ...urlNames];
  const env = loadEnv(mode, __dirname, [...publicNames, "SUPABASE_SERVICE_ROLE_KEY"]);
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  const publicValues = publicNames.map((name) => {
    const value = env[name]?.trim() ?? "";
    if (value && (value.includes("sb_secret_") || (serviceKey && value.includes(serviceKey)))) {
      throw new Error(`${name} chứa giá trị dành riêng cho server.`);
    }
    if (value) {
      if (phoneNames.includes(name)) {
        if (!/^\+?[0-9 ().-]+$/.test(value) || !/\d/.test(value)) {
          throw new Error(`${name} phải là số điện thoại.`);
        }
      } else if (!isHttpsLink(value)) {
        throw new Error(`${name} phải là liên kết HTTPS.`);
      }
    }
    return [`import.meta.env.${name}`, JSON.stringify(value)];
  });

  const siteUrl = normalizeSiteUrl(env.VITE_SITE_URL);
  const contactConfig = resolveContactConfig(env);

  return {
    envPrefix: [],
    define: Object.fromEntries(publicValues),
    plugins: [
      react(),
      tailwindcss(),
      xehoSeoHeadPlugin(siteUrl, contactConfig),
      localGeoApiPlugin(mode, __dirname)
    ]
  };
});

function isHttpsLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
