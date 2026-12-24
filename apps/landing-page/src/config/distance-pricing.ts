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
  Record<BookingServiceOption, ServiceDistancePricingRule>
> = {
  "Lái hộ nội thành": {
    serviceType: "Lái hộ nội thành",
    basePriceVnd: 199_000,
    baseKm: 10,
    extraPerKmVnd: 15_000
  },
  "Lái hộ sau tiệc": {
    serviceType: "Lái hộ sau tiệc",
    basePriceVnd: 299_000,
    baseKm: 10,
    extraPerKmVnd: 20_000
  },
  "Giao nhận xe hộ": {
    serviceType: "Giao nhận xe hộ",
    basePriceVnd: 249_000,
    baseKm: 10,
    extraPerKmVnd: 15_000
  },
  "Lái hộ đi tỉnh": {
    serviceType: "Lái hộ đi tỉnh",
    basePriceVnd: 799_000,
    baseKm: 50,
    extraPerKmVnd: 15_000,
    note: ONE_WAY_ESTIMATE_NOTE
  },
  "Đăng kiểm hộ": {
    serviceType: "Đăng kiểm hộ",
    basePriceVnd: 800_000,
    baseKm: 10,
    extraPerKmVnd: 15_000
  }
};
