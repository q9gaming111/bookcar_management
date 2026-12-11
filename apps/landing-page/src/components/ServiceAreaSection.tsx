import { CheckCircle2, MapPin } from "lucide-react";
import { serviceAreaGroups } from "../data/service-areas";

export function ServiceAreaSection() {
  return (
    <section id="service-areas" aria-labelledby="service-areas-title" className="section service-areas">
      <div className="container-shell">
        <div className="section-heading" data-reveal="from-start">
          <p className="section-label">
            <span aria-hidden="true" /> Khu vực phục vụ
          </p>
          <h2 id="service-areas-title">Phủ sóng toàn TP.HCM &amp; các tỉnh lân cận</h2>
          <p className="section-subtitle">
            Mạng lưới tài xế lái xe hộ thường trực 24/7 tại các quận trung tâm, sân bay Tân Sơn Nhất và các tuyến đi tỉnh.
          </p>
        </div>

        <ul className="service-area-grid" data-reveal="stagger">
          {serviceAreaGroups.map((group) => (
            <li className="service-area-card" key={group.title}>
              <div className="service-area-header">
                <span className="feature-icon" aria-hidden="true">
                  <MapPin size={21} />
                </span>
                <div>
                  <h3>{group.title}</h3>
                  <p className="service-area-eta">{group.eta}</p>
                </div>
              </div>
              <p className="service-area-desc">{group.description}</p>
              <ul className="service-area-list">
                {group.places.map((place) => (
                  <li key={place}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{place}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
