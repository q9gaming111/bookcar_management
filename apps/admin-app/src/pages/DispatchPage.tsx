import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Car,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Radio,
  Search,
  UserPlus,
  Users,
  XCircle
} from "lucide-react";
import { useOutletContext } from "react-router-dom";
import {
  ACTIVE_EXECUTION_STATUSES,
  formatRideTime,
  formatVnd,
  type Ride
} from "@bookcar/shared";
import {
  ConfirmDialog,
  DriverStatusBadge,
  EmptyState,
  LicenseClassBadge,
  PaymentMethodBadge,
  RideDetailDrawer,
  RideStatusBadge,
  ServiceTypeBadge,
  TransmissionBadge,
  VehicleTypeBadge,
  useToast
} from "@bookcar/ui";
import { AssignDriverModal } from "../components/AssignDriverModal";
import { CreateRideModal } from "../components/CreateRideModal";
import { repo } from "../lib/repo";

type StatusTab =
  | "ACTIVE_GROUP"
  | "OPEN"
  | "SCHEDULED"
  | "IN_FLIGHT"
  | "COMPLETED"
  | "CANCELLED"
  | "ALL";

export function DispatchPage() {
  const { openCreateRide } = useOutletContext<{ openCreateRide: () => void }>();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [tab, setTab] = useState<StatusTab>("ACTIVE_GROUP");
  const [search, setSearch] = useState("");
  const [detailRideId, setDetailRideId] = useState<string | null>(null);
  const [assignTarget, setAssignTarget] = useState<Ride | null>(null);
  const [editTarget, setEditTarget] = useState<Ride | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Ride | null>(null);

  const { data: rides = [], isLoading } = useQuery({
    queryKey: ["rides", "all"],
    queryFn: () => repo.listRides({ scope: "all" })
  });

  const { data: drivers = [] } = useQuery({
    queryKey: ["drivers"],
    queryFn: () => repo.listDrivers()
  });

  const { data: rideDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["ride-detail", detailRideId],
    queryFn: () => repo.getRideById(detailRideId!),
    enabled: Boolean(detailRideId)
  });

  const cancelMutation = useMutation({
    mutationFn: ({ rideId, reason }: { rideId: string; reason: string }) =>
      repo.cancelRide(rideId, reason),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rides"] }),
        queryClient.invalidateQueries({ queryKey: ["ride-detail"] }),
        queryClient.invalidateQueries({ queryKey: ["drivers"] })
      ]);
      setCancelTarget(null);
      toast.info("Đã hủy cuốc lái hộ", `Mã cuốc ${updated.code}`);
    },
    onError: (err) => {
      toast.error(
        "Không thể hủy cuốc",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  const kpis = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    const openCount = rides.filter((r) => r.status === "OPEN").length;
    const inFlightCount = rides.filter((r) =>
      ["ASSIGNED", "EN_ROUTE_PICKUP", "IN_PROGRESS"].includes(r.status)
    ).length;
    const completedToday = rides.filter(
      (r) =>
        r.status === "COMPLETED" &&
        new Date(r.completedAt || r.updatedAt).getTime() >= todayMs
    );
    const revenueToday = completedToday.reduce((sum, r) => sum + r.fareAmount, 0);

    return {
      openCount,
      inFlightCount,
      completedTodayCount: completedToday.length,
      revenueToday
    };
  }, [rides]);

  const driverRideCounts = useMemo(() => {
    const map = new Map<string, { active: number; assigned: number }>();
    for (const r of rides) {
      if (!r.driverId) continue;
      const cur = map.get(r.driverId) || { active: 0, assigned: 0 };
      if (ACTIVE_EXECUTION_STATUSES.includes(r.status)) cur.active += 1;
      else if (r.status === "ASSIGNED") cur.assigned += 1;
      map.set(r.driverId, cur);
    }
    return map;
  }, [rides]);

  const filteredRides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rides.filter((r) => {
      if (
        tab === "ACTIVE_GROUP" &&
        !["OPEN", "ASSIGNED", "EN_ROUTE_PICKUP", "IN_PROGRESS"].includes(
          r.status
        )
      ) {
        return false;
      }
      if (tab === "OPEN" && r.status !== "OPEN") return false;
      if (
        tab === "SCHEDULED" &&
        (!r.isScheduled ||
          r.status === "COMPLETED" ||
          r.status === "CANCELLED")
      ) {
        return false;
      }
      if (
        tab === "IN_FLIGHT" &&
        !["ASSIGNED", "EN_ROUTE_PICKUP", "IN_PROGRESS"].includes(r.status)
      ) {
        return false;
      }
      if (tab === "COMPLETED" && r.status !== "COMPLETED") return false;
      if (tab === "CANCELLED" && r.status !== "CANCELLED") return false;

      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.pickupAddress.toLowerCase().includes(q) ||
        r.dropoffAddress.toLowerCase().includes(q) ||
        (r.customerLicensePlate?.toLowerCase().includes(q) ?? false) ||
        (r.customerVehicleModel?.toLowerCase().includes(q) ?? false) ||
        (r.driver?.fullName.toLowerCase().includes(q) ?? false) ||
        (r.driver?.homeArea?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rides, tab, search]);

  const sortedDrivers = useMemo(() => {
    const rank = { AVAILABLE: 0, ON_TRIP: 1, OFFLINE: 2 };
    return [...drivers]
      .filter((d) => d.isActive)
      .sort((a, b) => rank[a.driverStatus] - rank[b.driverStatus]);
  }, [drivers]);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-amber-200/80 bg-white p-3 sm:p-4">
          <p className="text-xs font-medium text-slate-500">Chờ tài xế (Sàn)</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-600">
            {kpis.openCount}
          </p>
        </div>
        <div className="rounded-2xl border border-blue-200/80 bg-white p-3 sm:p-4">
          <p className="text-xs font-medium text-slate-500">
            Đang lái hộ / Đã gán
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-blue-600">
            {kpis.inFlightCount}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-white p-3 sm:p-4">
          <p className="text-xs font-medium text-slate-500">
            Hoàn thành hôm nay
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600">
            {kpis.completedTodayCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <p className="text-xs font-medium text-slate-500">
            Tổng phí lái hộ hôm nay
          </p>
          <p className="mt-1 text-lg font-extrabold wrap-anywhere tabular-nums text-slate-900 sm:text-xl">
            {formatVnd(kpis.revenueToday)}
          </p>
        </div>
      </div>

      {/* Main Split: Operations Board + Live Drivers Sidebar */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Rides Operations */}
        <div className="@container min-w-0 space-y-4 xl:col-span-8 2xl:col-span-9">
          {/* Filters & Search */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 @min-[42rem]:flex-row @min-[42rem]:items-center @min-[42rem]:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: "ACTIVE_GROUP", label: "Đang hoạt động" },
                  { key: "OPEN", label: `Chờ tài xế (${kpis.openCount})` },
                  { key: "SCHEDULED", label: "Đặt trước" },
                  { key: "IN_FLIGHT", label: "Đang lái hộ" },
                  { key: "COMPLETED", label: "Hoàn thành" },
                  { key: "CANCELLED", label: "Đã hủy" },
                  { key: "ALL", label: "Tất cả" }
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  aria-pressed={tab === t.key}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    tab === t.key
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full @min-[42rem]:w-64 @min-[42rem]:shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Tìm mã, khách, biển số xe khách, tài xế"
                placeholder="Tìm mã, khách, biển số xe khách, tài xế..."
                className="h-9 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {/* Ride Cards */}
          {isLoading ? (
            <div className="space-y-3">
              <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
              <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
            </div>
          ) : filteredRides.length === 0 ? (
            <EmptyState
              icon={<Radio className="h-6 w-6" />}
              title="Không có cuốc lái hộ nào phù hợp bộ lọc"
              description="Thử chuyển tab trạng thái khác hoặc tạo một cuốc lái hộ mới."
              action={
                <button
                  type="button"
                  onClick={openCreateRide}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Tạo cuốc mới
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredRides.map((ride) => {
                const isTerminal =
                  ride.status === "COMPLETED" || ride.status === "CANCELLED";

                return (
                  <div
                    key={ride.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3 wrap-anywhere shadow-2xs transition-colors hover:border-indigo-200 sm:p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-900">
                          {ride.code}
                        </span>
                        <RideStatusBadge status={ride.status} />
                        <ServiceTypeBadge serviceType={ride.serviceType} short />
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                            ride.isScheduled
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatRideTime(ride.scheduledAt, ride.isScheduled)}
                        </span>
                        <VehicleTypeBadge vehicleType={ride.vehicleType} short />
                        <TransmissionBadge
                          transmission={ride.transmission}
                          short
                        />
                        <PaymentMethodBadge method={ride.paymentMethod} />
                      </div>

                      <p className="text-base font-extrabold tabular-nums text-slate-900">
                        {formatVnd(ride.fareAmount)}
                      </p>
                    </div>

                    {/* Customer Car Strip */}
                    {ride.customerVehicleModel || ride.customerLicensePlate ? (
                      <div className="mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-lg border border-indigo-100 bg-indigo-50/50 px-2.5 py-1 text-xs text-indigo-950">
                        <Car className="h-3.5 w-3.5 text-indigo-600" />
                        <span className="font-semibold">Xe khách:</span>
                        <span>
                          {ride.customerVehicleModel || "Chưa rõ dòng xe"}
                        </span>
                        {ride.customerLicensePlate ? (
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 shadow-2xs">
                            {ride.customerLicensePlate}
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="mt-3 grid grid-cols-2 gap-3 @min-[30rem]:grid-cols-4">
                      {/* Route */}
                      <div className="col-span-2 space-y-1 text-xs">
                        <p className="font-medium text-slate-800">
                          <span className="font-bold text-emerald-600">
                            Nhận xe:{" "}
                          </span>
                          {ride.pickupAddress}
                        </p>
                        <p className="font-medium text-slate-800">
                          <span className="font-bold text-rose-600">
                            Trả xe:{" "}
                          </span>
                          {ride.dropoffAddress}
                        </p>
                        {ride.note ? (
                          <p className="text-[11px] text-amber-700">
                            Ghi chú: {ride.note}
                          </p>
                        ) : null}
                      </div>

                      {/* Customer */}
                      <div className="text-xs">
                        <p className="text-[11px] font-medium text-slate-400">
                          Khách hàng
                        </p>
                        <p className="font-semibold text-slate-900">
                          {ride.customerName}
                        </p>
                        <p className="font-mono text-slate-600">
                          {ride.customerPhone}
                        </p>
                      </div>

                      {/* Driver */}
                      <div className="text-xs">
                        <p className="text-[11px] font-medium text-slate-400">
                          Tài xế lái hộ
                        </p>
                        {ride.driver ? (
                          <>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-900">
                                {ride.driver.fullName}
                              </p>
                              {ride.driver.licenseClass ? (
                                <LicenseClassBadge
                                  licenseClass={ride.driver.licenseClass}
                                  short
                                />
                              ) : null}
                            </div>
                            <p className="text-slate-500">
                              <span className="font-mono">
                                {ride.driver.phone}
                              </span>
                              {ride.driver.homeArea
                                ? ` • ${ride.driver.homeArea}`
                                : ""}
                            </p>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <Radio className="h-3.5 w-3.5" />
                            Đang mở trên sàn chung
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => setDetailRideId(ride.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Chi tiết & Nhật ký
                      </button>

                      {!isTerminal ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAssignTarget(ride)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {ride.driver ? "Đổi tài xế / Sàn" : "Gán tài xế"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditTarget(ride)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelTarget(ride)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Hủy
                          </button>
                        </div>
                      ) : ride.status === "COMPLETED" ? (
                        <span className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="size-3.5 shrink-0" />
                          {ride.driverNote || "Đã bàn giao xe"}
                        </span>
                      ) : (
                        <span className="text-xs text-rose-600">
                          {ride.cancelReason}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Live Drivers Status Panel */}
        <aside className="min-w-0 xl:col-span-4 2xl:col-span-3">
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6.5rem)]">
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Users className="h-4 w-4 text-indigo-600" />
                Tài xế trực tuyến
              </h2>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                {
                  sortedDrivers.filter((d) => d.driverStatus === "AVAILABLE")
                    .length
                }{" "}
                rảnh
              </span>
            </div>

            <div className="min-h-0 space-y-2.5 xl:overflow-y-auto">
              {sortedDrivers.map((driver) => {
                const counts = driverRideCounts.get(driver.id) || {
                  active: 0,
                  assigned: 0
                };
                return (
                  <div
                    key={driver.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {driver.fullName}
                        </p>
                        {driver.licenseClass ? (
                          <LicenseClassBadge
                            licenseClass={driver.licenseClass}
                            short
                          />
                        ) : null}
                      </div>
                      <DriverStatusBadge status={driver.driverStatus} />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">
                        {driver.homeArea || "Chưa rõ khu vực"}
                        {driver.experienceYears != null
                          ? ` • ${driver.experienceYears} năm KN`
                          : ""}
                      </span>
                      {counts.assigned > 0 ? (
                        <span className="shrink-0 font-semibold text-blue-700">
                          {counts.assigned} lịch hẹn
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Drawers & Modals */}
      {detailRideId ? (
        <div className="admin-ride-detail contents">
          <RideDetailDrawer
            open
            onClose={() => setDetailRideId(null)}
            ride={rideDetail ?? null}
            loading={detailLoading}
          />
        </div>
      ) : null}

      <AssignDriverModal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        ride={assignTarget}
        drivers={drivers}
        driverRideCounts={driverRideCounts}
      />

      <CreateRideModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        editingRide={editTarget}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await cancelMutation.mutateAsync({ rideId: cancelTarget.id, reason });
        }}
        title={`Hủy cuốc ${cancelTarget?.code || ""}`}
        description="Cuốc lái hộ sẽ chuyển sang trạng thái Đã hủy và giải phóng tài xế (nếu đang gán)."
        confirmLabel="Xác nhận hủy cuốc"
        requireReason
        reasonLabel="Lý do hủy cuốc"
        reasonPlaceholder="VD: Người nhà khách đến lái thay, khách đổi lịch..."
        loading={cancelMutation.isPending}
      />
    </div>
  );
}
