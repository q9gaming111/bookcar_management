import { BadgeDollarSign, Briefcase, CarFront, CheckCircle2, ChevronDown, Clock3, Copy, MapPin, Navigation, Phone, User } from "lucide-react";
import { useEffect, useReducer, useRef, useState } from "react";
import type { FormEvent } from "react";
import { contact } from "../config/contact";
import { ZaloIcon } from "./SocialIcons";

const bookingContacts = [
  { number: contact.hotline, zaloUrl: contact.zaloUrl },
  { number: contact.secondaryHotline, zaloUrl: contact.secondaryZaloUrl }
];

const highlights = [
  {
    icon: CheckCircle2,
    title: "Xác nhận nhanh trong 5 phút",
    description: "Đội ngũ điều phối sẽ liên hệ lại ngay sau khi bạn gửi yêu cầu."
  },
  {
    icon: BadgeDollarSign,
    title: "Báo giá minh bạch",
    description: "Biết trước chi phí trước chuyến đi, không phát sinh phí ẩn."
  },
  {
    icon: Clock3,
    title: "Hoạt động 24/7",
    description: "Phục vụ mọi lúc, kể cả đêm khuya và ngày lễ."
  }
];

export const serviceTypeOptions = [
  "Lái hộ sau tiệc",
  "Lái hộ nội thành",
  "Lái hộ đi tỉnh",
  "Giao nhận xe hộ",
] as const;

export interface SelectedServiceSelection {
  serviceType: string;
  requestId: number;
}

export interface BookingSectionProps {
  selectedService?: SelectedServiceSelection | null;
}

const vehicleTypeOptions = [
  "Xe 4–5 chỗ (Số tự động AT)",
  "Xe 4–5 chỗ (Số sàn MT)",
  "Xe 7 chỗ / Bán tải (Số tự động AT)",
  "Xe 7 chỗ / Bán tải (Số sàn MT)",
  "Xe 16 chỗ",
] as const;

const serviceTimeOptions = [
  "Đặt ngay (15–20 phút)",
  "Trong hôm nay",
  "Đặt lịch trước",
] as const;

type BookingDetails = { label: string; value: string }[];
type BookingError = { field: "serviceType" | "vehicleType" | "pickup" | "name" | "phone"; message: string };

export interface BookingSectionState {
  serviceType: string;
  error: BookingError | null;
  details: BookingDetails | null;
}

export type BookingSectionAction =
  | { type: "set_service_type"; serviceType: string }
  | { type: "apply_selected_service"; serviceType: string }
  | { type: "set_error"; error: BookingError | null }
  | { type: "submit_success"; details: BookingDetails }
  | { type: "reset_booking" };

function isValidServiceType(value: string): boolean {
  return (serviceTypeOptions as readonly string[]).includes(value);
}

export function createInitialBookingState(selectedService?: SelectedServiceSelection | null): BookingSectionState {
  const initialServiceType = selectedService?.serviceType && isValidServiceType(selectedService.serviceType)
    ? selectedService.serviceType
    : "";
  return {
    serviceType: initialServiceType,
    error: null,
    details: null,
  };
}

export function bookingSectionReducer(
  state: BookingSectionState,
  action: BookingSectionAction,
): BookingSectionState {
  switch (action.type) {
    case "set_service_type":
      return {
        ...state,
        serviceType: action.serviceType,
        error: action.serviceType && state.error?.field === "serviceType" ? null : state.error,
      };
    case "apply_selected_service":
      if (!isValidServiceType(action.serviceType)) {
        return state;
      }
      return {
        serviceType: action.serviceType,
        details: null,
        error: state.error?.field === "serviceType" ? null : state.error,
      };
    case "set_error":
      return {
        ...state,
        error: action.error,
      };
    case "submit_success":
      return {
        ...state,
        error: null,
        details: action.details,
      };
    case "reset_booking":
      return {
        serviceType: "",
        error: null,
        details: null,
      };
  }
}

function phoneHref(number: string) {
  return `tel:${number.replace(/[^+\d]/g, "")}`;
}

function BookingConfirmation({ details, onReset }: { details: BookingDetails; onReset: () => void }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">("idle");
  const panelRef = useRef<HTMLDivElement>(null);
  const copyText = ["Yêu cầu đặt xe Xeho247", ...details.map(({ label, value }) => `${label}: ${value}`)].join("\n");

  useEffect(() => { panelRef.current?.focus(); }, []);

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("manual");
    }
  }

  return (
    <div className="booking-confirmation" tabIndex={-1} ref={panelRef}>
      <div role="status">
        <p className="booking-confirmation-title">Thông tin đặt xe đã sẵn sàng</p>
        <p>Sao chép thông tin, rồi mở Zalo và dán vào tin nhắn gửi điều phối.</p>
        <dl className="booking-summary">
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <button type="button" className="button button-primary booking-submit" onClick={copyDetails}>
        <Copy size={18} aria-hidden="true" /> Sao chép thông tin đặt xe
      </button>
      <p role="status" className="booking-copy-status">
        {copyStatus === "copied" && "Đã sao chép"}
        {copyStatus === "manual" && "Hãy chọn và sao chép nội dung trong ô bên dưới."}
      </p>
      {copyStatus === "manual" && (
        <textarea
          className="booking-copy-text"
          aria-label="Thông tin đặt xe để sao chép thủ công"
          value={copyText}
          rows={5}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
      <div className="booking-actions">
        {bookingContacts.map(({ number, zaloUrl }) => (
          <a key={number} className="button button-outline" href={zaloUrl} target="_blank" rel="noopener noreferrer">
            <span className="booking-zalo-icon"><ZaloIcon /></span> Zalo {number}
          </a>
        ))}
      </div>
      <button type="button" className="button button-outline booking-submit" onClick={onReset}>
        Tạo yêu cầu khác
      </button>
    </div>
  );
}

export function BookingSection({ selectedService = null }: BookingSectionProps) {
  const [state, dispatch] = useReducer(bookingSectionReducer, selectedService, createInitialBookingState);
  const { serviceType: selectedServiceType, error, details } = state;
  const serviceTypeRef = useRef<HTMLSelectElement>(null);
  const lastAppliedRequestIdRef = useRef<number | null>(selectedService?.requestId ?? null);

  useEffect(() => {
    if (!selectedService) return;
    if (selectedService.requestId === lastAppliedRequestIdRef.current) return;
    lastAppliedRequestIdRef.current = selectedService.requestId;
    dispatch({ type: "apply_selected_service", serviceType: selectedService.serviceType });
  }, [selectedService]);

  function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const serviceType = String(data.get("serviceType") ?? "").trim();
    const vehicleType = String(data.get("vehicleType") ?? "").trim();
    const serviceTime = String(data.get("serviceTime") ?? "").trim();
    const pickup = String(data.get("pickup") ?? "").trim();
    const destination = String(data.get("destination") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").replace(/[\s-]/g, "");
    const notes = String(data.get("notes") ?? "").trim();

    let validationError: BookingError | null = null;
    if (!serviceType) {
      validationError = { field: "serviceType", message: "Vui lòng chọn loại dịch vụ." };
    } else if (!vehicleType) {
      validationError = { field: "vehicleType", message: "Vui lòng chọn loại xe." };
    } else if (!pickup) {
      validationError = { field: "pickup", message: "Vui lòng nhập địa chỉ điểm đón." };
    } else if (!name) {
      validationError = { field: "name", message: "Vui lòng nhập họ và tên." };
    } else if (!/^(?:\+84\d{7,9}|\d{9,11})$/.test(phone)) {
      validationError = { field: "phone", message: "Vui lòng nhập số điện thoại gồm 9–11 chữ số. Bạn có thể dùng đầu số +84." };
    }

    if (validationError) {
      dispatch({ type: "set_error", error: validationError });
      const field = form.elements.namedItem(validationError.field);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.focus();
      return;
    }

    dispatch({
      type: "submit_success",
      details: [
        { label: "Loại dịch vụ", value: serviceType },
        { label: "Loại xe", value: vehicleType },
        { label: "Thời gian sử dụng", value: serviceTime },
        { label: "Điểm đón", value: pickup },
        { label: "Điểm đến", value: destination },
        { label: "Họ và tên", value: name },
        { label: "Số điện thoại", value: phone },
        { label: "Ghi chú", value: notes }
      ].filter(({ value }) => value)
    });
  }

  function resetBooking() {
    dispatch({ type: "reset_booking" });
    requestAnimationFrame(() => serviceTypeRef.current?.focus());
  }

  return (
    <section id="booking" aria-labelledby="booking-title" className="section booking">
      <div className="container-shell booking-grid">
        <div className="booking-card">
          <header className="booking-card-header">
            <span className="booking-icon"><CarFront size={22} aria-hidden="true" /></span>
            <div>
              <p className="booking-card-title">THUÊ TÀI XẾ</p>
              <p>Điền thông tin để đặt xe ngay</p>
            </div>
          </header>

          {details ? <BookingConfirmation details={details} onReset={resetBooking} /> : (
            <form className="booking-form" noValidate onSubmit={submitBooking}>
              <div className="booking-field">
                <label htmlFor="booking-service-type">Loại dịch vụ</label>
                <div className="booking-input booking-select-wrap">
                  <Briefcase size={18} aria-hidden="true" />
                  <select
                    id="booking-service-type"
                    name="serviceType"
                    value={selectedServiceType}
                    onChange={(event) => dispatch({ type: "set_service_type", serviceType: event.currentTarget.value })}
                    required
                    ref={serviceTypeRef}
                    aria-invalid={error?.field === "serviceType" || undefined}
                    aria-describedby={error?.field === "serviceType" ? "booking-service-type-error" : undefined}
                  >
                    <option value="" disabled>Chọn loại dịch vụ...</option>
                    {serviceTypeOptions.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                  <ChevronDown size={18} className="booking-select-chevron" aria-hidden="true" />
                </div>
                <p id="booking-service-type-error" className="booking-error" role="alert">
                  {error?.field === "serviceType" && error.message}
                </p>
              </div>
              <div className="booking-field">
                <label htmlFor="booking-vehicle-type">Loại xe</label>
                <div className="booking-input booking-select-wrap">
                  <CarFront size={18} aria-hidden="true" />
                  <select
                    id="booking-vehicle-type"
                    name="vehicleType"
                    defaultValue=""
                    required
                    aria-invalid={error?.field === "vehicleType" || undefined}
                    aria-describedby={error?.field === "vehicleType" ? "booking-vehicle-type-error" : undefined}
                  >
                    <option value="" disabled>Chọn loại xe...</option>
                    {vehicleTypeOptions.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                  <ChevronDown size={18} className="booking-select-chevron" aria-hidden="true" />
                </div>
                <p id="booking-vehicle-type-error" className="booking-error" role="alert">
                  {error?.field === "vehicleType" && error.message}
                </p>
              </div>
              <div className="booking-field">
                <label htmlFor="booking-service-time">Thời gian sử dụng dịch vụ</label>
                <div className="booking-input booking-select-wrap">
                  <Clock3 size={18} aria-hidden="true" />
                  <select id="booking-service-time" name="serviceTime" defaultValue={serviceTimeOptions[0]}>
                    {serviceTimeOptions.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                  <ChevronDown size={18} className="booking-select-chevron" aria-hidden="true" />
                </div>
              </div>
              <div className="booking-field">
                <label htmlFor="booking-pickup">Điểm đón</label>
                <div className="booking-input">
                  <MapPin size={18} aria-hidden="true" />
                  <input
                    id="booking-pickup" name="pickup" placeholder="Nhập địa chỉ điểm đón (kèm tỉnh/thành)..." required
                    aria-invalid={error?.field === "pickup" || undefined}
                    aria-describedby={error?.field === "pickup" ? "booking-pickup-error" : undefined}
                  />
                </div>
                <p id="booking-pickup-error" className="booking-error" role="alert">{error?.field === "pickup" && error.message}</p>
              </div>
              <div className="booking-field">
                <label htmlFor="booking-destination">Điểm đến</label>
                <div className="booking-input">
                  <Navigation size={18} aria-hidden="true" />
                  <input id="booking-destination" name="destination" placeholder="Nhập địa chỉ điểm đến (kèm tỉnh/thành)..." />
                </div>
              </div>
              <fieldset className="booking-contact">
                <legend>Thông tin liên hệ</legend>
                <div className="booking-contact-fields">
                  <div className="booking-field">
                    <label htmlFor="booking-name">Họ và tên</label>
                    <div className="booking-input">
                      <User size={18} aria-hidden="true" />
                      <input
                        id="booking-name" name="name" autoComplete="name" placeholder="Họ và tên" required
                        aria-invalid={error?.field === "name" || undefined}
                        aria-describedby={error?.field === "name" ? "booking-name-error" : undefined}
                      />
                    </div>
                    <p id="booking-name-error" className="booking-error" role="alert">{error?.field === "name" && error.message}</p>
                  </div>
                  <div className="booking-field">
                    <label htmlFor="booking-phone">Số điện thoại</label>
                    <div className="booking-input">
                      <Phone size={18} aria-hidden="true" />
                      <input
                        id="booking-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="Số điện thoại" required
                        aria-invalid={error?.field === "phone" || undefined}
                        aria-describedby={error?.field === "phone" ? "booking-phone-error" : undefined}
                      />
                    </div>
                    <p id="booking-phone-error" className="booking-error" role="alert">{error?.field === "phone" && error.message}</p>
                  </div>
                </div>
              </fieldset>
              <div className="booking-field">
                <label htmlFor="booking-notes">Ghi chú (tùy chọn)</label>
                <textarea id="booking-notes" name="notes" rows={3} placeholder="Yêu cầu đặc biệt, biển số xe, giờ đón cụ thể..." />
              </div>
              <button type="submit" className="button button-primary booking-submit">
                <CarFront size={18} aria-hidden="true" /> Yêu cầu điều phối tài xế
              </button>
            </form>
          )}

          <div className="booking-divider">hoặc</div>
          <div className="booking-actions">
            {bookingContacts.map(({ number }) => (
              <a key={number} className="button button-outline" href={phoneHref(number)}>
                <Phone size={16} aria-hidden="true" /> Gọi {number}
              </a>
            ))}
          </div>
        </div>

        <div className="booking-info">
          <p className="section-label"><span aria-hidden="true" />Đặt xe nhanh</p>
          <h2 id="booking-title">Tài xế đến trong <span>15–20 phút</span></h2>
          <p className="booking-description">Điều phối nhanh 15–20 phút tại các đô thị lớn và hỗ trợ đặt xe toàn quốc. Chỉ cần điền form, tổng đài sẽ liên hệ ngay để xác nhận giờ đón và báo giá chính xác.</p>
          <ul className="booking-highlights">
            {highlights.map(({ icon: Icon, title, description }) => (
              <li key={title}>
                <span className="booking-icon"><Icon size={21} aria-hidden="true" /></span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="booking-hotline-box">
            <h3>Cần hỗ trợ ngay?</h3>
            <div className="booking-hotline-links">
              {bookingContacts.map(({ number }) => (
                <a key={number} href={phoneHref(number)} aria-label={`Gọi ${number}`}>
                  <Phone size={18} aria-hidden="true" /> {number}
                </a>
              ))}
            </div>
            <p>Hotline 24/7 · Phục vụ toàn quốc</p>
          </div>
        </div>
      </div>
    </section>
  );
}
