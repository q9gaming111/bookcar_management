import { Clock3, MapPin, Phone } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { contact } from "../config/contact";
import { FacebookIcon, TikTokIcon, ZaloIcon } from "./SocialIcons";

const phoneContacts = [
  { number: contact.hotline, zaloUrl: contact.zaloUrl },
  { number: contact.secondaryHotline, zaloUrl: contact.secondaryZaloUrl },
].filter(({ number }, index, numbers) =>
  index === numbers.findIndex((entry) => entry.number.replace(/\D/g, "") === number.replace(/\D/g, "")),
);

interface SupportRequest {
  name: string;
  phone: string;
  message: string;
}

function SupportConfirmation({ request, onReset }: { request: SupportRequest; onReset: () => void }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">("idle");
  const copyText = `Họ và tên: ${request.name}\nSố điện thoại: ${request.phone}\nNội dung cần hỗ trợ:\n${request.message}`;

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("manual");
    }
  }

  return (
    <div className="contact-confirmation">
      <div role="status">
        <p className="contact-confirmation-title" tabIndex={-1} ref={(title) => { title?.focus(); }}>
          Yêu cầu đã sẵn sàng
        </p>
        <p>Sao chép nội dung và gửi qua Zalo để đội ngũ hỗ trợ tiếp nhận.</p>
        <dl className="contact-request-summary">
          <dt>Họ và tên</dt>
          <dd>{request.name}</dd>
          <dt>Số điện thoại</dt>
          <dd>{request.phone}</dd>
          <dt>Nội dung cần hỗ trợ</dt>
          <dd>{request.message}</dd>
        </dl>
      </div>
      <div className="contact-confirmation-actions">
        <button type="button" className="button button-outline" onClick={copyRequest}>
          Sao chép nội dung
        </button>
        <a className="button button-primary" href={contact.zaloUrl} target="_blank" rel="noopener noreferrer">
          <span className="contact-social-icon"><ZaloIcon /></span>
          Mở Zalo
        </a>
        <button type="button" className="button button-outline" onClick={onReset}>
          Gửi yêu cầu khác
        </button>
      </div>
      <div className="contact-copy-feedback" role="status">
        {copyStatus === "copied" && <p>Đã sao chép nội dung.</p>}
        {copyStatus === "manual" && (
          <label className="contact-field">
            Chọn và sao chép nội dung trong ô bên dưới.
            <textarea readOnly rows={5} value={copyText} onFocus={(event) => event.currentTarget.select()} />
          </label>
        )}
      </div>
    </div>
  );
}

export function ContactSection() {
  const [error, setError] = useState("");
  const [request, setRequest] = useState<SupportRequest | null>(null);
  const formTitle = useRef<HTMLHeadingElement>(null);

  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name") ?? "").trim();
    const phoneInput = String(values.get("phone") ?? "").trim();
    const phone = phoneInput.replace(/\D/g, "");
    const message = String(values.get("message") ?? "").trim();

    if (!name) {
      setError("Vui lòng nhập họ và tên.");
      return;
    }
    if (!/^\+?[\d().\s-]+$/.test(phoneInput) || !/^\d{9,11}$/.test(phone)) {
      setError("Vui lòng nhập số điện thoại hợp lệ có từ 9 đến 11 chữ số.");
      return;
    }
    if (!message) {
      setError("Vui lòng nhập nội dung cần hỗ trợ.");
      return;
    }

    setError("");
    setRequest({ name, phone: phoneInput, message });
  }

  return (
    <section id="contact" aria-labelledby="contact-title" className="section contact-section">
      <div className="container-shell contact-section-grid">
        <div className="contact-info">
          <p className="section-label"><span aria-hidden="true" />Liên hệ</p>
          <h2 id="contact-title">Cần hỗ trợ? <span>Chúng tôi luôn sẵn sàng</span></h2>
          <p className="contact-description">
            Đội ngũ hỗ trợ khách hàng 24/7 sẵn sàng giải đáp mọi thắc mắc và điều phối tài xế ngay.
          </p>
          <ul className="contact-details">
            <li>
              <span className="contact-detail-icon"><Phone size={22} aria-hidden="true" /></span>
              <div>
                <strong>Hotline 24/7</strong>
                <div className="contact-hotlines">
                  {phoneContacts.map(({ number }) => (
                    <a key={number} href={`tel:${number.replace(/[^+\d]/g, "")}`} aria-label={`Gọi ${number}`}>
                      {number}
                    </a>
                  ))}
                </div>
              </div>
            </li>
            <li>
              <span className="contact-detail-icon"><MapPin size={22} aria-hidden="true" /></span>
              <div>
                <strong>Khu vực phục vụ</strong>
                <p>Toàn quốc (Bắc – Trung – Nam)</p>
              </div>
            </li>
            <li>
              <span className="contact-detail-icon"><Clock3 size={22} aria-hidden="true" /></span>
              <div>
                <strong>Thời gian hoạt động</strong>
                <p>24/7 – Kể cả đêm khuya và ngày lễ</p>
              </div>
            </li>
          </ul>
          <div className="contact-grid contact-channels-grid">
            {phoneContacts.map(({ number, zaloUrl }) => (
              <a key={number} className="button button-primary" href={zaloUrl} target="_blank" rel="noopener noreferrer">
                <span className="contact-social-icon"><ZaloIcon /></span>
                <span>Zalo {number}</span>
              </a>
            ))}
            <a className="button button-outline" href={contact.facebookUrl} target="_blank" rel="noopener noreferrer">
              <span className="contact-social-icon"><FacebookIcon /></span>
              Facebook
            </a>
            <a className="button button-outline" href={contact.tiktokUrl} target="_blank" rel="noopener noreferrer">
              <span className="contact-social-icon"><TikTokIcon /></span>
              TikTok
            </a>
          </div>
        </div>
        <div className="contact-form-card">
          <h3 id="contact-form-title" tabIndex={-1} ref={formTitle}>Gửi yêu cầu hỗ trợ</h3>
          {request ? (
            <SupportConfirmation request={request} onReset={() => {
              setRequest(null);
              formTitle.current?.focus();
            }} />
          ) : (
            <form className="contact-form" aria-labelledby="contact-form-title" onSubmit={submitRequest} noValidate>
              <div className="contact-field">
                <label htmlFor="contact-name">Họ và tên</label>
                <input id="contact-name" name="name" autoComplete="name" required placeholder="Họ và tên" />
              </div>
              <div className="contact-field">
                <label htmlFor="contact-phone">Số điện thoại</label>
                <input id="contact-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="Số điện thoại" />
              </div>
              <div className="contact-field">
                <label htmlFor="contact-message">Nội dung cần hỗ trợ</label>
                <textarea id="contact-message" name="message" required rows={4} placeholder="Nội dung cần hỗ trợ..." />
              </div>
              {error && <p className="contact-error" role="alert">{error}</p>}
              <button type="submit" className="button button-primary contact-submit">Gửi yêu cầu</button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
