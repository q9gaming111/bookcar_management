import { useEffect } from "react";
import {
  CalendarClock,
  Car,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  IdCard,
  MapPin,
  Navigation,
  Phone,
  User,
  X
} from "lucide-react";
import {
  RIDE_EVENT_ACTION_LABELS,
  buildGoogleMapsUrl,
  buildTelUrl,
  formatDateTime,
  formatRideTime,
  formatVnd,
  type Ride
} from "@bookcar/shared";
import {
  LicenseClassBadge,
  PaymentMethodBadge,
  RideStatusBadge,
  ServiceTypeBadge,
  TransmissionBadge,
  VehicleTypeBadge
} from "./StatusBadge";

export interface RideDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  ride: Ride | null;
  loading?: boolean;
}

export function RideDetailDrawer({
  open,
  onClose,
  ride,
  loading = false
}: RideDetailDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">
                {ride?.code || "Chi tiết cuốc lái hộ"}
              </span>
              {ride ? <RideStatusBadge status={ride.status} /> : null}
            </div>
            {ride ? (
              <p className="mt-0.5 text-xs text-slate-500">
                Tạo lúc {formatDateTime(ride.createdAt)}
                {ride.creator ? ` • ${ride.creator.fullName}` : ""}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng chi tiết"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading || !ride ? (
            <div className="space-y-3 py-8 text-center text-sm text-slate-500">
              Đang tải thông tin cuốc lái hộ...
            </div>
          ) : (
            <div className="space-y-5">
              {/* Fare & Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <p className="text-xs text-slate-500">Phí lái hộ</p>
                  <p className="text-lg font-bold tabular-nums text-slate-900">
                    {formatVnd(ride.fareAmount)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <ServiceTypeBadge serviceType={ride.serviceType} short />
                  <PaymentMethodBadge method={ride.paymentMethod} />
                </div>
              </div>

              {/* Schedule */}
              <div className="flex items-center gap-2 text-sm text-slate-700">
                <CalendarClock className="h-4 w-4 text-blue-600" />
                <span className="font-medium">
                  {ride.isScheduled ? "Đặt trước:" : "Loại cuốc:"}
                </span>
                <span className="font-semibold text-slate-900">
                  {formatRideTime(ride.scheduledAt, ride.isScheduled)}
                </span>
              </div>

              {/* Customer Vehicle */}
              <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-900">
                    <Car className="h-3.5 w-3.5 text-indigo-600" />
                    Xe của khách hàng
                  </p>
                  <div className="flex items-center gap-1">
                    <VehicleTypeBadge vehicleType={ride.vehicleType} short />
                    <TransmissionBadge
                      transmission={ride.transmission}
                      short
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-slate-900">
                    {ride.customerVehicleModel || "Chưa ghi nhận dòng xe"}
                  </span>
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                    {ride.customerLicensePlate || "Chưa có BS"}
                  </span>
                </div>
                {ride.vehicleConditionNote ? (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-950">
                    <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <div>
                      <p className="font-semibold text-emerald-900">
                        Biên bản tình trạng xe lúc nhận:
                      </p>
                      <p className="mt-0.5">{ride.vehicleConditionNote}</p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Route */}
              <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-500">
                      Điểm nhận xe khách
                    </p>
                    <p className="text-sm font-medium text-slate-900">
                      {ride.pickupAddress}
                    </p>
                  </div>
                  <a
                    href={buildGoogleMapsUrl(ride.pickupAddress)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                  >
                    Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="border-t border-dashed border-slate-200" />
                <div className="flex items-start gap-2.5">
                  <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-500">
                      Điểm trả xe / điểm đến
                    </p>
                    <p className="text-sm font-medium text-slate-900">
                      {ride.dropoffAddress}
                    </p>
                  </div>
                  <a
                    href={buildGoogleMapsUrl(ride.dropoffAddress)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                  >
                    Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              {/* Customer */}
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Khách hàng
                </p>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <User className="h-4 w-4 text-slate-400" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {ride.customerName}
                      </p>
                      <p className="font-mono text-xs text-slate-600">
                        {ride.customerPhone}
                      </p>
                    </div>
                  </div>
                  <a
                    href={buildTelUrl(ride.customerPhone)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Gọi khách
                  </a>
                </div>
                {ride.note ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{ride.note}</span>
                  </div>
                ) : null}
              </div>

              {/* Driver */}
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Tài xế lái hộ phụ trách
                </p>
                {ride.driver ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <IdCard className="h-4 w-4 text-blue-600" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-semibold text-slate-900">
                            {ride.driver.fullName}
                          </p>
                          {ride.driver.licenseClass ? (
                            <LicenseClassBadge
                              licenseClass={ride.driver.licenseClass}
                            />
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {ride.driver.homeArea || "Chưa cập nhật khu vực"}
                          {ride.driver.experienceYears != null
                            ? ` • ${ride.driver.experienceYears} năm KN`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <a
                      href={buildTelUrl(ride.driver.phone)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {ride.driver.phone}
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Chưa có tài xế nhận cuốc (đang mở trên sàn chung).
                  </p>
                )}
                {ride.driverNote ? (
                  <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
                    <span className="font-semibold">
                      Ghi chú bàn giao kết thúc:{" "}
                    </span>
                    {ride.driverNote}
                  </p>
                ) : null}
                {ride.cancelReason ? (
                  <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">
                    <span className="font-semibold">Lý do hủy: </span>
                    {ride.cancelReason}
                  </p>
                ) : null}
              </div>

              {/* Audit Timeline */}
              <div>
                <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Nhật ký hoạt động ({ride.events?.length ?? 0})
                </p>
                <ol className="relative space-y-3 border-l-2 border-slate-200 pl-4">
                  {(ride.events || []).map((ev) => (
                    <li key={ev.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600" />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">
                          {RIDE_EVENT_ACTION_LABELS[ev.action] || ev.action}
                        </p>
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      {ev.note ? (
                        <p className="mt-0.5 text-xs text-slate-600">
                          {ev.note}
                        </p>
                      ) : null}
                      {ev.actor ? (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Thực hiện: {ev.actor.fullName}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
