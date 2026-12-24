import { describe, expect, it } from "vitest";
import {
  DISTANCE_PRICING_RULES,
  ESTIMATE_DISCLAIMER,
  ONE_WAY_ESTIMATE_NOTE
} from "../config/distance-pricing";
import { PRICING_TIERS } from "../data/pricing";
import {
  calculatePriceEstimate,
  formatEstimatedKm,
  formatVndAmount,
  getDistancePricingRule
} from "../services/priceEstimator";

describe("Distance pricing config sync with pricing.ts (AC-05, AC-06)", () => {
  it("stays 1:1 synchronized with all 5 base prices in PRICING_TIERS", () => {
    expect(Object.keys(DISTANCE_PRICING_RULES)).toHaveLength(5);
    expect(PRICING_TIERS).toHaveLength(5);

    for (const tier of PRICING_TIERS) {
      const rule = getDistancePricingRule(tier.bookingServiceType);
      expect(rule).not.toBeNull();
      expect(formatVndAmount(rule!.basePriceVnd)).toBe(tier.priceAmount);
    }
  });
});

describe("calculatePriceEstimate — all 5 services & boundary cases (AC-05, AC-06)", () => {
  const serviceExpectations = [
    {
      serviceType: "Lái hộ nội thành",
      basePriceVnd: 199_000,
      baseKm: 10,
      extraPerKmVnd: 15_000,
      sampleOverKm: 12.4, // excess = ceil(2.4) = 3 -> 199k + 45k = 244k
      sampleOverPrice: 244_000,
      expectOneWayNote: false
    },
    {
      serviceType: "Lái hộ sau tiệc",
      basePriceVnd: 299_000,
      baseKm: 10,
      extraPerKmVnd: 20_000,
      sampleOverKm: 12.4, // excess = ceil(2.4) = 3 -> 299k + 60k = 359k
      sampleOverPrice: 359_000,
      expectOneWayNote: false
    },
    {
      serviceType: "Giao nhận xe hộ",
      basePriceVnd: 249_000,
      baseKm: 10,
      extraPerKmVnd: 15_000,
      sampleOverKm: 14.2, // excess = ceil(4.2) = 5 -> 249k + 75k = 324k
      sampleOverPrice: 324_000,
      expectOneWayNote: false
    },
    {
      serviceType: "Lái hộ đi tỉnh",
      basePriceVnd: 799_000,
      baseKm: 50,
      extraPerKmVnd: 15_000,
      sampleOverKm: 72.3, // excess = ceil(22.3) = 23 -> 799k + 345k = 1,144k
      sampleOverPrice: 1_144_000,
      expectOneWayNote: true
    },
    {
      serviceType: "Đăng kiểm hộ",
      basePriceVnd: 800_000,
      baseKm: 10,
      extraPerKmVnd: 15_000,
      sampleOverKm: 18.6, // excess = ceil(8.6) = 9 -> 800k + 135k = 935k
      sampleOverPrice: 935_000,
      expectOneWayNote: false
    }
  ] as const;

  for (const spec of serviceExpectations) {
    it(`calculates 0 km, under baseKm, exact baseKm, fractional +0.1 km (Math.ceil), and over baseKm for "${spec.serviceType}"`, () => {
      // 1. 0 km -> exact basePriceVnd
      const zeroEst = calculatePriceEstimate(spec.serviceType, 0);
      expect(zeroEst).not.toBeNull();
      expect(zeroEst!.excessKm).toBe(0);
      expect(zeroEst!.estimatedPriceVnd).toBe(spec.basePriceVnd);
      expect(zeroEst!.formattedKm).toBe("~0.0 km");
      expect(zeroEst!.formattedPrice).toBe(`~${formatVndAmount(spec.basePriceVnd)}`);
      expect(zeroEst!.disclaimer).toBe(ESTIMATE_DISCLAIMER);
      if (spec.expectOneWayNote) {
        expect(zeroEst!.note).toBe(ONE_WAY_ESTIMATE_NOTE);
      } else {
        expect(zeroEst!.note).toBeUndefined();
      }

      // 2. Under baseKm -> exact basePriceVnd
      const underEst = calculatePriceEstimate(spec.serviceType, spec.baseKm - 3.5);
      expect(underEst!.excessKm).toBe(0);
      expect(underEst!.estimatedPriceVnd).toBe(spec.basePriceVnd);

      // 3. Exact baseKm (e.g. 10.0 km or 50.0 km) -> excessKm = 0, exact basePriceVnd
      const exactEst = calculatePriceEstimate(spec.serviceType, spec.baseKm);
      expect(exactEst!.excessKm).toBe(0);
      expect(exactEst!.estimatedPriceVnd).toBe(spec.basePriceVnd);

      // 4. Fractional boundary +0.1 km (e.g. 10.1 km or 50.1 km) -> Math.ceil rounds excessKm to 1
      const justOverEst = calculatePriceEstimate(spec.serviceType, spec.baseKm + 0.1);
      expect(justOverEst!.excessKm).toBe(1);
      expect(justOverEst!.estimatedPriceVnd).toBe(
        spec.basePriceVnd + spec.extraPerKmVnd
      );

      // 5. Multi-km over baseKm
      const overEst = calculatePriceEstimate(spec.serviceType, spec.sampleOverKm);
      expect(overEst!.estimatedPriceVnd).toBe(spec.sampleOverPrice);
      expect(overEst!.formattedKm).toBe(formatEstimatedKm(spec.sampleOverKm));
      expect(overEst!.formattedPrice).toBe(
        `~${formatVndAmount(spec.sampleOverPrice)}`
      );
    });
  }

  it("normalizes -0 km to 0 and returns basePriceVnd", () => {
    const est = calculatePriceEstimate("Lái hộ nội thành", -0);
    expect(est).not.toBeNull();
    expect(Object.is(est!.estimatedKm, 0)).toBe(true);
    expect(Object.is(est!.roundedKm, 0)).toBe(true);
    expect(est!.estimatedPriceVnd).toBe(199_000);
  });

  it("returns null for invalid service types or invalid distances", () => {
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
      expect(calculatePriceEstimate("Lái hộ nội thành", km as number)).toBeNull();
    }
  });
});
