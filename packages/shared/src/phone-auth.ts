const INTERNAL_EMAIL_DOMAIN = "bookcar.internal";

/**
 * Chuẩn hóa số điện thoại Việt Nam:
 * bỏ khoảng trắng, dấu gạch, dấu chấm; chuyển +84 / 84 ở đầu thành 0.
 */
export function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("+84")) {
    return "0" + cleaned.slice(3);
  }
  if (cleaned.startsWith("84") && cleaned.length >= 10) {
    return "0" + cleaned.slice(2);
  }
  return cleaned;
}

/**
 * Ánh xạ SĐT sang email nội bộ cho Supabase Auth (không tốn phí SMS).
 */
export function phoneToInternalEmail(rawPhone: string): string {
  const normalized = normalizePhone(rawPhone);
  return `${normalized}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function isValidVietnamPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  return /^0\d{8,10}$/.test(normalized);
}
