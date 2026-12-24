export type BookingServiceOption =
  | "Đăng kiểm"
  | "Lái hộ sau tiệc"
  | "Lái hộ nội thành"
  | "Lái hộ đi tỉnh"
  | "Giao nhận xe hộ";

export interface PricingTier {
  id: string;
  name: string;
  scopeNote: string;
  badge?: string;
  featured?: boolean;
  pricePrefix: string;
  priceAmount: string;
  priceUnit: string;
  ctaLabel: string;
  mobileCtaLabel: string;
  bookingServiceType: BookingServiceOption;
}

export const PRICING_DISCLAIMER =
  "Bảng giá mẫu tham khảo — chi phí thực tế được báo chính xác trước chuyến dựa trên quãng đường, khung giờ (sau 22:00 / lễ Tết) và điểm đón. Cam kết không phát sinh phụ phí ẩn.";

export const PRICING_TIERS: readonly PricingTier[] = [
  {
    id: "vehicle-inspection",
    name: "Đăng kiểm hộ",
    scopeNote: "Nhận xe tận nơi, đưa đi đăng kiểm và giao lại xe",
    pricePrefix: "Từ",
    priceAmount: "800.000đ",
    priceUnit: "/ lượt",
    ctaLabel: "Chọn gói",
    mobileCtaLabel: "Chọn",
    bookingServiceType: "Đăng kiểm hộ",
  },
  {
    id: "city-trip",
    name: "Lái hộ nội thành",
    scopeNote: "Đưa đón trong phố (mốc ≤ 10km đầu), có mặt sau 15–20 phút",
    pricePrefix: "Từ",
    priceAmount: "199.000đ",
    priceUnit: "/ chuyến",
    ctaLabel: "Chọn gói",
    mobileCtaLabel: "Chọn",
    bookingServiceType: "Lái hộ nội thành",
  },
  {
    id: "after-party",
    name: "Lái hộ sau tiệc",
    scopeNote: "Phục vụ 24/7 xuyên đêm & lễ Tết, đưa cả người và xe về tận nhà/hầm",
    badge: "Phổ biến nhất",
    featured: true,
    pricePrefix: "Từ",
    priceAmount: "299.000đ",
    priceUnit: "/ chuyến",
    ctaLabel: "Đặt ngay",
    mobileCtaLabel: "Đặt",
    bookingServiceType: "Lái hộ sau tiệc",
  },
  {
    id: "long-distance",
    name: "Lái hộ đi tỉnh",
    scopeNote: "Chuyến 1 chiều, khứ hồi trong ngày hoặc dài ngày, chốt giá trọn gói",
    pricePrefix: "Từ",
    priceAmount: "799.000đ",
    priceUnit: "/ lộ trình",
    ctaLabel: "Báo giá",
    mobileCtaLabel: "Chọn",
    bookingServiceType: "Lái hộ đi tỉnh",
  },
  {
    id: "car-delivery",
    name: "Giao nhận xe hộ",
    scopeNote: "Nhận/giao xe tận nơi đi bảo dưỡng, chăm sóc xe, chụp ảnh biên bản 4 góc",
    pricePrefix: "Từ",
    priceAmount: "249.000đ",
    priceUnit: "/ lượt",
    ctaLabel: "Chọn gói",
    mobileCtaLabel: "Chọn",
    bookingServiceType: "Giao nhận xe hộ",
  },
];
