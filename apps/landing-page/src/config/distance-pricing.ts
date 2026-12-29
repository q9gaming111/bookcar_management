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

export const DISTANCE_PRICING_RULES: Readonly<
  Partial<Record<BookingServiceOption, ServiceDistancePricingRule>>
> = {
  "Bạn uống tôi lái": {
    serviceType: "Bạn uống tôi lái",
    basePriceVnd: 200_000,
    baseKm: 5,
    extraPerKmVnd: 15_000
  },
  "Đăng kiểm hộ": {
    serviceType: "Đăng kiểm hộ",
    basePriceVnd: 900_000,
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
    basePriceVnd: 1_000_000,
    baseKm: 50,
    extraPerKmVnd: 15_000
  }
};
