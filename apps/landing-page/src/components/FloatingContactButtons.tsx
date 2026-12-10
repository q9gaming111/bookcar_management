import { contact } from "../config/contact";
import { FacebookIcon, ZaloIcon } from "./SocialIcons";

const chatChannels = [
  { name: "Zalo", tooltip: "Chat Zalo", href: contact.zaloUrl, Icon: ZaloIcon, className: "floating-zalo" },
  { name: "Facebook", tooltip: "Inbox Facebook", href: contact.facebookUrl, Icon: FacebookIcon, className: "floating-facebook" },
].filter((channel) => Boolean(channel.href));

export function FloatingContactButtons() {
  if (chatChannels.length === 0) return null;

  return (
    <div className="floating-contacts fixed bottom-5 right-5 z-50 flex flex-col gap-3">
      {chatChannels.map(({ name, tooltip, href, Icon, className }) => (
        <a
          key={name}
          href={href}
          className={`floating-button grid size-14 place-items-center rounded-full ${className}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Liên hệ Xeho247 qua ${name}`}
        >
          <span className="size-8"><Icon /></span>
          <span aria-hidden="true" className="floating-tooltip">{tooltip}</span>
        </a>
      ))}
    </div>
  );
}
