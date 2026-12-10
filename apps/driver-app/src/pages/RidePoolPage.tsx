import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Car,
  Check,
  FileText,
  MapPin,
  Navigation,
  Radio,
  ShieldAlert
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  canDriverOperateVehicle,
  formatRideTime,
  formatVnd,
  type Ride
} from "@bookcar/shared";
import {
  EmptyState,
  PaymentMethodBadge,
  ServiceTypeBadge,
  TransmissionBadge,
  VehicleTypeBadge,
  useToast
} from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

type PoolFilter = "all" | "now" | "scheduled" | "eligible";

export function RidePoolPage() {
  const [filter, setFilter] = useState<PoolFilter>("all");
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, setLocalUser } = useAuth();

  const { data: rides = [], isLoading } = useQuery({
    queryKey: ["rides", "pool"],
    queryFn: () => repo.listRides({ scope: "pool" })
  });

  const goOnlineMutation = useMutation({
    mutationFn: () => repo.setMyDriverStatus("AVAILABLE"),
    onSuccess: (updated) => {
      setLocalUser(updated);
      toast.success("Đã bật Sẵn sàng • Bạn có thể nhận cuốc lái hộ ngay!");
    },
    onError: (err) => {
      toast.error(
        "Không thể bật trạng thái",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  const claimMutation = useMutation({
    mutationFn: (rideId: string) => repo.claimRide(rideId),
    onMutate: (rideId) => setClaimingId(rideId),
    onSuccess: async (claimed) => {
      await queryClient.invalidateQueries({ queryKey: ["rides"] });
      toast.success(
        "Nhận cuốc thành công!",
        `Đã chuyển mã ${claimed.code} sang Cuốc của tôi.`
      );
      navigate("/");
    },
    onError: async (err) => {
      await queryClient.invalidateQueries({ queryKey: ["rides", "pool"] });
      toast.error(
        "Chưa nhận được cuốc",
        err instanceof Error ? err.message : "Vui lòng thử lại."
      );
    },
    onSettled: () => setClaimingId(null)
  });

  const filteredRides = useMemo(() => {
    return rides.filter((r) => {
      if (filter === "now") return !r.isScheduled;
      if (filter === "scheduled") return r.isScheduled;
      if (filter === "eligible") {
        return canDriverOperateVehicle(
          user?.licenseClass,
          r.vehicleType,
          r.transmission
        ).ok;
      }
      return true;
    });
  }, [rides, filter, user?.licenseClass]);

  const isOffline = user?.driverStatus === "OFFLINE";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            Sàn cuốc lái hộ
          </h1>
          <p className="text-xs text-slate-500">
            Cập nhật trực tiếp • Xem thông tin xe khách trước khi nhận
          </p>
        </div>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
          {rides.length} cuốc mở
        </span>
      </div>

      {/* Offline Banner */}
      {isOffline ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-xs font-bold text-amber-950">
                Bạn đang ở trạng thái Nghỉ
              </p>
              <p className="mt-0.5 text-[11px] text-amber-800">
                Bật Sẵn sàng để có thể bấm nhận cuốc trên sàn chung.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={goOnlineMutation.isPending}
            onClick={() => goOnlineMutation.mutate()}
            className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            Bật ngay
          </button>
        </div>
      ) : null}

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { key: "all", label: "Tất cả" },
            { key: "now", label: "Đi ngay" },
            { key: "scheduled", label: "Đặt trước" },
            { key: "eligible", label: "Phù hợp bằng lái" }
          ] as const
        ).map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setFilter(chip.key)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === chip.key
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Ride Pool Cards */}
      {isLoading ? (
        <div className="space-y-3">
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      ) : filteredRides.length === 0 ? (
        <EmptyState
          icon={<Radio className="h-6 w-6" />}
          title="Hiện chưa có cuốc lái hộ nào đang mở"
          description="Khi điều phối đăng cuốc mới lên sàn chung, màn hình sẽ tự động cập nhật ngay lập tức."
        />
      ) : (
        <div className="space-y-3">
          {filteredRides.map((ride: Ride) => {
            const isClaimingThis = claimingId === ride.id;
            const licenseCheck = canDriverOperateVehicle(
              user?.licenseClass,
              ride.vehicleType,
              ride.transmission
            );
            return (
              <div
                key={ride.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold ${
                        ride.isScheduled
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      {formatRideTime(ride.scheduledAt, ride.isScheduled)}
                    </span>
                    <ServiceTypeBadge serviceType={ride.serviceType} short />
                  </div>
                  <span className="font-mono text-xs text-slate-400">
                    {ride.code}
                  </span>
                </div>

                {/* Customer Vehicle Info */}
                <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                      <Car className="h-4 w-4 text-indigo-600" />
                      <span>
                        {ride.customerVehicleModel || "Xe của khách hàng"}
                      </span>
                    </div>
                    {ride.customerLicensePlate ? (
                      <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 shadow-2xs">
                        {ride.customerLicensePlate}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <VehicleTypeBadge vehicleType={ride.vehicleType} short />
                    <TransmissionBadge
                      transmission={ride.transmission}
                      short
                    />
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      {ride.pickupAddress}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <p className="text-sm font-semibold text-slate-900">
                      {ride.dropoffAddress}
                    </p>
                  </div>
                </div>

                {ride.note ? (
                  <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{ride.note}</span>
                  </div>
                ) : null}

                {!licenseCheck.ok ? (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{licenseCheck.message}</span>
                  </div>
                ) : null}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <PaymentMethodBadge method={ride.paymentMethod} />
                    <span className="text-xs text-slate-500">
                      {ride.customerName}
                    </span>
                  </div>
                  <p className="text-lg font-extrabold tabular-nums text-slate-900">
                    {formatVnd(ride.fareAmount)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={
                    isOffline ||
                    !licenseCheck.ok ||
                    isClaimingThis ||
                    claimMutation.isPending
                  }
                  onClick={() => claimMutation.mutate(ride.id)}
                  className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-bold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500"
                >
                  <Check className="h-5 w-5" />
                  {!licenseCheck.ok
                    ? "Không đủ hạng bằng lái"
                    : isClaimingThis
                      ? "Đang giữ cuốc..."
                      : "NHẬN CUỐC LÁI HỘ"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
