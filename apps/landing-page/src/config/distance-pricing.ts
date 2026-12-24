import type { BookingServiceOption } from "../data/pricing";

export interface ServiceDistancePricingRule {
  readonly serviceType: BookingServiceOption;
  readonly basePriceVnd: number;
  readonly baseKm: number;
  readonly extraPerKmVnd: number;
  readonly note?: string;
}

export const ESTIMATE_DISCLAIMER =
  "Giá ước tính tham khảo theo quãng đường, chưa gồm phụ phí đêm/lễ Tết/cầu đường; điều phối xác nhận giá cuối qua Zalo.";

export const ONE_WAY_ESTIMATE_NOTE = "ước tính 1 chiều";

export const DISTANCE_PRICING_RULES: Readonly<
  Partial<Record<BookingServiceOption, ServiceDistancePricingRule>>
> = {
  "Bạn uống tôi lái": {
    serviceType: "Bạn uống tôi lái",
    basePriceVnd: 500_000,
    baseKm: 10,
    extraPerKmVnd: 20_000
  },
  "Đăng kiểm hộ": {
    serviceType: "Đăng kiểm hộ",
    basePriceVnd: 800_000,
    baseKm: 10,
    extraPerKmVnd: 15_000
  },
  "Thuê tài xế theo giờ": {
    serviceType: "Thuê tài xế theo giờ",
    basePriceVnd: 500_000,
    baseKm: 10,
    extraPerKmVnd: 15_000
  },
  "Thuê tài xế theo ngày": {
    serviceType: "Thuê tài xế theo ngày",
    basePriceVnd: 760_000,
    baseKm: 50,
    extraPerKmVnd: 15_000
  },
  "Thuê tài xế đường dài": {
    serviceType: "Thuê tài xế đường dài",
    basePriceVnd: 760_000,
    baseKm: 50,
    extraPerKmVnd: 15_000,
    note: ONE_WAY_ESTIMATE_NOTE
  }
};
