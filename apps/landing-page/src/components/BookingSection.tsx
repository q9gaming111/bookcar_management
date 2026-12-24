import { Briefcase, CarFront, ChevronDown, Copy, MapPin, Navigation, Phone, User } from "lucide-react";
import { useEffect, useReducer, useRef, useState } from "react";
import type { FormEvent } from "react";
import { contact } from "../config/contact";
import { estimateDistanceKm, type GeoResolvedPlace } from "../services/geoService";
import { calculatePriceEstimate, type PriceEstimate } from "../services/priceEstimator";
import {
  AddressAutocompleteInput,
  type AutocompleteGeoAdapter
} from "./AddressAutocompleteInput";
import { ZaloIcon } from "./SocialIcons";

const bookingContacts = [
  { number: contact.hotline, zaloUrl: contact.zaloUrl },
  { number: contact.secondaryHotline, zaloUrl: contact.secondaryZaloUrl }
];

export const serviceTypeOptions = [
  "Bạn uống tôi lái",
  "Đăng kiểm hộ",
  "Thuê tài xế theo giờ",
  "Thuê tài xế theo ngày",
  "Thuê tài xế đường dài",
  "Thuê tài xế tháng",
] as const;

export interface SelectedServiceSelection {
  serviceType: string;
  requestId: number;
}

export interface BookingSectionProps {
  selectedService?: SelectedServiceSelection | null;
  geoAdapter?: AutocompleteGeoAdapter;
  debounceMs?: number;
}

export type BookingDetails = { label: string; value: string }[];
export type BookingError = { field: "serviceType" | "pickup" | "name" | "phone"; message: string };

export interface BookingSectionState {
  serviceType: string;
  pickup: string;
  destination: string;
  pickupPlace: GeoResolvedPlace | null;
  destinationPlace: GeoResolvedPlace | null;
  geoAttribution: string | null;
  error: BookingError | null;
  details: BookingDetails | null;
}

export type BookingSectionAction =
  | { type: "set_service_type"; serviceType: string }
  | { type: "apply_selected_service"; serviceType: string }
  | { type: "set_pickup_text"; value: string }
  | { type: "set_destination_text"; value: string }
  | {
      type: "select_pickup_place";
      value: string;
      place: GeoResolvedPlace;
      attribution?: string | null;
    }
  | {
      type: "select_destination_place";
      value: string;
      place: GeoResolvedPlace;
      attribution?: string | null;
    }
  | { type: "set_error"; error: BookingError | null }
  | { type: "submit_success"; details: BookingDetails }
  | { type: "reset_booking" };

export interface BookingFormSubmissionInput {
  serviceType: string;
  pickup: string;
  destination: string;
  name: string;
  phone: string;
  notes: string;
}

function isValidServiceType(value: string): boolean {
  return (serviceTypeOptions as readonly string[]).includes(value);
}

export function createInitialBookingState(
  selectedService?: SelectedServiceSelection | null
): BookingSectionState {
  const initialServiceType =
    selectedService?.serviceType && isValidServiceType(selectedService.serviceType)
      ? selectedService.serviceType
      : "";
  return {
    serviceType: initialServiceType,
    pickup: "",
    destination: "",
    pickupPlace: null,
    destinationPlace: null,
    geoAttribution: null,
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
        ...state,
        serviceType: action.serviceType,
        details: null,
        error: state.error?.field === "serviceType" ? null : state.error,
      };
    case "set_pickup_text":
      return {
        ...state,
        pickup: action.value,
        pickupPlace: null,
        error:
          action.value.trim() && state.error?.field === "pickup"
            ? null
            : state.error,
      };
    case "set_destination_text":
      return {
        ...state,
        destination: action.value,
        destinationPlace: null,
      };
    case "select_pickup_place":
      return {
        ...state,
        pickup: action.value,
        pickupPlace: action.place,
        geoAttribution: action.attribution ?? state.geoAttribution,
        error:
          action.value.trim() && state.error?.field === "pickup"
            ? null
            : state.error,
      };
    case "select_destination_place":
      return {
        ...state,
        destination: action.value,
        destinationPlace: action.place,
        geoAttribution: action.attribution ?? state.geoAttribution,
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
      return createInitialBookingState(null);
  }
}

export function computeBookingEstimate(
  state: Pick<
    BookingSectionState,
    "serviceType" | "pickupPlace" | "destinationPlace"
  >
): PriceEstimate | null {
  if (!state.serviceType || !state.pickupPlace || !state.destinationPlace) {
    return null;
  }
  const estimatedKm = estimateDistanceKm(state.pickupPlace, state.destinationPlace);
  if (estimatedKm === null) return null;
  return calculatePriceEstimate(state.serviceType, estimatedKm);
}

export function validateBookingSubmission(
  input: BookingFormSubmissionInput
): BookingError | null {
  if (!input.serviceType) {
    return { field: "serviceType", message: "Vui lòng chọn loại dịch vụ." };
  }
  if (!input.pickup) {
    return { field: "pickup", message: "Vui lòng nhập địa chỉ điểm đón." };
  }
  if (!input.name) {
    return { field: "name", message: "Vui lòng nhập họ và tên." };
  }
  if (!/^(?:\+84\d{7,9}|\d{9,11})$/.test(input.phone)) {
    return {
      field: "phone",
      message: "Vui lòng nhập số điện thoại gồm 9–11 chữ số. Bạn có thể dùng đầu số +84."
    };
  }
  return null;
}

export function buildBookingDetails(
  input: BookingFormSubmissionInput,
  estimate: PriceEstimate | null
): BookingDetails {
  const details: BookingDetails = [
    { label: "Loại dịch vụ", value: input.serviceType },
    { label: "Điểm đón", value: input.pickup },
    { label: "Điểm đến", value: input.destination },
    { label: "Họ và tên", value: input.name },
    { label: "Số điện thoại", value: input.phone },
    { label: "Ghi chú", value: input.notes }
  ].filter(({ value }) => Boolean(value));

  if (estimate) {
    details.push(
      { label: "Quãng đường ước tính", value: estimate.formattedKm },
      { label: "Giá tham khảo", value: estimate.formattedPrice }
    );
  }

  return details;
}

export function formatBookingCopyText(details: BookingDetails): string {
  return [
    "Yêu cầu đặt xe Xeho247",
    ...details.map(({ label, value }) => `${label}: ${value}`)
  ].join("\n");
}

function phoneHref(number: string) {
  return `tel:${number.replace(/[^+\d]/g, "")}`;
}

export function BookingEstimatePanel({
  estimate,
  attribution
}: {
  estimate: PriceEstimate;
  attribution: string | null;
}) {
  return (
    <div className="booking-estimate" role="status" aria-live="polite">
      <div className="booking-estimate-header">
        <span className="booking-estimate-title">Ước tính tham khảo</span>
        {estimate.note && (
          <span className="booking-estimate-note">{estimate.note}</span>
        )}
      </div>
      <div className="booking-estimate-metrics">
        <div className="booking-estimate-metric">
          <span className="booking-estimate-label">Quãng đường ước tính</span>
          <strong className="booking-estimate-value">{estimate.formattedKm}</strong>
        </div>
        <div className="booking-estimate-metric">
          <span className="booking-estimate-label">Giá tham khảo</span>
          <strong className="booking-estimate-value booking-estimate-price">
            {estimate.formattedPrice}
          </strong>
        </div>
      </div>
      <p className="booking-estimate-disclaimer">{estimate.disclaimer}</p>
      {attribution && (
        <p className="booking-estimate-attribution">{attribution}</p>
      )}
    </div>
  );
}

function BookingConfirmation({ details, onReset }: { details: BookingDetails; onReset: () => void }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">("idle");
  const panelRef = useRef<HTMLDivElement>(null);
  const copyText = formatBookingCopyText(details);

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

export function BookingSection({
  selectedService = null,
  geoAdapter,
  debounceMs
}: BookingSectionProps) {
  const [state, dispatch] = useReducer(bookingSectionReducer, selectedService, createInitialBookingState);
  const {
    serviceType: selectedServiceType,
    pickup,
    destination,
    geoAttribution,
    error,
    details
  } = state;
  const serviceTypeRef = useRef<HTMLSelectElement>(null);
  const lastAppliedRequestIdRef = useRef<number | null>(selectedService?.requestId ?? null);
  const estimate = computeBookingEstimate(state);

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
    const submission: BookingFormSubmissionInput = {
      serviceType: String(data.get("serviceType") ?? "").trim(),
      pickup: String(data.get("pickup") ?? "").trim(),
      destination: String(data.get("destination") ?? "").trim(),
      name: String(data.get("name") ?? "").trim(),
      phone: String(data.get("phone") ?? "").replace(/[\s-]/g, ""),
      notes: String(data.get("notes") ?? "").trim(),
    };

    const validationError = validateBookingSubmission(submission);
    if (validationError) {
      dispatch({ type: "set_error", error: validationError });
      const field = form.elements.namedItem(validationError.field);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.focus();
      return;
    }

    const activeEstimate = computeBookingEstimate({
      serviceType: submission.serviceType,
      pickupPlace: state.pickupPlace,
      destinationPlace: state.destinationPlace
    });

    dispatch({
      type: "submit_success",
      details: buildBookingDetails(submission, activeEstimate)
    });
  }

  function resetBooking() {
    dispatch({ type: "reset_booking" });
    requestAnimationFrame(() => serviceTypeRef.current?.focus());
  }

  return (
    <section id="booking" aria-labelledby="booking-title" className="section booking">
      <div className="container-shell">
        <div className="booking-card">
          <header className="booking-card-header">
            <span className="booking-icon"><CarFront size={22} aria-hidden="true" /></span>
            <div>
              <h2 id="booking-title" className="booking-card-title">Thuê tài xế</h2>
              <p>Điền thông tin để đặt xe ngay</p>
            </div>
          </header>

          {details ? <BookingConfirmation details={details} onReset={resetBooking} /> : (
            <form className="booking-form" noValidate onSubmit={submitBooking}>
              <div className="booking-field booking-field-full">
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
              <AddressAutocompleteInput
                id="booking-pickup"
                name="pickup"
                label="Điểm đón"
                placeholder="Nhập địa chỉ điểm đón..."
                required
                value={pickup}
                onTextChange={(nextValue) =>
                  dispatch({ type: "set_pickup_text", value: nextValue })
                }
                onPlaceSelect={(place, formattedAddress, attribution) =>
                  dispatch({
                    type: "select_pickup_place",
                    value: formattedAddress,
                    place,
                    attribution
                  })
                }
                icon={<MapPin size={18} aria-hidden="true" />}
                errorId="booking-pickup-error"
                errorMessage={error?.field === "pickup" ? error.message : undefined}
                hasError={error?.field === "pickup"}
                geoAdapter={geoAdapter}
                debounceMs={debounceMs}
              />
              <AddressAutocompleteInput
                id="booking-destination"
                name="destination"
                label="Điểm đến"
                placeholder="Nhập địa chỉ điểm đến (kèm tỉnh/thành)..."
                value={destination}
                onTextChange={(nextValue) =>
                  dispatch({ type: "set_destination_text", value: nextValue })
                }
                onPlaceSelect={(place, formattedAddress, attribution) =>
                  dispatch({
                    type: "select_destination_place",
                    value: formattedAddress,
                    place,
                    attribution
                  })
                }
                icon={<Navigation size={18} aria-hidden="true" />}
                geoAdapter={geoAdapter}
                debounceMs={debounceMs}
              />
              {estimate && (
                <BookingEstimatePanel
                  estimate={estimate}
                  attribution={geoAttribution}
                />
              )}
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
              <div className="booking-field booking-field-full">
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
      </div>
    </section>
  );
}
