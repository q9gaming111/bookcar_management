import { ArrowUp, Clock3, MapPin, Phone, ShieldCheck } from "lucide-react";
import { contact } from "../config/contact";
import { Brand } from "./Brand";
import { FacebookIcon, TikTokIcon, ZaloIcon } from "./SocialIcons";

const navigation = [
  { href: "#pricing", label: "Bảng giá" },
  { href: "#booking", label: "Đặt xe" },
  { href: "#contact", label: "Liên hệ" },
  { href: "#why-us", label: "Cam kết" },
  { href: "#faq", label: "Câu hỏi" },
];

const hotlines = [contact.hotline, contact.secondaryHotline]
  .map((number) => ({ number, dial: number.replace(/[^+\d]/g, "") }))
  .filter(({ dial }, index, numbers) => numbers.findIndex((entry) => entry.dial === dial) === index);

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container-shell">
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <Brand loading="lazy" />
            <p className="site-footer-description">Dịch vụ đặt tài xế lái xe hộ 24/7 — XẾ AN TOÀN · Trọn Chuyến Đi - Trọn An Tâm.</p>
            <p className="site-footer-area">
              <MapPin size={18} aria-hidden="true" />
              <span>Phục vụ TP. Hồ Chí Minh 24/7</span>
            </p>
            <div className="site-footer-socials">
              <a href="#contact" aria-label="Zalo – Chọn số liên hệ Xeho247"><ZaloIcon /></a>
              <a href={contact.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="Facebook Xeho247"><FacebookIcon /></a>
              <a href={contact.tiktokUrl} target="_blank" rel="noopener noreferrer" aria-label="TikTok Xeho247"><TikTokIcon /></a>
            </div>
          </div>

          <nav className="site-footer-nav" aria-label="Điều hướng cuối trang">
            <h2>Khám phá</h2>
            <ul>
              {navigation.map(({ href, label }) => (
                <li key={href}><a href={href}>{label}</a></li>
              ))}
            </ul>
          </nav>

          <div className="site-footer-meta">
            <h2>Hỗ trợ 24/7</h2>
            <ul>
              <li>
                <Phone size={18} aria-hidden="true" />
                <div className="site-footer-hotlines">
                  <span>Hotline</span>
                  {hotlines.map(({ number, dial }) => (
                    <a key={dial} href={`tel:${dial}`} aria-label={`Gọi ${number}`}>{number}</a>
                  ))}
                </div>
              </li>
              <li><Clock3 size={18} aria-hidden="true" /><span>Hoạt động 24/7, kể cả đêm khuya &amp; ngày lễ</span></li>
              <li><ShieldCheck size={18} aria-hidden="true" /><span>Điều phối nhanh 15–20 phút tại nội thành</span></li>
            </ul>
          </div>
        </div>

        <div className="site-footer-bottom">
          <p>© {new Date().getFullYear()} Xeho247</p>
          <a href="#hero">Về đầu trang <ArrowUp size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </footer>
  );
}
