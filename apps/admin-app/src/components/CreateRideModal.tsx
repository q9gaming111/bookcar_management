import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Radio, Sparkles, UserCheck } from "lucide-react";
import {
  DRIVER_STATUS_META,
  VEHICLE_TYPE_META,
  createRideSchema,
  formatVnd,
  toLocalDateTimeInputValue,
  type DispatchMode,
  type PaymentMethod,
  type Ride,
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
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [note, setNote] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("SEDAN_4");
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
      setCustomerName(editingRide.customerName);
      setCustomerPhone(editingRide.customerPhone);
      setPickupAddress(editingRide.pickupAddress);
      setDropoffAddress(editingRide.dropoffAddress);
      setNote(editingRide.note || "");
      setVehicleType(editingRide.vehicleType);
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
      setCustomerName("");
      setCustomerPhone("");
      setPickupAddress("");
      setDropoffAddress("");
      setNote("");
      setVehicleType("SEDAN_4");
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
      const rank = { AVAILABLE: 0, ON_TRIP: 1, OFFLINE: 2 };
      return rank[a.driverStatus] - rank[b.driverStatus];
    });

  const handleSelectRoute = (presetId: string) => {
    setRoutePresetId(presetId);
    const preset = routes.find((r) => r.id === presetId);
    if (!preset) return;
    setPickupAddress(preset.pickupDefault);
    setDropoffAddress(preset.dropoffDefault);
    setVehicleType(preset.vehicleType);
    setFareAmount(String(preset.defaultFare));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const isoScheduled =
        isScheduled && scheduledAt ? new Date(scheduledAt).toISOString() : null;

      if (editingRide) {
        return repo.updateRide(editingRide.id, {
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          pickupAddress: pickupAddress.trim(),
          dropoffAddress: dropoffAddress.trim(),
          note: note.trim() || null,
          vehicleType,
          fareAmount: Number(fareAmount),
          paymentMethod,
          isScheduled,
          scheduledAt: isoScheduled,
          routePresetId: routePresetId || null
        });
      }

      const parsed = createRideSchema.safeParse({
        customerName,
        customerPhone,
        pickupAddress,
        dropoffAddress,
        note: note.trim() || null,
        vehicleType,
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
          parsed.error.issues[0]?.message || "Thông tin cuốc xe chưa hợp lệ."
        );
      }

      return repo.createRide(parsed.data);
    },
    onSuccess: async (ride) => {
      await queryClient.invalidateQueries({ queryKey: ["rides"] });
      await queryClient.invalidateQueries({ queryKey: ["ride-detail"] });
      toast.success(
        isEditing ? "Đã cập nhật cuốc xe" : "Tạo cuốc xe thành công!",
        isEditing
          ? `Mã cuốc ${ride.code}`
          : ride.status === "OPEN"
            ? `Đã đẩy ${ride.code} lên Sàn cuốc chung`
            : `Đã gán ${ride.code} cho tài xế ${ride.driver?.fullName || ""}`
      );
      onClose();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Không thể lưu cuốc xe.");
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
      title={isEditing ? `Sửa cuốc ${editingRide?.code}` : "Tạo cuốc xe mới"}
      subtitle={
        isEditing
          ? "Cập nhật thông tin khách hàng, hành trình hoặc giá cước"
          : "Chọn nhanh tuyến cố định hoặc nhập giá thỏa thuận"
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Route Preset Quick Fill */}
        {routes.length > 0 ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-indigo-900">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Chọn nhanh từ Bảng giá tuyến cố định (tự điền địa chỉ & cước)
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

        {/* Schedule toggle */}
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
            Đặt trước (Hẹn giờ)
          </button>
        </div>

        {isScheduled ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ngày & giờ đón khách <span className="text-rose-500">*</span>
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

        {/* Addresses */}
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm đón <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Số nhà, đường, quận hoặc sảnh sân bay..."
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm trả <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="Điểm đến..."
              value={dropoffAddress}
              onChange={(e) => setDropoffAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Vehicle, Fare, Payment */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Loại xe
            </label>
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as VehicleType)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="SEDAN_4">Xe 4 chỗ</option>
              <option value="SUV_7">Xe 7 chỗ</option>
              <option value="VAN_16">Xe 16 chỗ</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Giá cước (VND) <span className="text-rose-500">*</span>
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
            placeholder="VD: Chuyến bay VN241, mang 2 vali, cầm bảng tên..."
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
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDispatchMode("POOL")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${
                  dispatchMode === "POOL"
                    ? "border-amber-500 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <Radio className="h-4 w-4" />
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
                <UserCheck className="h-4 w-4" />
                Gán đích danh
              </button>
            </div>

            {dispatchMode === "DIRECT" ? (
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="">-- Chọn tài xế --</option>
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{DRIVER_STATUS_META[d.driverStatus].label}] {d.fullName} •{" "}
                    {d.vehicleType
                      ? VEHICLE_TYPE_META[d.vehicleType].shortLabel
                      : ""}{" "}
                    ({d.licensePlate || "Chưa có BS"})
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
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
