export type BookingServiceOption =
  | "Bạn uống tôi lái"
  | "Đăng kiểm hộ"
  | "Thuê tài xế theo giờ"
  | "Thuê tài xế theo ngày"
  | "Thuê tài xế đường dài"
  | "Thuê tài xế tháng";

export type PricingTierIcon =
  | "wine"
  | "inspection"
  | "clock"
  | "calendar"
  | "route"
  | "shield";

export interface PricingTier {
  id: string;
  name: string;
  description: string;
  icon: PricingTierIcon;
  priceLabel: string;
  ctaLabel: string;
  featured?: boolean;
  bookingServiceType: BookingServiceOption;
}

export const PRICING_DISCLAIMER =
  "Bảng giá mẫu tham khảo — chi phí thực tế được báo chính xác trước chuyến dựa trên quãng đường, khung giờ (sau 22:00 / lễ Tết) và điểm đón. Cam kết không phát sinh phụ phí ẩn.";

export const PRICING_TIERS: readonly PricingTier[] = [
  {
    id: "drink-and-drive",
    name: "Bạn uống tôi lái",
    description: "Đã uống rượu bia",
    icon: "wine",
    priceLabel: "Từ 500.000đ / 3 giờ",
    ctaLabel: "Đặt ngay",
    bookingServiceType: "Bạn uống tôi lái",
  },
  {
    id: "vehicle-inspection",
    name: "Đăng kiểm hộ",
    description: "Nhận xe tận nơi, đưa đi đăng kiểm và giao lại xe",
    icon: "inspection",
    priceLabel: "Từ 800.000đ / lượt",
    ctaLabel: "Đặt ngay",
    featured: true,
    bookingServiceType: "Đăng kiểm hộ",
  },
  {
    id: "hourly-driver",
    name: "Thuê tài xế theo giờ",
    description: "Cần tài xế vài giờ đi họp, đi sự kiện, đưa đón khách hay chạy việc trong phố",
    icon: "clock",
    priceLabel: "Từ 500.000đ / 3 giờ",
    ctaLabel: "Đặt ngay",
    bookingServiceType: "Thuê tài xế theo giờ",
  },
  {
    id: "daily-driver",
    name: "Thuê tài xế theo ngày",
    description: "Đi công tác, du lịch, sự kiện cả ngày",
    icon: "calendar",
    priceLabel: "Từ 760.000đ / ngày",
    ctaLabel: "Đặt ngay",
    bookingServiceType: "Thuê tài xế theo ngày",
  },
  {
    id: "long-distance-driver",
    name: "Thuê tài xế đường dài",
    description: "Về quê, đi công tác tỉnh xa, du lịch nhiều ngày",
    icon: "route",
    priceLabel: "Từ 760.000đ / ngày",
    ctaLabel: "Đặt ngay",
    bookingServiceType: "Thuê tài xế đường dài",
  },
  {
    id: "monthly-driver",
    name: "Thuê tài xế tháng",
    description: "Cần một tài xế cố định đưa đón hằng ngày cho gia đình, sếp hoặc doanh nghiệp",
    icon: "shield",
    priceLabel: "Báo giá theo gói tháng",
    ctaLabel: "Đặt ngay",
    bookingServiceType: "Thuê tài xế tháng",
  },
];
