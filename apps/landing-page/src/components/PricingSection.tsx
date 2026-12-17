import { PRICING_DISCLAIMER, PRICING_TIERS, type BookingServiceOption } from "../data/pricing";

export interface PricingSectionProps {
  onSelectService?: (serviceType: BookingServiceOption) => void;
}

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

        <div className="pricing-table-wrap" data-reveal="">
          <table className="pricing-table">
            <thead>
              <tr>
                <th scope="col" className="pricing-col-service">Dịch vụ</th>
                <th scope="col" className="pricing-col-scope">Phạm vi &amp; Quyền lợi</th>
                <th scope="col" className="pricing-col-price">Giá tham khảo</th>
                <th scope="col" className="pricing-col-action">Đặt chuyến</th>
              </tr>
            </thead>
            <tbody>
              {PRICING_TIERS.map((tier) => (
                <tr
                  key={tier.id}
                  className="pricing-row"
                  data-featured={tier.featured ? "true" : undefined}
                >
                  <th scope="row" className="pricing-cell-service">
                    <span className="pricing-service-header">
                      <span className="pricing-service-name">{tier.name}</span>
                      {tier.featured && tier.badge && (
                        <span className="pricing-badge">{tier.badge}</span>
                      )}
                    </span>
                    <span className="pricing-mobile-scope">{tier.scopeNote}</span>
                  </th>
                  <td className="pricing-col-scope">{tier.scopeNote}</td>
                  <td className="pricing-cell-price">
                    <span className="pricing-price-stack">
                      <span className="pricing-prefix">{tier.pricePrefix}</span>{" "}
                      <strong className="pricing-amount">{tier.priceAmount}</strong>{" "}
                      <span className="pricing-unit">{tier.priceUnit}</span>
                    </span>
                  </td>
                  <td className="pricing-cell-action">
                    <a
                      href="#booking"
                      className={tier.featured ? "button button-primary pricing-cta" : "button button-outline pricing-cta"}
                      aria-label={`${tier.ctaLabel} — ${tier.name}`}
                      onClick={() => onSelectService?.(tier.bookingServiceType)}
                    >
                      <span className="pricing-cta-desktop">{tier.ctaLabel}</span>
                      <span className="pricing-cta-mobile" aria-hidden="true">{tier.mobileCtaLabel}</span>
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="pricing-disclaimer">{PRICING_DISCLAIMER}</p>
      </div>
    </section>
  );
}
