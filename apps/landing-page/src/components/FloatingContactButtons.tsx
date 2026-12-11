import { contact } from "../config/contact";
import { FacebookIcon, ZaloIcon } from "./SocialIcons";

const chatChannels = [
  { name: "Zalo", href: contact.zaloUrl, Icon: ZaloIcon, className: "floating-zalo" },
  { name: "Facebook", href: contact.facebookUrl, Icon: FacebookIcon, className: "floating-facebook" },
];

export function FloatingContactButtons() {
  return (
    <nav className="floating-contacts fixed z-50" aria-label="Liên hệ nhanh">
      {chatChannels.map(({ name, href, Icon, className }) => (
        <a
          key={name}
          href={href || "#contact"}
          className={`floating-button ${className}`}
          target={href ? "_blank" : undefined}
          rel={href ? "noopener noreferrer" : undefined}
          aria-label={href ? `${name} – Liên hệ Xeho247` : `${name} – Xem thông tin liên hệ Xeho247`}
        >
          <Icon />
        </a>
      ))}
    </nav>
  );
}
