import { Clock3, MapPin, Phone } from "lucide-react";
import { contact } from "../config/contact";
import { FacebookIcon, TikTokIcon, ZaloIcon } from "./SocialIcons";

const phoneContacts = [
  { number: contact.hotline, zaloUrl: contact.zaloUrl },
  { number: contact.secondaryHotline, zaloUrl: contact.secondaryZaloUrl },
].filter(({ number }, index, numbers) =>
  index === numbers.findIndex((entry) => entry.number.replace(/\D/g, "") === number.replace(/\D/g, "")),
);

export function ContactSection() {
  return (
    <section id="contact" aria-labelledby="contact-title" className="section contact-section">
      <div className="container-shell">
        <div className="contact-card">
          <div className="contact-intro">
            <p className="section-label"><span aria-hidden="true" />Liên hệ</p>
            <h2 id="contact-title">Cần hỗ trợ? <span>Chúng tôi luôn sẵn sàng</span></h2>
            <p className="contact-description">
              Gọi hoặc nhắn Zalo, đội ngũ hỗ trợ sẽ giải đáp mọi thắc mắc và điều phối tài xế ngay.
            </p>
            <ul className="contact-facts">
              <li><MapPin size={18} aria-hidden="true" />TP. Hồ Chí Minh</li>
              <li><Clock3 size={18} aria-hidden="true" />24/7, kể cả đêm khuya và ngày lễ</li>
            </ul>
          </div>

          <div className="contact-panel">
            <ul className="contact-lines">
              {phoneContacts.map(({ number, zaloUrl }, index) => (
                <li key={number}>
                  <p className="contact-line-label">Hotline {index + 1}</p>
                  <p className="contact-line-number">{number}</p>
                  <div className="contact-line-actions">
                    <a className="button button-primary" href={`tel:${number.replace(/[^+\d]/g, "")}`} aria-label={`Gọi ${number}`}>
                      <Phone size={17} aria-hidden="true" />
                      Gọi
                    </a>
                    <a className="button button-outline" href={zaloUrl} target="_blank" rel="noopener noreferrer" aria-label={`Zalo ${number}`}>
                      <span className="contact-social-icon contact-zalo-icon"><ZaloIcon /></span>
                      Zalo
                    </a>
                  </div>
                </li>
              ))}
            </ul>
            <div className="contact-socials">
              <a href={contact.facebookUrl} target="_blank" rel="noopener noreferrer">
                <span className="contact-social-icon"><FacebookIcon /></span>
                Facebook
              </a>
              <a href={contact.tiktokUrl} target="_blank" rel="noopener noreferrer">
                <span className="contact-social-icon"><TikTokIcon /></span>
                TikTok
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
