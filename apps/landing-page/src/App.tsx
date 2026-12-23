import {
  Camera, CarFront, ClipboardCheck, Clock3, IdCard,
  Menu, Phone, ShieldCheck, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BookingSection } from "./components/BookingSection";
import { Brand } from "./components/Brand";
import { ContactSection } from "./components/ContactSection";
import { FaqSection } from "./components/FaqSection";
import { FloatingContactButtons } from "./components/FloatingContactButtons";
import { PricingSection } from "./components/PricingSection";
import { SiteFooter } from "./components/SiteFooter";
import { FacebookIcon, TikTokIcon, ZaloIcon } from "./components/SocialIcons";
import { contact } from "./config/contact";
import type { BookingServiceOption } from "./data/pricing";

export interface SelectedServiceRequest {
  serviceType: BookingServiceOption;
  requestId: number;
}

export function createSelectedServiceRequest(
  previous: SelectedServiceRequest | null,
  serviceType: BookingServiceOption,
): SelectedServiceRequest {
  return {
    serviceType,
    requestId: (previous?.requestId ?? 0) + 1,
  };
}

const navigation = [
  { href: "#pricing", label: "Bảng giá" },
  { href: "#contact", label: "Liên hệ" },
  { href: "#faq", label: "Câu hỏi" },
];

const trustSignals = [
  { Icon: Clock3, title: "Phục vụ 24/7", detail: "Cả ngày lẫn đêm" },
  { Icon: IdCard, title: "Tài xế chuẩn GPLX B1–D", detail: "Điều phối theo từng loại xe" },
  { Icon: Camera, title: "Kiểm tra bàn giao xe 4 góc", detail: "Có ảnh ghi nhận tình trạng xe" },
  { Icon: ShieldCheck, title: "Trách nhiệm", detail: "An toàn tuyệt đối" },
];

const commitments = [
  { Icon: ShieldCheck, title: "GPLX được xác minh", detail: "Kiểm tra giấy phép lái xe hạng B1, B2, C và D trước khi phân công." },
  { Icon: CarFront, title: "Thành thạo xe 4–16 chỗ", detail: "Tài xế thành thạo cả xe số tự động (AT) và xe số sàn (MT)." },
  { Icon: ClipboardCheck, title: "Bàn giao có biên bản", detail: "Ghi nhận tình trạng xe khi nhận và trả, kèm ảnh để đối chiếu." },
  { Icon: Clock3, title: "Điều phối nhanh 24/7", detail: "Có mặt 15–20 phút tại nội thành TP. Hồ Chí Minh, báo giờ đón và báo giá rõ ràng trước chuyến đi, không có phụ phí ẩn." },
];

const phoneContacts = [
  { number: contact.hotline, zaloUrl: contact.zaloUrl },
  { number: contact.secondaryHotline, zaloUrl: contact.secondaryZaloUrl },
];

const hotlineHref = `tel:${contact.hotline.replace(/[^+\d]/g, "")}`;

function Navbar() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsidePress(event: PointerEvent) {
      const target = event.target as Node;
      if (menu.current?.contains(target) || toggle.current?.contains(target)) return;
      setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <header className="site-header">
      <div className="container-shell nav-shell">
        <Brand loading="eager" />
        <div className="header-spotlight">
          <a
            href={hotlineHref}
            className="header-hotline"
            aria-label={`Gọi ngay hotline ${contact.hotline}`}
          >
            <span className="header-hotline-dot" aria-hidden="true" />
            <Phone size={17} aria-hidden="true" />
            <span className="header-hotline-text">
              <span className="header-hotline-label">Hotline 24/7</span>
              <strong>{contact.hotline}</strong>
            </span>
          </a>
          <a href="#booking" className="header-booking-cta">
            <CarFront size={16} aria-hidden="true" />
            <span>Đặt tài xế ngay</span>
          </a>
        </div>
        <div className="nav-right">
          <nav ref={menu} id="primary-menu" aria-label="Điều hướng chính" className={open ? "nav-menu is-open" : "nav-menu"}>
            {navigation.map(({ href, label }) => (
              <a href={href} key={href} onClick={() => setOpen(false)}>{label}</a>
            ))}
            <a
              href="#booking"
              className="button button-primary nav-booking-compact"
              onClick={() => setOpen(false)}
            >
              <CarFront size={16} aria-hidden="true" />
              <span>Đặt tài xế ngay</span>
            </a>
          </nav>
          <button
            className="nav-toggle"
            type="button"
            ref={toggle}
            aria-expanded={open}
            aria-controls="primary-menu"
            aria-label={open ? "Đóng menu" : "Mở menu"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}

function HeroContactActions() {
  return (
    <div className="hero-actions">
      <div className="hero-phone-grid">
        {phoneContacts.map(({ number, zaloUrl }, index) => (
          <a
            key={number}
            className="hero-phone-cta"
            href={zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Nhắn Zalo ${number}`}
          >
            <span className="hero-phone-icon" aria-hidden="true"><ZaloIcon /></span>
            <span className="hero-phone-meta">
              <span className="hero-phone-tag">
                {index === 0 ? "Zalo điều phối 1 · 24/7" : "Zalo điều phối 2 · 24/7"}
              </span>
              <strong className="hero-phone-number">{number}</strong>
            </span>
          </a>
        ))}
      </div>
      <div className="hero-social-row">
        <span className="hero-social-caption">Kênh khác:</span>
        <a className="button button-outline hero-social-pill" href={contact.facebookUrl} target="_blank" rel="noopener noreferrer">
          <span className="size-4"><FacebookIcon /></span>
          Facebook
        </a>
        <a className="button button-outline hero-social-pill" href={contact.tiktokUrl} target="_blank" rel="noopener noreferrer">
          <span className="size-4"><TikTokIcon /></span>
          TikTok
        </a>
      </div>
    </div>
  );
}

export function App() {
  const page = useRef<HTMLDivElement>(null);
  const [selectedService, setSelectedService] = useState<SelectedServiceRequest | null>(null);

  function handleSelectService(serviceType: BookingServiceOption) {
    setSelectedService((previous) => createSelectedServiceRequest(previous, serviceType));
  }

  useEffect(() => {
    const initialTarget = document.getElementById(window.location.hash.slice(1));
    initialTarget?.scrollIntoView({ behavior: "instant" });

    const root = page.current;
    if (!root || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        target.setAttribute("data-revealed", "");
        observer.unobserve(target);
      });
    }, { rootMargin: "0px 0px 8px 0px" });

    root.querySelectorAll("[data-reveal]").forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={page}>
      <a className="skip-link" href="#main">Chuyển tới nội dung chính</a>
      <Navbar />
      <main id="main" tabIndex={-1}>
        <section id="hero" aria-labelledby="hero-title" className="hero">
          <div className="container-shell">
            <div className="hero-grid">
              <div className="hero-copy">
                <h1 id="hero-title">
                  Dịch vụ lái xe hộ TP. Hồ Chí Minh<br />
                  <span>Trọn Chuyến Đi, Trọn An Tâm</span>
                </h1>
                <HeroContactActions />
              </div>
              <div className="hero-media">
                <picture>
                  <source srcSet="/images/top_banner.webp" type="image/webp" />
                  <img
                    src="/images/top_banner.jpg"
                    width="960"
                    height="960"
                    alt="Tài xế lái xe hộ Xeho247 mặc đồng phục đen đứng trước ô tô sẵn sàng đón khách tại TP. Hồ Chí Minh"
                    loading="eager"
                    fetchPriority="high"
                    decoding="sync"
                  />
                </picture>
              </div>
            </div>
            <ul className="trust-strip" data-reveal="rise">
              {trustSignals.map(({ Icon, title, detail }) => (
                <li key={title}>
                  <span className="trust-icon"><Icon size={22} aria-hidden="true" /></span>
                  <div><strong>{title}</strong><p>{detail}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <PricingSection onSelectService={handleSelectService} />
        <BookingSection selectedService={selectedService} />
        <ContactSection />

        <section id="why-us" aria-labelledby="why-title" className="section why-us">
          <div className="container-shell">
            <div className="section-heading" data-reveal="rise">
              <p className="section-label"><span aria-hidden="true" /> Cam kết</p>
              <h2 id="why-title">Vì sao chọn Xeho247?</h2>
            </div>
            <ul className="commitment-list" data-reveal="stagger">
              {commitments.map(({ Icon, title, detail }) => (
                <li key={title}>
                  <span className="feature-icon"><Icon size={22} aria-hidden="true" /></span>
                  <h3>{title}</h3><p>{detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <FaqSection />
      </main>
      <SiteFooter />
      <FloatingContactButtons />
    </div>
  );
}
