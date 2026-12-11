import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarClock,
  Car,
  Radio,
  Sparkles,
  UserCheck
} from "lucide-react";
import {
  DRIVER_STATUS_META,
  LICENSE_CLASS_META,
  canDriverOperateVehicle,
  createRideSchema,
  formatVnd,
  toLocalDateTimeInputValue,
  type DispatchMode,
  type PaymentMethod,
  type Ride,
  type ServiceType,
  type TransmissionType,
  type VehicleType
} from "@bookcar/shared";
import { Modal, useToast } from "@bookcar/ui";
import { repo } from "../lib/repo";

export interface CreateRideModalProps {
  open: boolean;
  onClose: () => void;
  editingRide?: Ride | null;
}

export function CreateRideModal({
  open,
  onClose,
  editingRide = null
}: CreateRideModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const isEditing = Boolean(editingRide);

  const { data: routes = [] } = useQuery({
    queryKey: ["routes", "active"],
    queryFn: () => repo.listRoutePresets(false),
    enabled: open
  });

  const { data: drivers = [] } = useQuery({
    queryKey: ["drivers"],
    queryFn: () => repo.listDrivers(),
    enabled: open
  });

  const [routePresetId, setRoutePresetId] = useState<string>("");
  const [serviceType, setServiceType] = useState<ServiceType>("AFTER_PARTY");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [note, setNote] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("SEDAN_4");
  const [transmission, setTransmission] =
    useState<TransmissionType>("AUTOMATIC");
  const [customerVehicleModel, setCustomerVehicleModel] = useState("");
  const [customerLicensePlate, setCustomerLicensePlate] = useState("");
  const [fareAmount, setFareAmount] = useState("250000");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>("POOL");
  const [driverId, setDriverId] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingRide) {
      setRoutePresetId(editingRide.routePresetId || "");
      setServiceType(editingRide.serviceType);
      setCustomerName(editingRide.customerName);
      setCustomerPhone(editingRide.customerPhone);
      setPickupAddress(editingRide.pickupAddress);
      setDropoffAddress(editingRide.dropoffAddress);
      setNote(editingRide.note || "");
      setVehicleType(editingRide.vehicleType);
      setTransmission(editingRide.transmission);
      setCustomerVehicleModel(editingRide.customerVehicleModel || "");
      setCustomerLicensePlate(editingRide.customerLicensePlate || "");
      setFareAmount(String(editingRide.fareAmount));
      setPaymentMethod(editingRide.paymentMethod);
      setIsScheduled(editingRide.isScheduled);
      setScheduledAt(
        editingRide.isScheduled
          ? toLocalDateTimeInputValue(editingRide.scheduledAt)
          : ""
      );
      setDispatchMode(editingRide.dispatchMode);
      setDriverId(editingRide.driverId || "");
    } else {
      setRoutePresetId("");
      setServiceType("AFTER_PARTY");
      setCustomerName("");
      setCustomerPhone("");
      setPickupAddress("");
      setDropoffAddress("");
      setNote("");
      setVehicleType("SEDAN_4");
      setTransmission("AUTOMATIC");
      setCustomerVehicleModel("");
      setCustomerLicensePlate("");
      setFareAmount("250000");
      setPaymentMethod("CASH");
      setIsScheduled(false);
      setScheduledAt(toLocalDateTimeInputValue());
      setDispatchMode("POOL");
      setDriverId("");
    }
  }, [open, editingRide]);

  const activeDrivers = [...drivers]
    .filter((d) => d.isActive)
    .sort((a, b) => {
      const aOk = canDriverOperateVehicle(
        a.licenseClass,
        vehicleType,
        transmission
      ).ok
        ? 0
        : 1;
      const bOk = canDriverOperateVehicle(
        b.licenseClass,
        vehicleType,
        transmission
      ).ok
        ? 0
        : 1;
      if (aOk !== bOk) return aOk - bOk;
      const rank = { AVAILABLE: 0, ON_TRIP: 1, OFFLINE: 2 };
      return rank[a.driverStatus] - rank[b.driverStatus];
    });

  // Clear direct driver selection if vehicle/transmission change makes them ineligible
  useEffect(() => {
    if (!driverId || isEditing) return;
    const selected = drivers.find((d) => d.id === driverId);
    if (
      selected &&
      !canDriverOperateVehicle(
        selected.licenseClass,
        vehicleType,
        transmission
      ).ok
    ) {
      setDriverId("");
    }
  }, [driverId, drivers, vehicleType, transmission, isEditing]);

  const handleSelectRoute = (presetId: string) => {
    setRoutePresetId(presetId);
    const preset = routes.find((r) => r.id === presetId);
    if (!preset) return;
    setServiceType(preset.serviceType);
    setPickupAddress(preset.pickupDefault);
    setDropoffAddress(preset.dropoffDefault);
    setVehicleType(preset.vehicleType);
    setTransmission(preset.transmission);
    setFareAmount(String(preset.defaultFare));
  };

  const licenseHint =
    vehicleType === "VAN_16"
      ? "Xe 16 chỗ bắt buộc tài xế có bằng lái hạng D."
      : transmission === "MANUAL"
        ? "Xe số sàn (MT) yêu cầu tài xế có bằng lái hạng B2 trở lên."
        : null;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const isoScheduled =
        isScheduled && scheduledAt ? new Date(scheduledAt).toISOString() : null;

      if (editingRide) {
        return repo.updateRide(editingRide.id, {
          serviceType,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          pickupAddress: pickupAddress.trim(),
          dropoffAddress: dropoffAddress.trim(),
          note: note.trim() || null,
          vehicleType,
          transmission,
          customerVehicleModel: customerVehicleModel.trim() || null,
          customerLicensePlate: customerLicensePlate.trim()
            ? customerLicensePlate.trim().toUpperCase()
            : null,
          fareAmount: Number(fareAmount),
          paymentMethod,
          isScheduled,
          scheduledAt: isoScheduled,
          routePresetId: routePresetId || null
        });
      }

      const parsed = createRideSchema.safeParse({
        serviceType,
        customerName,
        customerPhone,
        pickupAddress,
        dropoffAddress,
        note: note.trim() || null,
        vehicleType,
        transmission,
        customerVehicleModel: customerVehicleModel.trim() || null,
        customerLicensePlate: customerLicensePlate.trim() || null,
        fareAmount: Number(fareAmount),
        paymentMethod,
        isScheduled,
        scheduledAt: isoScheduled,
        dispatchMode,
        driverId: dispatchMode === "DIRECT" ? driverId : null,
        routePresetId: routePresetId || null
      });

      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ||
            "Thông tin cuốc lái hộ chưa hợp lệ."
        );
      }

      return repo.createRide(parsed.data);
    },
    onSuccess: async (ride) => {
      await queryClient.invalidateQueries({ queryKey: ["rides"] });
      await queryClient.invalidateQueries({ queryKey: ["ride-detail"] });
      toast.success(
        isEditing ? "Đã cập nhật cuốc lái hộ" : "Tạo cuốc lái hộ thành công!",
        isEditing
          ? `Mã cuốc ${ride.code}`
          : ride.status === "OPEN"
            ? `Đã đẩy ${ride.code} lên Sàn cuốc chung`
            : `Đã gán ${ride.code} cho tài xế ${ride.driver?.fullName || ""}`
      );
      onClose();
    },
    onError: (err) => {
      setError(
        err instanceof Error ? err.message : "Không thể lưu cuốc lái hộ."
      );
    }
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    saveMutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEditing ? `Sửa cuốc ${editingRide?.code}` : "Tạo cuốc lái xe hộ mới"
      }
      subtitle={
        isEditing
          ? "Cập nhật thông tin khách hàng, xe của khách, hành trình hoặc phí lái hộ"
          : "Chọn nhanh gói lái hộ hoặc nhập thông tin xe khách & giá thỏa thuận"
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 [&_input]:min-w-0 [&_select]:min-w-0">
        {/* Route Preset Quick Fill */}
        {routes.length > 0 ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-indigo-900">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Chọn nhanh từ Bảng giá gói & tuyến lái hộ
            </label>
            <select
              value={routePresetId}
              onChange={(e) => handleSelectRoute(e.target.value)}
              className="h-10 w-full rounded-lg border border-indigo-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">-- Nhập tay / Giá thỏa thuận --</option>
              {routes.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.name} • {formatVnd(rt.defaultFare)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {/* Schedule toggle + Service Type */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Thời gian thực hiện
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsScheduled(false)}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${
                  !isScheduled
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Đi ngay
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsScheduled(true);
                  if (!scheduledAt) setScheduledAt(toLocalDateTimeInputValue());
                }}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${
                  isScheduled
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <CalendarClock className="h-4 w-4" />
                Đặt trước
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Loại dịch vụ lái hộ
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ServiceType)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="AFTER_PARTY">Lái hộ sau tiệc (đã uống rượu bia)</option>
              <option value="CITY_TRIP">Lái hộ nội thành / Đưa đón</option>
              <option value="LONG_DISTANCE">Lái hộ đi tỉnh / Đường dài</option>
              <option value="CAR_DELIVERY">Giao nhận xe hộ (không chở khách)</option>
            </select>
          </div>
        </div>

        {isScheduled ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ngày & giờ nhận xe khách <span className="text-rose-500">*</span>
            </label>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        ) : null}

        {/* Customer Info */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên khách hàng <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="VD: Anh Minh, Chị Lan..."
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              SĐT khách hàng <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              placeholder="0901234567"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Customer Vehicle Box */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Car className="h-4 w-4 text-indigo-600" />
            Thông tin xe của khách hàng (tài xế sẽ lái xe này)
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại xe khách
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="SEDAN_4">Xe 4–5 chỗ</option>
                <option value="SUV_7">Xe 7 chỗ / Bán tải</option>
                <option value="VAN_16">Xe 16 chỗ (cần bằng D)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hộp số xe khách
              </label>
              <select
                value={transmission}
                onChange={(e) =>
                  setTransmission(e.target.value as TransmissionType)
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="AUTOMATIC">Số tự động (AT)</option>
                <option value="MANUAL">Số sàn (MT • cần bằng B2+)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dòng xe & màu sắc (tùy chọn)
              </label>
              <input
                type="text"
                placeholder="VD: Mercedes C300 Trắng, CX-5 Đỏ..."
                value={customerVehicleModel}
                onChange={(e) => setCustomerVehicleModel(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Biển số xe khách (tùy chọn)
              </label>
              <input
                type="text"
                placeholder="VD: 51K-888.68"
                value={customerLicensePlate}
                onChange={(e) => setCustomerLicensePlate(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm uppercase focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
          {licenseHint ? (
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              {licenseHint}
            </p>
          ) : null}
        </div>

        {/* Addresses */}
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm nhận xe khách <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Nhà hàng, quán ăn, bãi xe hầm B1, địa chỉ..."
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm trả xe / điểm đến <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Nhà riêng khách, chung cư, hãng bảo dưỡng..."
              value={dropoffAddress}
              onChange={(e) => setDropoffAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Fare & Payment */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Phí lái hộ (VND) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={0}
              step={10000}
              value={fareAmount}
              onChange={(e) => setFareAmount(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Thanh toán
            </label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod)
              }
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="CASH">Tiền mặt</option>
              <option value="BANK_TRANSFER">Chuyển khoản</option>
              <option value="COMPANY_ACCOUNT">Công nợ / Công ty</option>
            </select>
          </div>
        </div>

        {/* Note */}
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Ghi chú cho tài xế
          </label>
          <input
            type="text"
            placeholder="VD: Khách đang ở quán Hải sản Q1, xe đậu hầm B1, khách hơi say..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        {/* Dispatch Mode (Create only) */}
        {!isEditing ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-bold text-slate-800">
              Hình thức điều phối
            </p>
            <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
              <button
                type="button"
                onClick={() => setDispatchMode("POOL")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${
                  dispatchMode === "POOL"
                    ? "border-amber-500 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <Radio className="size-4 shrink-0" />
                Đẩy lên Sàn chung
              </button>
              <button
                type="button"
                onClick={() => setDispatchMode("DIRECT")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${
                  dispatchMode === "DIRECT"
                    ? "border-blue-600 bg-blue-50 text-blue-900"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <UserCheck className="size-4 shrink-0" />
                Gán đích danh
              </button>
            </div>

            {dispatchMode === "DIRECT" ? (
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="">-- Chọn tài xế đủ điều kiện bằng lái --</option>
                {activeDrivers.map((d) => {
                  const eligible = canDriverOperateVehicle(
                    d.licenseClass,
                    vehicleType,
                    transmission
                  ).ok;
                  return (
                    <option key={d.id} value={d.id} disabled={!eligible}>
                      [{DRIVER_STATUS_META[d.driverStatus].label}] {d.fullName} •{" "}
                      {d.licenseClass
                        ? LICENSE_CLASS_META[d.licenseClass].label
                        : "Chưa có bằng"}
                      {d.homeArea ? ` • ${d.homeArea}` : ""}
                      {!eligible ? " (Không đủ bằng lái)" : ""}
                    </option>
                  );
                })}
              </select>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saveMutation.isPending
              ? "Đang lưu..."
              : isEditing
                ? "Lưu thay đổi"
                : dispatchMode === "POOL"
                  ? "Đăng lên Sàn cuốc"
                  : "Tạo & Gán tài xế"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
