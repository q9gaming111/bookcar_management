export interface ContactConfig {
  hotline: string;
  secondaryHotline: string;
  zaloUrl: string;
  secondaryZaloUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
}

const hotline = import.meta.env.VITE_HOTLINE?.trim() || "0819062262";
const secondaryHotline = import.meta.env.VITE_SECONDARY_HOTLINE?.trim() || "0964344322";

function zaloUrlFor(phoneNumber: string) {
  return `https://zalo.me/${phoneNumber.replace(/\D/g, "")}`;
}

export const contact: ContactConfig = {
  hotline,
  secondaryHotline,
  zaloUrl: import.meta.env.VITE_ZALO_URL?.trim() || zaloUrlFor(hotline),
  secondaryZaloUrl: zaloUrlFor(secondaryHotline),
  facebookUrl: import.meta.env.VITE_FACEBOOK_URL?.trim() || "https://www.facebook.com/share/1Z5ndgZBTj/",
  tiktokUrl: import.meta.env.VITE_TIKTOK_URL?.trim() || "https://www.tiktok.com/@laixehotphcm0819062262"
};
