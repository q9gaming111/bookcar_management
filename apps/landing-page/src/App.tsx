import {
  ArrowUp, Camera, CarFront, ClipboardCheck, Clock3, IdCard, KeyRound, MapPin,
  Menu, MoonStar, Phone, Route, ShieldCheck, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FloatingContactButtons } from "./components/FloatingContactButtons";
import { ReviewSlider } from "./components/ReviewSlider";
import { FacebookIcon, ZaloIcon } from "./components/SocialIcons";
import { contact } from "./config/contact";

const navigation = [
  { href: "#services", label: "Dịch vụ" },
  { href: "#process", label: "Quy trình" },
  { href: "#why-us", label: "Cam kết" },
  { href: "#reviews", label: "Đánh giá" },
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

const steps = [
  { title: "Gửi thông tin chuyến đi", detail: "Nhắn qua Zalo hoặc Facebook, cho biết điểm đón, điểm đến và xe số tự động (AT) hay số sàn (MT)." },
  { title: "Điều phối tài xế phù hợp", detail: "Xeho247 xác nhận chuyến đi và điều tài xế có hạng bằng B1, B2, C hoặc D phù hợp với xe." },
  { title: "Kiểm tra xe trước khi đi", detail: "Tài xế cùng bạn kiểm tra ngoại thất, ghi nhận tình trạng và chụp ảnh đủ 4 góc xe." },
  { title: "Đưa bạn về và bàn giao xe", detail: "Tài xế đưa bạn về nhà an toàn, kiểm tra lại xe cùng bạn và bàn giao chìa khóa." },
];

const commitments = [
  { Icon: ShieldCheck, title: "GPLX được xác minh", detail: "Kiểm tra giấy phép lái xe hạng B1, B2, C và D trước khi phân công." },
  { Icon: CarFront, title: "Thành thạo xe 4–16 chỗ", detail: "Tài xế thành thạo cả xe số tự động (AT) và xe số sàn (MT)." },
  { Icon: ClipboardCheck, title: "Bàn giao có biên bản", detail: "Ghi nhận tình trạng xe khi nhận và trả, kèm ảnh để đối chiếu." },
  { Icon: Clock3, title: "Có mặt trong 15–20 phút", detail: "Phục vụ 24/7, báo giá trước chuyến đi, không có phụ phí ẩn." },
];

function Brand() {
  return (
    <a className="brand" href="#hero" aria-label="Xeho247 – Về đầu trang">
      <img src="/favicon.svg" width="40" height="40" alt="" />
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
        <nav id="primary-menu" aria-label="Điều hướng chính" className={open ? "nav-menu is-open" : "nav-menu"}>
          {navigation.map(({ href, label }) => (
            <a href={href} key={href} onClick={() => setOpen(false)}>{label}</a>
          ))}
          <a href="#contact" className="button button-lime" onClick={() => setOpen(false)}>Đặt tài xế ngay</a>
        </nav>
      </div>
    </header>
  );
}

function SocialLinks({ showUnavailableFacebook = false }: { showUnavailableFacebook?: boolean }) {
  return (
    <>
      {contact.zaloUrl ? (
        <a className="button button-lime" href={contact.zaloUrl} target="_blank" rel="noopener noreferrer">
          <span className="size-6"><ZaloIcon /></span>
          Đặt qua Zalo
        </a>
      ) : null}
      {contact.facebookUrl ? (
        <a className="button button-outline" href={contact.facebookUrl} target="_blank" rel="noopener noreferrer">
          <span className="size-5"><FacebookIcon /></span>
          Nhắn Facebook
        </a>
      ) : showUnavailableFacebook ? (
        <button className="button button-outline" type="button" disabled>
          <span className="size-5"><FacebookIcon /></span>
          Nhắn Facebook
        </button>
      ) : null}
    </>
  );
}

export function App() {
  const page = useRef<HTMLDivElement>(null);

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
                <p className="section-label"><span /> Dịch vụ lái xe hộ 24/7</p>
                <h1 id="hero-title"><span>Bạn tận hưởng <br className="hero-break" />trọn vẹn.</span><em>Xeho247 lái xe đưa bạn về nhà an toàn.</em></h1>
                <p className="hero-description">Đặt tài xế lái chính xe của bạn sau buổi tiệc, khi đi công tác hoặc bất cứ lúc nào bạn cần người cầm lái.</p>
                <div className="flex flex-wrap gap-3"><SocialLinks /></div>
              </div>
              <div className="hero-media">
                <img src="/images/hero-driver.jpg" width="1344" height="756" className="object-cover" alt="Tài xế mở cửa ô tô đón khách trước nhà hàng vào buổi tối" loading="eager" fetchPriority="high" />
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

        <section id="services" aria-labelledby="services-title" className="section services">
          <div className="container-shell">
            <div className="section-heading" data-reveal="from-start">
              <p className="section-label"><span /> Dịch vụ</p>
              <h2 id="services-title">Các gói dịch vụ lái xe hộ</h2>
            </div>
            <div className="services-grid">
              <img className="section-image service-image object-cover" data-reveal="wipe" src="/images/service-after-party.jpg" width="1152" height="864" alt="Tài xế lái ô tô đưa khách ngồi ghế sau về nhà trên đường phố buổi tối" loading="lazy" />
              <ul className="service-list" data-reveal="stagger">
                {services.map(({ Icon, title, detail }) => (
                  <li className="service-card" key={title}>
                    <span className="light-icon"><Icon size={22} aria-hidden="true" /></span>
                    <h3>{title}</h3>
                    <p>{detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="process" aria-labelledby="process-title" className="section process">
          <div className="container-shell process-grid">
            <div>
              <div className="section-heading" data-reveal="from-start">
                <p className="section-label"><span /> Quy trình</p>
                <h2 id="process-title">Đặt tài xế và bàn giao xe</h2>
              </div>
              <ol className="steps" data-reveal="step-by-step">
                {steps.map(({ title, detail }) => (
                  <li key={title}><h3>{title}</h3><p>{detail}</p></li>
                ))}
              </ol>
            </div>
            <img className="section-image process-image object-cover" data-reveal="from-end" src="/images/service-handover.jpg" width="1152" height="864" alt="Khách hàng trao chìa khóa cho tài xế bên cạnh chiếc ô tô màu trắng tại điểm đón" loading="lazy" />
          </div>
        </section>

        <section id="why-us" aria-labelledby="why-title" className="section why-us">
          <div className="container-shell">
            <div className="section-heading" data-reveal="rise">
              <p className="section-label"><span /> Cam kết</p>
              <h2 id="why-title">Vì sao chọn Xeho247?</h2>
            </div>
            <ul className="commitment-list" data-reveal="stagger">
              {commitments.map(({ Icon, title, detail }) => (
                <li key={title}>
                  <span className="light-icon"><Icon size={22} aria-hidden="true" /></span>
                  <h3>{title}</h3><p>{detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <ReviewSlider />
      </main>
      <footer id="contact" className="footer">
        <div className="container-shell">
          <div className="footer-grid">
            <div className="footer-brand" data-reveal="from-start">
              <Brand />
              <p>Dịch vụ đặt tài xế lái xe hộ 24/7</p>
              <p className="footer-area"><MapPin size={18} aria-hidden="true" /> TP.HCM và các tỉnh lân cận</p>
            </div>
            <nav className="footer-nav" data-reveal="rise" aria-label="Điều hướng cuối trang">
              <h2>Khám phá</h2>
              <ul>
                {navigation.map(({ href, label }) => <li key={href}><a href={href}>{label}</a></li>)}
              </ul>
            </nav>
            <div className="footer-booking" data-reveal="lift">
              <h2>Đặt tài xế 24/7</h2>
              {contact.hotline ? (
                <a className="footer-hotline" href={`tel:${contact.hotline.replace(/[^+\d]/g, "")}`}>
                  <Phone size={19} aria-hidden="true" /> {contact.hotline}
                </a>
              ) : null}
              <div className="footer-socials"><SocialLinks showUnavailableFacebook /></div>
            </div>
          </div>
          <div className="footer-bottom">
            <p>© {new Date().getFullYear()} Xeho247</p>
            <a href="#hero">Về đầu trang <ArrowUp size={16} aria-hidden="true" /></a>
          </div>
        </div>
      </footer>
      <FloatingContactButtons />
    </div>
  );
}
