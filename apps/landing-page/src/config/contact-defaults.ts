export interface ContactConfig {
  hotline: string;
  secondaryHotline: string;
  zaloUrl: string;
  secondaryZaloUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
}

export const DEFAULT_HOTLINE = "0819.062.262";
export const DEFAULT_SECONDARY_HOTLINE = "0964.344.322";
export const DEFAULT_FACEBOOK_URL = "https://www.facebook.com/share/1Z5ndgZBTj/";
export const DEFAULT_TIKTOK_URL = "https://www.tiktok.com/@laixehotphcm0819062262";

export function zaloUrlFor(phoneNumber: string): string {
  return `https://zalo.me/${phoneNumber.replace(/\D/g, "")}`;
}

export function resolveContactConfig(env: {
  VITE_HOTLINE?: string;
  VITE_SECONDARY_HOTLINE?: string;
  VITE_ZALO_URL?: string;
  VITE_FACEBOOK_URL?: string;
  VITE_TIKTOK_URL?: string;
}): ContactConfig {
  const hotline = env.VITE_HOTLINE?.trim() || DEFAULT_HOTLINE;
  const secondaryHotline = env.VITE_SECONDARY_HOTLINE?.trim() || DEFAULT_SECONDARY_HOTLINE;

  return {
    hotline,
    secondaryHotline,
    zaloUrl: env.VITE_ZALO_URL?.trim() || zaloUrlFor(hotline),
    secondaryZaloUrl: zaloUrlFor(secondaryHotline),
    facebookUrl: env.VITE_FACEBOOK_URL?.trim() || DEFAULT_FACEBOOK_URL,
    tiktokUrl: env.VITE_TIKTOK_URL?.trim() || DEFAULT_TIKTOK_URL
  };
}
