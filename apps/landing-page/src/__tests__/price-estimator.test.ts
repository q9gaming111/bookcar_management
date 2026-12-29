import { describe, expect, it } from "vitest";
import {
  DISTANCE_PRICING_RULES,
  ESTIMATE_DISCLAIMER
} from "../config/distance-pricing";
import { PRICING_TIERS } from "../data/pricing";
import {
  calculatePriceEstimate,
  formatEstimatedKm,
  formatVndAmount,
  getDistancePricingRule
} from "../services/priceEstimator";

const QUOTE_ONLY_SERVICES: readonly string[] = [
  "Thuê tài xế tháng",
  "Thuê tài xế đường dài"
];

describe("Distance pricing config sync with pricing.ts (AC-05, AC-06)", () => {
  it("stays synchronized with fixed-price tiers in PRICING_TIERS and omits the 2 quote-only tiers", () => {
    expect(PRICING_TIERS).toHaveLength(6);
    expect(Object.keys(DISTANCE_PRICING_RULES)).toHaveLength(4);

    for (const tier of PRICING_TIERS) {
      const rule = getDistancePricingRule(tier.bookingServiceType);
      if (QUOTE_ONLY_SERVICES.includes(tier.bookingServiceType)) {
        expect(rule).toBeNull();
      } else {
        expect(rule).not.toBeNull();
        expect(tier.priceLabel).toContain(formatVndAmount(rule!.basePriceVnd));
      }
    }
  });
});

describe("calculatePriceEstimate — fixed-price services & boundary cases (AC-05, AC-06)", () => {
  const serviceExpectations = [
    {
      serviceType: "Bạn uống tôi lái",
      basePriceVnd: 200_000,
      baseKm: 5,
      extraPerKmVnd: 15_000,
      sampleOverKm: 7.4, // excess = ceil(2.4) = 3 -> 200k + 45k = 245k
      sampleOverPrice: 245_000
    },
    {
      serviceType: "Đăng kiểm hộ",
      basePriceVnd: 900_000,
      baseKm: 10,
      extraPerKmVnd: 15_000,
      sampleOverKm: 18.6, // excess = ceil(8.6) = 9 -> 900k + 135k = 1,035k
      sampleOverPrice: 1_035_000
    },
    {
      serviceType: "Thuê tài xế theo giờ",
      basePriceVnd: 500_000,
      baseKm: 10,
      extraPerKmVnd: 15_000,
      sampleOverKm: 12.4, // excess = ceil(2.4) = 3 -> 500k + 45k = 545k
      sampleOverPrice: 545_000
    },
    {
      serviceType: "Thuê tài xế theo ngày",
      basePriceVnd: 1_000_000,
      baseKm: 50,
      extraPerKmVnd: 15_000,
      sampleOverKm: 64.2, // excess = ceil(14.2) = 15 -> 1,000k + 225k = 1,225k
      sampleOverPrice: 1_225_000
    }
  ] as const;

  for (const spec of serviceExpectations) {
    it(`calculates 0 km, under baseKm, exact baseKm, fractional +0.1 km (Math.ceil), and over baseKm for "${spec.serviceType}"`, () => {
      const zeroEst = calculatePriceEstimate(spec.serviceType, 0);
      expect(zeroEst).not.toBeNull();
      expect(zeroEst!.excessKm).toBe(0);
      expect(zeroEst!.estimatedPriceVnd).toBe(spec.basePriceVnd);
      expect(zeroEst!.formattedKm).toBe("~0.0 km");
      expect(zeroEst!.formattedPrice).toBe(`~${formatVndAmount(spec.basePriceVnd)}`);
      expect(zeroEst!.disclaimer).toBe(ESTIMATE_DISCLAIMER);
      expect(zeroEst!.note).toBeUndefined();

      const underEst = calculatePriceEstimate(spec.serviceType, spec.baseKm - 3.5);
      expect(underEst!.excessKm).toBe(0);
      expect(underEst!.estimatedPriceVnd).toBe(spec.basePriceVnd);

      const exactEst = calculatePriceEstimate(spec.serviceType, spec.baseKm);
      expect(exactEst!.excessKm).toBe(0);
      expect(exactEst!.estimatedPriceVnd).toBe(spec.basePriceVnd);

      const justOverEst = calculatePriceEstimate(spec.serviceType, spec.baseKm + 0.1);
      expect(justOverEst!.excessKm).toBe(1);
      expect(justOverEst!.estimatedPriceVnd).toBe(
        spec.basePriceVnd + spec.extraPerKmVnd
      );

      const overEst = calculatePriceEstimate(spec.serviceType, spec.sampleOverKm);
      expect(overEst!.estimatedPriceVnd).toBe(spec.sampleOverPrice);
      expect(overEst!.formattedKm).toBe(formatEstimatedKm(spec.sampleOverKm));
      expect(overEst!.formattedPrice).toBe(
        `~${formatVndAmount(spec.sampleOverPrice)}`
      );
    });
  }

  it("normalizes -0 km to 0 and returns basePriceVnd", () => {
    const est = calculatePriceEstimate("Bạn uống tôi lái", -0);
    expect(est).not.toBeNull();
    expect(Object.is(est!.estimatedKm, 0)).toBe(true);
    expect(Object.is(est!.roundedKm, 0)).toBe(true);
    expect(est!.estimatedPriceVnd).toBe(200_000);
  });

  it("returns null for quote-only services, invalid service types, or invalid distances", () => {
    for (const service of QUOTE_ONLY_SERVICES) {
      for (const km of [0, 10, 72.3]) {
        expect(calculatePriceEstimate(service, km)).toBeNull();
      }
    }

    const invalidServiceTypes = [
      "",
      "   ",
      "Thuê xe tự lái",
      "toString",
      "constructor",
      "__proto__"
    ];
    for (const service of invalidServiceTypes) {
      expect(calculatePriceEstimate(service, 5)).toBeNull();
    }

    const invalidDistances: unknown[] = [
      -0.01,
      -10,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      null,
      undefined,
      "10"
    ];
    for (const km of invalidDistances) {
      expect(calculatePriceEstimate("Bạn uống tôi lái", km as number)).toBeNull();
    }
  });
});
