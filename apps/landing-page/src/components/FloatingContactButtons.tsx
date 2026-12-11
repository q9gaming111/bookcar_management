import { contact } from "../config/contact";
import { FacebookIcon, TikTokIcon, ZaloIcon } from "./SocialIcons";

export function FloatingContactButtons() {
  return (
    <nav className="floating-contacts fixed z-50" aria-label="Liên hệ nhanh">
      <a className="floating-button floating-zalo" href="#contact" aria-label="Zalo – Chọn số liên hệ Xeho247">
        <ZaloIcon />
      </a>
      <a className="floating-button floating-facebook" href={contact.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="Facebook – Liên hệ Xeho247">
        <FacebookIcon />
      </a>
      <a className="floating-button floating-tiktok" href={contact.tiktokUrl} target="_blank" rel="noopener noreferrer" aria-label="TikTok – Xeho247">
        <TikTokIcon />
      </a>
    </nav>
  );
}
