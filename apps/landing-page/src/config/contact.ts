export interface ContactConfig {
  zaloUrl: string;
  facebookUrl: string;
  hotline: string;
}

export const contact: ContactConfig = {
  zaloUrl: import.meta.env.VITE_ZALO_URL?.trim() || "",
  facebookUrl: import.meta.env.VITE_FACEBOOK_URL?.trim() || "",
  hotline: import.meta.env.VITE_HOTLINE?.trim() || ""
};
