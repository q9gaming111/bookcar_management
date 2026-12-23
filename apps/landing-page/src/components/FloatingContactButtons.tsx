import { useEffect, useState } from "react";
import { contact } from "../config/contact";
import { FacebookIcon, TikTokIcon, ZaloIcon } from "./SocialIcons";

// Areas that already offer their own contact/booking buttons
const COVERED_AREAS = ".hero-actions, #pricing, #booking, #contact";

export function FloatingContactButtons() {
  // Starts covered because the page opens on the hero; only small screens hide the buttons (see styles.css)
  const [covered, setCovered] = useState(true);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) {
      setCovered(false);
      return;
    }
    const visible = new Set<Element>();
    // Only the lower part of the viewport matters: that is where the buttons float
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) visible.add(target);
        else visible.delete(target);
      });
      setCovered(visible.size > 0);
    }, { rootMargin: "-40% 0px 0px 0px" });

    document.querySelectorAll(COVERED_AREAS).forEach((area) => observer.observe(area));
    return () => observer.disconnect();
  }, []);

  return (
    <nav className="floating-contacts fixed z-50" data-covered={covered || undefined} aria-label="Liên hệ nhanh">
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
