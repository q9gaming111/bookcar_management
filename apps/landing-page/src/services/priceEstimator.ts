import {
  DISTANCE_PRICING_RULES,
  ESTIMATE_DISCLAIMER,
  type ServiceDistancePricingRule
} from "../config/distance-pricing";
import type { BookingServiceOption } from "../data/pricing";

export interface PriceEstimate {
  serviceType: BookingServiceOption;
  estimatedKm: number;
  roundedKm: number;
  baseKm: number;
  excessKm: number;
  basePriceVnd: number;
  extraPerKmVnd: number;
  estimatedPriceVnd: number;
  formattedKm: string;
  formattedPrice: string;
  disclaimer: string;
  note?: string;
}

export function getDistancePricingRule(
  serviceType: string
): ServiceDistancePricingRule | null {
  if (typeof serviceType !== "string") return null;
  if (!Object.prototype.hasOwnProperty.call(DISTANCE_PRICING_RULES, serviceType)) {
    return null;
  }
  return DISTANCE_PRICING_RULES[serviceType as BookingServiceOption] ?? null;
}

export function formatVndAmount(amountVnd: number): string {
  const rounded = Math.round(amountVnd);
  const formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${formatted}đ`;
}

export function formatEstimatedKm(km: number): string {
  const rounded = Math.round(km * 10) / 10;
  const normalized = rounded === 0 ? 0 : rounded;
  return `~${normalized.toFixed(1)} km`;
}

export function calculatePriceEstimate(
  serviceType: string,
  estimatedKm: number
): PriceEstimate | null {
  const rule = getDistancePricingRule(serviceType);
  if (!rule) return null;

  if (
    typeof estimatedKm !== "number" ||
    !Number.isFinite(estimatedKm) ||
    estimatedKm < 0
  ) {
    return null;
  }

  const normalizedKm = estimatedKm === 0 ? 0 : estimatedKm;
  const excessKm = Math.max(0, Math.ceil(normalizedKm - rule.baseKm));
  const estimatedPriceVnd = rule.basePriceVnd + excessKm * rule.extraPerKmVnd;
  const roundedKmRaw = Math.round(normalizedKm * 10) / 10;
  const roundedKm = roundedKmRaw === 0 ? 0 : roundedKmRaw;

  const estimate: PriceEstimate = {
    serviceType: rule.serviceType,
    estimatedKm: normalizedKm,
    roundedKm,
    baseKm: rule.baseKm,
    excessKm,
    basePriceVnd: rule.basePriceVnd,
    extraPerKmVnd: rule.extraPerKmVnd,
    estimatedPriceVnd,
    formattedKm: formatEstimatedKm(normalizedKm),
    formattedPrice: `~${formatVndAmount(estimatedPriceVnd)}`,
    disclaimer: ESTIMATE_DISCLAIMER
  };

  if (rule.note) {
    estimate.note = rule.note;
  }

  return estimate;
}
