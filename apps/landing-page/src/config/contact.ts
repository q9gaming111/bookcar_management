export interface ContactConfig {
  zaloUrl: string;
  facebookUrl: string;
  hotline: string;
}

const defaultContactNumber = "0937282199";

export const contact: ContactConfig = {
  zaloUrl: import.meta.env.VITE_ZALO_URL?.trim() || `https://zalo.me/${defaultContactNumber}`,
  facebookUrl: import.meta.env.VITE_FACEBOOK_URL?.trim() || "",
  hotline: import.meta.env.VITE_HOTLINE?.trim() || defaultContactNumber
};
