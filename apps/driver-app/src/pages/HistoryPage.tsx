import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Car, ChevronRight, History } from "lucide-react";
import { formatDateTime, formatVnd } from "@bookcar/shared";
import {
  EmptyState,
  PaymentMethodBadge,
  RideDetailDrawer,
  RideStatusBadge,
  ServiceTypeBadge,
  TransmissionBadge
} from "@bookcar/ui";
import { repo } from "../lib/repo";

type HistoryRange = "today" | "7d" | "month";

export function HistoryPage() {
  const [range, setRange] = useState<HistoryRange>("today");
  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);

  const { data: myRides = [], isLoading } = useQuery({
    queryKey: ["rides", "mine"],
    queryFn: () => repo.listRides({ scope: "mine" })
  });

  const { data: rideDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["ride-detail", selectedRideId],
    queryFn: () => repo.getRideById(selectedRideId!),
    enabled: Boolean(selectedRideId)
  });

  const filteredRides = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOf7d = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    ).getTime();

    const threshold =
      range === "today"
        ? startOfToday
        : range === "7d"
          ? startOf7d
          : startOfMonth;

    return myRides
      .filter((r) => r.status === "COMPLETED" || r.status === "CANCELLED")
      .filter((r) => {
        const ts = new Date(
          r.completedAt || r.cancelledAt || r.updatedAt
        ).getTime();
        return ts >= threshold;
      });
  }, [myRides, range]);

  const completedRides = filteredRides.filter((r) => r.status === "COMPLETED");
  const totalFare = completedRides.reduce((sum, r) => sum + r.fareAmount, 0);

  return (
    <div className="space-y-4">
      <h1 className="text-base font-bold text-slate-900">
        Lịch sử chuyến lái hộ
      </h1>

      {/* Period Filter */}
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-200/70 p-1">
        {(
          [
            { key: "today", label: "Hôm nay" },
            { key: "7d", label: "7 ngày" },
            { key: "month", label: "Tháng này" }
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setRange(tab.key)}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              range === tab.key
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Chuyến hoàn thành</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
            {completedRides.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-xs text-slate-500">Tổng phí đã chạy</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">
            {formatVnd(totalFare)}
          </p>
        </div>
      </div>

      {/* Ride List */}
      {isLoading ? (
        <div className="space-y-2.5">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      ) : filteredRides.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="Chưa có chuyến nào trong khoảng này"
          description="Các chuyến đã bàn giao xe hoặc đã hủy sẽ được lưu tại đây."
        />
      ) : (
        <div className="space-y-2.5">
          {filteredRides.map((ride) => (
            <button
              key={ride.id}
              type="button"
              onClick={() => setSelectedRideId(ride.id)}
              className="block w-full rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-blue-300"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-slate-700">
                    {ride.code}
                  </span>
                  <RideStatusBadge status={ride.status} />
                </div>
                <span className="text-sm font-bold tabular-nums text-slate-900">
                  {formatVnd(ride.fareAmount)}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                <ServiceTypeBadge serviceType={ride.serviceType} short />
                <TransmissionBadge transmission={ride.transmission} short />
                {ride.customerVehicleModel || ride.customerLicensePlate ? (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                    <Car className="h-3 w-3 text-slate-400" />
                    {ride.customerVehicleModel || "Xe khách"}
                    {ride.customerLicensePlate
                      ? ` • ${ride.customerLicensePlate}`
                      : ""}
                  </span>
                ) : null}
              </div>

              <div className="mt-2 space-y-1 text-xs text-slate-700">
                <p className="truncate">
                  <span className="text-emerald-600">● </span>
                  {ride.pickupAddress}
                </p>
                <p className="truncate">
                  <span className="text-rose-600">● </span>
                  {ride.dropoffAddress}
                </p>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                <div className="flex items-center gap-2">
                  <PaymentMethodBadge method={ride.paymentMethod} />
                  <span>
                    {formatDateTime(
                      ride.completedAt || ride.cancelledAt || ride.updatedAt
                    )}
                  </span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      )}

      <RideDetailDrawer
        open={Boolean(selectedRideId)}
        onClose={() => setSelectedRideId(null)}
        ride={rideDetail ?? null}
        loading={detailLoading}
      />
    </div>
  );
}
