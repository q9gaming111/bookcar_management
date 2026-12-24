import {
  ArrowRight,
  Calendar,
  ClipboardCheck,
  Clock3,
  Route,
  ShieldCheck,
  Wine,
} from "lucide-react";
import {
  PRICING_DISCLAIMER,
  PRICING_TIERS,
  type BookingServiceOption,
  type PricingTierIcon,
} from "../data/pricing";

export interface PricingSectionProps {
  onSelectService?: (serviceType: BookingServiceOption) => void;
}

const ICON_MAP: Record<PricingTierIcon, typeof Wine> = {
  wine: Wine,
  inspection: ClipboardCheck,
  clock: Clock3,
  calendar: Calendar,
  route: Route,
  shield: ShieldCheck,
};

export function PricingSection({ onSelectService }: PricingSectionProps) {
  return (
    <section id="pricing" className="section pricing-section" aria-labelledby="pricing-title">
      <div className="container-shell">
        <div className="section-heading pricing-heading" data-reveal="rise">
          <p className="section-label">
            <span aria-hidden="true" /> Bảng giá tham khảo
          </p>
          <h2 id="pricing-title">Bảng giá dịch vụ lái xe hộ</h2>
          <p className="section-subtitle">
            Mức giá mẫu minh bạch theo từng nhu cầu di chuyển — báo giá rõ ràng trước chuyến đi, không phát sinh phụ phí ẩn.
          </p>
        </div>

        <ul className="pricing-grid" data-reveal="stagger">
          {PRICING_TIERS.map((tier) => {
            const Icon = ICON_MAP[tier.icon];
            return (
              <li
                key={tier.id}
                className="pricing-card"
                data-featured={tier.featured ? "true" : undefined}
              >
                <span className="pricing-card-icon" aria-hidden="true">
                  <Icon size={24} strokeWidth={2} />
                </span>
                <div className="pricing-card-body">
                  <h3 className="pricing-card-title">{tier.name}</h3>
                  <p className="pricing-card-desc">{tier.description}</p>
                </div>
                <div className="pricing-card-footer">
                  <span className="pricing-card-price">{tier.priceLabel}</span>
                  <a
                    href="#booking"
                    className="pricing-card-cta"
                    aria-label={`${tier.ctaLabel} — ${tier.name}`}
                    onClick={() => onSelectService?.(tier.bookingServiceType)}
                  >
                    <span>{tier.ctaLabel}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </a>
                </div>
              </li>
            );
          })}
        </ul>

        <p className="pricing-disclaimer">{PRICING_DISCLAIMER}</p>
      </div>
    </section>
  );
}
