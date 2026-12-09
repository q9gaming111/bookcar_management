import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Radio, UserCheck } from "lucide-react";
import {
  VEHICLE_TYPE_META,
  type Profile,
  type Ride
} from "@bookcar/shared";
import { DriverStatusBadge, Modal, useToast } from "@bookcar/ui";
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
      const rank = { AVAILABLE: 0, ON_TRIP: 1, OFFLINE: 2 };
      const rDiff = rank[a.driverStatus] - rank[b.driverStatus];
      if (rDiff !== 0) return rDiff;
      const aMatch = a.vehicleType === ride.vehicleType ? 0 : 1;
      const bMatch = b.vehicleType === ride.vehicleType ? 0 : 1;
      return aMatch - bMatch;
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Điều phối cuốc ${ride.code}`}
      subtitle={`${ride.pickupAddress} → ${ride.dropoffAddress}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-3">
        {ride.driverId ? (
          <button
            type="button"
            disabled={assignMutation.isPending}
            onClick={() => assignMutation.mutate(null)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
          >
            <Radio className="h-4 w-4" />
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
            const vehicleMatch = d.vehicleType === ride.vehicleType;

            return (
              <div
                key={d.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                  isCurrent
                    ? "border-blue-400 bg-blue-50/50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900">
                      {d.fullName}
                    </p>
                    <DriverStatusBadge status={d.driverStatus} />
                    {vehicleMatch ? (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        Đúng loại xe
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {d.licensePlate || "Chưa có BS"} •{" "}
                    {d.vehicleType
                      ? VEHICLE_TYPE_META[d.vehicleType].shortLabel
                      : "—"}
                    {d.vehicleModel ? ` (${d.vehicleModel})` : ""}
                    {counts.assigned > 0
                      ? ` • ${counts.assigned} lịch hẹn`
                      : ""}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || assignMutation.isPending}
                  onClick={() => assignMutation.mutate(d.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500"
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
