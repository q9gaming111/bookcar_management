import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Car, Radio, ShieldAlert, UserCheck } from "lucide-react";
import {
  canDriverOperateVehicle,
  type Profile,
  type Ride
} from "@bookcar/shared";
import {
  DriverStatusBadge,
  LicenseClassBadge,
  Modal,
  ServiceTypeBadge,
  TransmissionBadge,
  VehicleTypeBadge,
  useToast
} from "@bookcar/ui";
import { repo } from "../lib/repo";

export interface AssignDriverModalProps {
  open: boolean;
  onClose: () => void;
  ride: Ride | null;
  drivers: Profile[];
  driverRideCounts: Map<string, { active: number; assigned: number }>;
}

export function AssignDriverModal({
  open,
  onClose,
  ride,
  drivers,
  driverRideCounts
}: AssignDriverModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const assignMutation = useMutation({
    mutationFn: (driverId: string | null) =>
      repo.assignRide(ride!.id, driverId),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rides"] }),
        queryClient.invalidateQueries({ queryKey: ["ride-detail"] }),
        queryClient.invalidateQueries({ queryKey: ["drivers"] })
      ]);
      toast.success(
        updated.driverId
          ? `Đã gán ${updated.code} cho ${updated.driver?.fullName || "tài xế"}`
          : `Đã rút ${updated.code} về Sàn cuốc chung`
      );
      onClose();
    },
    onError: (err) => {
      toast.error(
        "Không thể phân công cuốc",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  if (!ride) return null;

  const sortedDrivers = [...drivers]
    .filter((d) => d.isActive)
    .sort((a, b) => {
      const aEligible = canDriverOperateVehicle(
        a.licenseClass,
        ride.vehicleType,
        ride.transmission
      ).ok
        ? 0
        : 1;
      const bEligible = canDriverOperateVehicle(
        b.licenseClass,
        ride.vehicleType,
        ride.transmission
      ).ok
        ? 0
        : 1;
      if (aEligible !== bEligible) return aEligible - bEligible;
      const rank = { AVAILABLE: 0, ON_TRIP: 1, OFFLINE: 2 };
      return rank[a.driverStatus] - rank[b.driverStatus];
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Điều phối tài xế cho ${ride.code}`}
      subtitle={`${ride.pickupAddress} → ${ride.dropoffAddress}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-3">
        {/* Customer Vehicle Summary */}
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-start gap-1.5 text-xs font-bold text-indigo-950">
              <Car className="size-3.5 shrink-0 text-indigo-600" />
              <span className="min-w-0">
                Xe khách:{" "}
                {ride.customerVehicleModel || "Chưa ghi nhận dòng xe"}
                {ride.customerLicensePlate
                  ? ` • ${ride.customerLicensePlate}`
                  : ""}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-1">
              <ServiceTypeBadge serviceType={ride.serviceType} short />
              <VehicleTypeBadge vehicleType={ride.vehicleType} short />
              <TransmissionBadge transmission={ride.transmission} short />
            </div>
          </div>
        </div>

        {ride.driverId ? (
          <button
            type="button"
            disabled={assignMutation.isPending}
            onClick={() => assignMutation.mutate(null)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
          >
            <Radio className="size-4 shrink-0" />
            Rút cuốc này đẩy về Sàn cuốc chung (OPEN)
          </button>
        ) : null}

        <div className="space-y-2">
          {sortedDrivers.map((d) => {
            const counts = driverRideCounts.get(d.id) || {
              active: 0,
              assigned: 0
            };
            const isCurrent = ride.driverId === d.id;
            const licenseCheck = canDriverOperateVehicle(
              d.licenseClass,
              ride.vehicleType,
              ride.transmission
            );

            return (
              <div
                key={d.id}
                className={`flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
                  isCurrent
                    ? "border-blue-400 bg-blue-50/50"
                    : !licenseCheck.ok
                      ? "border-slate-200 bg-slate-50/70 opacity-75"
                      : "border-slate-200 bg-white"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900">
                      {d.fullName}
                    </p>
                    <DriverStatusBadge status={d.driverStatus} />
                    {d.licenseClass ? (
                      <LicenseClassBadge licenseClass={d.licenseClass} />
                    ) : null}
                    {licenseCheck.ok ? (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        Đủ bằng lái
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                        <ShieldAlert className="h-3 w-3" />
                        Không đủ bằng lái
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {d.homeArea || "Chưa cập nhật khu vực"}
                    {d.experienceYears != null
                      ? ` • ${d.experienceYears} năm KN`
                      : ""}
                    {counts.assigned > 0
                      ? ` • ${counts.assigned} lịch hẹn`
                      : ""}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={
                    isCurrent || !licenseCheck.ok || assignMutation.isPending
                  }
                  onClick={() => assignMutation.mutate(d.id)}
                  className="inline-flex shrink-0 items-center gap-1 self-end rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold whitespace-nowrap text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 sm:self-auto"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {isCurrent ? "Đang giữ" : "Chọn gán"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
