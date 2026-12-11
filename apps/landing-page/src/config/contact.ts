import { resolveContactConfig, type ContactConfig } from "./contact-defaults";

export type { ContactConfig };

export const contact: ContactConfig = resolveContactConfig({
  VITE_HOTLINE: import.meta.env.VITE_HOTLINE,
  VITE_SECONDARY_HOTLINE: import.meta.env.VITE_SECONDARY_HOTLINE,
  VITE_ZALO_URL: import.meta.env.VITE_ZALO_URL,
  VITE_FACEBOOK_URL: import.meta.env.VITE_FACEBOOK_URL,
  VITE_TIKTOK_URL: import.meta.env.VITE_TIKTOK_URL
});
