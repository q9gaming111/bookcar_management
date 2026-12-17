import {
  Camera, CarFront, ClipboardCheck, Clock3, IdCard, KeyRound,
  Menu, MoonStar, Phone, Route, ShieldCheck, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BookingSection } from "./components/BookingSection";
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
  { href: "#services", label: "Dịch vụ" },
  { href: "#faq", label: "Câu hỏi" },
];

const trustSignals = [
  { Icon: Clock3, title: "Phục vụ 24/7", detail: "Cả ngày lẫn đêm" },
  { Icon: IdCard, title: "Tài xế chuẩn GPLX B1–D", detail: "Điều phối theo từng loại xe" },
  { Icon: Camera, title: "Kiểm tra bàn giao xe 4 góc", detail: "Có ảnh ghi nhận tình trạng xe" },
];

const services = [
  { Icon: MoonStar, title: "Lái hộ sau tiệc", detail: "Sau khi dùng rượu bia, tài xế đưa bạn và xe về nhà an toàn." },
  { Icon: CarFront, title: "Lái hộ nội thành", detail: "Đưa đón đi làm, gặp đối tác hoặc ra sân bay bằng chính xe của bạn." },
  { Icon: Route, title: "Lái hộ đi tỉnh", detail: "Tài xế cho chuyến đường dài, du lịch gia đình hay công tác liên tỉnh." },
  { Icon: KeyRound, title: "Giao nhận xe hộ", detail: "Nhận và giao xe tận nơi khi bạn cần bảo dưỡng, đăng kiểm hoặc rửa xe." },
];

const commitments = [
  { Icon: ShieldCheck, title: "GPLX được xác minh", detail: "Kiểm tra giấy phép lái xe hạng B1, B2, C và D trước khi phân công." },
  { Icon: CarFront, title: "Thành thạo xe 4–16 chỗ", detail: "Tài xế thành thạo cả xe số tự động (AT) và xe số sàn (MT)." },
  { Icon: ClipboardCheck, title: "Bàn giao có biên bản", detail: "Ghi nhận tình trạng xe khi nhận và trả, kèm ảnh để đối chiếu." },
  { Icon: Clock3, title: "Điều phối nhanh 24/7", detail: "Có mặt 15–20 phút tại các đô thị lớn, báo giờ đón và báo giá rõ ràng trước chuyến đi, không có phụ phí ẩn." },
];

const phoneContacts = [
  { number: contact.hotline, zaloUrl: contact.zaloUrl },
  { number: contact.secondaryHotline, zaloUrl: contact.secondaryZaloUrl },
];

const secondaryHotlineHref = `tel:${contact.secondaryHotline.replace(/[^+\d]/g, "")}`;

function Brand() {
  return (
    <a className="brand" href="#hero" aria-label="Xeho247 – Về đầu trang">
      <picture>
        <source srcSet="/images/logo-96.webp" type="image/webp" />
        <img
          className="brand-logo"
          src="/images/logo-96.png"
          width="48"
          height="48"
          alt="Logo Xeho247"
          loading="eager"
          decoding="async"
        />
      </picture>
      <span>Xeho<span className="brand-number">247</span></span>
    </a>
  );
}

function Navbar() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="container-shell nav-shell">
        <Brand />
        <div className="header-spotlight">
          <a
            href={secondaryHotlineHref}
            className="header-hotline"
            aria-label={`Gọi ngay hotline ${contact.secondaryHotline}`}
          >
            <span className="header-hotline-dot" aria-hidden="true" />
            <Phone size={17} aria-hidden="true" />
            <span className="header-hotline-text">
              <span className="header-hotline-label">Hotline 24/7</span>
              <strong>{contact.secondaryHotline}</strong>
            </span>
          </a>
          <a href="#booking" className="header-booking-cta">
            <CarFront size={16} aria-hidden="true" />
            <span>Đặt tài xế ngay</span>
          </a>
        </div>
        <div className="nav-right">
          <nav id="primary-menu" aria-label="Điều hướng chính" className={open ? "nav-menu is-open" : "nav-menu"}>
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
                <p className="section-label"><span aria-hidden="true" /> Xeho247 · Phục vụ 24/7 trên toàn quốc</p>
                <h1 id="hero-title">
                  Dịch vụ lái xe hộ toàn quốc 24/7<br />
                  <span>Xế An Toàn — Trọn Chuyến Đi, Trọn An Tâm</span>
                </h1>
                <p className="hero-description">Thuê tài xế lái chính xe của bạn (4–16 chỗ số tự động AT &amp; số sàn MT) sau buổi tiệc, đi công tác, ra sân bay hoặc đi tỉnh trên toàn quốc — điều phối nhanh 24/7, có mặt sau 15–20 phút tại các đô thị lớn.</p>
                <HeroContactActions />
              </div>
              <div className="hero-media">
                <picture>
                  <source srcSet="/images/top_banner.webp" type="image/webp" />
                  <img
                    src="/images/top_banner.jpg"
                    width="960"
                    height="960"
                    alt="Tài xế lái xe hộ Xeho247 mặc đồng phục đen đứng trước ô tô sẵn sàng đón khách trên toàn quốc"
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

        <section id="services" aria-labelledby="services-title" className="section services">
          <div className="container-shell">
            <div className="section-heading" data-reveal="from-start">
              <p className="section-label"><span aria-hidden="true" /> Dịch vụ</p>
              <h2 id="services-title">Các gói dịch vụ lái xe hộ</h2>
            </div>
            <div className="services-grid">
              <picture className="service-media-wrap" data-reveal="wipe">
                <source srcSet="/images/service-after-party.webp" type="image/webp" />
                <img
                  className="section-image service-image object-cover"
                  src="/images/service-after-party.jpg"
                  width="960"
                  height="720"
                  alt="Tài xế lái xe hộ đưa khách ngồi ghế sau về nhà an toàn trên đường phố buổi tối"
                  loading="lazy"
                  decoding="async"
                />
              </picture>
              <ul className="service-list" data-reveal="stagger">
                {services.map(({ Icon, title, detail }) => (
                  <li className="service-card" key={title}>
                    <span className="feature-icon"><Icon size={22} aria-hidden="true" /></span>
                    <h3>{title}</h3>
                    <p>{detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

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
