import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileText,
  MapPin,
  Navigation,
  Phone,
  Radio,
  Undo2
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  ACTIVE_EXECUTION_STATUSES,
  COMPLETION_NOTE_PRESETS,
  HANDOVER_CHECKLIST_PRESETS,
  buildGoogleMapsUrl,
  buildTelUrl,
  formatRideTime,
  formatVnd,
  getNextDriverAction,
  type Ride,
  type RideStatus
} from "@bookcar/shared";
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  PaymentMethodBadge,
  RideDetailDrawer,
  RideStatusBadge,
  ServiceTypeBadge,
  TransmissionBadge,
  VehicleTypeBadge,
  useToast
} from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

function appendPresetChip(current: string, preset: string): string {
  const trimmed = current.trim();
  if (!trimmed) return preset;
  if (trimmed.includes(preset)) return trimmed;
  return `${trimmed}; ${preset}`;
}

export function MyRidesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { refreshProfile } = useAuth();

  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);
  const [releaseTarget, setReleaseTarget] = useState<Ride | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<Ride | null>(null);
  const [vehicleConditionNote, setVehicleConditionNote] = useState("");
  const [completeTarget, setCompleteTarget] = useState<Ride | null>(null);
  const [driverNote, setDriverNote] = useState("");

  const { data: myRides = [], isLoading } = useQuery({
    queryKey: ["rides", "mine"],
    queryFn: () => repo.listRides({ scope: "mine" })
  });

  const { data: rideDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["ride-detail", selectedRideId],
    queryFn: () => repo.getRideById(selectedRideId!),
    enabled: Boolean(selectedRideId)
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["rides"] }),
      queryClient.invalidateQueries({ queryKey: ["ride-detail"] }),
      refreshProfile()
    ]);
  };

  const advanceMutation = useMutation({
    mutationFn: ({
      rideId,
      nextStatus,
      note,
      conditionNote
    }: {
      rideId: string;
      nextStatus: RideStatus;
      note?: string;
      conditionNote?: string;
    }) => repo.advanceRideStatus(rideId, nextStatus, note, conditionNote),
    onSuccess: async (updated) => {
      await invalidateAll();
      setHandoverTarget(null);
      setVehicleConditionNote("");
      setCompleteTarget(null);
      setDriverNote("");
      const label =
        updated.status === "EN_ROUTE_PICKUP"
          ? "Đã chuyển sang Đang đến điểm nhận xe"
          : updated.status === "IN_PROGRESS"
            ? "Đã nhận xe khách • Chúc bạn lái hộ an toàn!"
            : "Đã bàn giao xe & hoàn thành chuyến!";
      toast.success(label, `Mã cuốc ${updated.code}`);
    },
    onError: (err) => {
      toast.error(
        "Không thể cập nhật trạng thái",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  const releaseMutation = useMutation({
    mutationFn: ({ rideId, reason }: { rideId: string; reason: string }) =>
      repo.releaseRide(rideId, reason),
    onSuccess: async (updated) => {
      await invalidateAll();
      setReleaseTarget(null);
      toast.info("Đã nhả cuốc về Sàn chung", `Mã cuốc ${updated.code}`);
    },
    onError: (err) => {
      toast.error(
        "Không thể nhả cuốc",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  const { pinnedRide, upcomingRides, hasActiveExecution } = useMemo(() => {
    const active = myRides.filter(
      (r) => r.status !== "COMPLETED" && r.status !== "CANCELLED"
    );
    const executing = active.find((r) =>
      ACTIVE_EXECUTION_STATUSES.includes(r.status)
    );

    const assignedSorted = active
      .filter((r) => r.status === "ASSIGNED")
      .sort((a, b) => {
        const ta = a.scheduledAt
          ? new Date(a.scheduledAt).getTime()
          : new Date(a.createdAt).getTime();
        const tb = b.scheduledAt
          ? new Date(b.scheduledAt).getTime()
          : new Date(b.createdAt).getTime();
        return ta - tb;
      });

    if (executing) {
      return {
        pinnedRide: executing,
        upcomingRides: assignedSorted,
        hasActiveExecution: true
      };
    }

    return {
      pinnedRide: assignedSorted[0] ?? null,
      upcomingRides: assignedSorted.slice(1),
      hasActiveExecution: false
    };
  }, [myRides]);

  const handlePrimaryAction = (ride: Ride) => {
    const next = getNextDriverAction(ride.status);
    if (!next) return;
    if (next.nextStatus === "IN_PROGRESS") {
      setVehicleConditionNote(ride.vehicleConditionNote || "");
      setHandoverTarget(ride);
      return;
    }
    if (next.nextStatus === "COMPLETED") {
      setDriverNote("");
      setCompleteTarget(ride);
      return;
    }
    advanceMutation.mutate({ rideId: ride.id, nextStatus: next.nextStatus });
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {pinnedRide ? (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {ACTIVE_EXECUTION_STATUSES.includes(pinnedRide.status)
                ? "Cuốc lái hộ đang thực hiện"
                : "Cuốc sắp chạy"}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedRideId(pinnedRide.id)}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Xem chi tiết & nhật ký
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border-2 border-blue-500/30 bg-white shadow-sm">
            {/* Card top bar */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-blue-50/60 px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-800">
                  {pinnedRide.code}
                </span>
                <RideStatusBadge status={pinnedRide.status} />
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs">
                <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
                {formatRideTime(pinnedRide.scheduledAt, pinnedRide.isScheduled)}
              </span>
            </div>

            <div className="space-y-4 p-4">
              {/* Customer Vehicle Card */}
              <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                    <Car className="h-4 w-4 text-indigo-600" />
                    <span>
                      {pinnedRide.customerVehicleModel || "Xe của khách hàng"}
                    </span>
                  </div>
                  {pinnedRide.customerLicensePlate ? (
                    <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-extrabold text-slate-900 shadow-2xs">
                      {pinnedRide.customerLicensePlate}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <ServiceTypeBadge
                    serviceType={pinnedRide.serviceType}
                    short
                  />
                  <VehicleTypeBadge
                    vehicleType={pinnedRide.vehicleType}
                    short
                  />
                  <TransmissionBadge
                    transmission={pinnedRide.transmission}
                    short
                  />
                </div>
                {pinnedRide.vehicleConditionNote ? (
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-900">
                    <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Tình trạng lúc nhận:</strong>{" "}
                      {pinnedRide.vehicleConditionNote}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Route */}
              <div className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <MapPin className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-slate-500">
                      ĐIỂM NHẬN XE KHÁCH
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {pinnedRide.pickupAddress}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                    <Navigation className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-slate-500">
                      ĐIỂM TRẢ XE / ĐIỂM ĐẾN
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {pinnedRide.dropoffAddress}
                    </p>
                  </div>
                </div>
              </div>

              {/* Customer + 1-tap Call & Maps */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {pinnedRide.customerName}
                  </p>
                  <p className="font-mono text-xs text-slate-600">
                    {pinnedRide.customerPhone}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={buildTelUrl(pinnedRide.customerPhone)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Phone className="h-4 w-4" />
                    Gọi khách
                  </a>
                  <a
                    href={buildGoogleMapsUrl(
                      pinnedRide.status === "IN_PROGRESS"
                        ? pinnedRide.dropoffAddress
                        : pinnedRide.pickupAddress
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-blue-700 hover:bg-blue-50"
                  >
                    {pinnedRide.status === "IN_PROGRESS"
                      ? "Đường trả xe"
                      : "Đến xe khách"}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              {pinnedRide.note ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{pinnedRide.note}</span>
                </div>
              ) : null}

              {/* Fare */}
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <PaymentMethodBadge method={pinnedRide.paymentMethod} />
                <p className="text-lg font-extrabold tabular-nums text-slate-900">
                  {formatVnd(pinnedRide.fareAmount)}
                </p>
              </div>

              {/* Primary Action CTA */}
              {(() => {
                const action = getNextDriverAction(pinnedRide.status);
                if (!action) return null;
                return (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={advanceMutation.isPending}
                      onClick={() => handlePrimaryAction(pinnedRide)}
                      className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold shadow-sm transition-colors disabled:opacity-60 ${action.buttonClass}`}
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      {advanceMutation.isPending
                        ? "Đang cập nhật..."
                        : action.label}
                    </button>

                    {pinnedRide.status === "ASSIGNED" ? (
                      <button
                        type="button"
                        onClick={() => setReleaseTarget(pinnedRide)}
                        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <Undo2 className="h-4 w-4" />
                        Nhả cuốc về sàn chung
                      </button>
                    ) : null}
                  </div>
                );
              })()}
            </div>
          </div>
        </section>
      ) : (
        <EmptyState
          icon={<Car className="h-6 w-6" />}
          title="Chưa có cuốc lái hộ nào đang nhận"
          description="Mở Sàn cuốc để nhận cuốc lái hộ mới từ điều phối hoặc chờ cuốc được gán trực tiếp."
          action={
            <Link
              to="/pool"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Radio className="h-4 w-4" />
              Mở Sàn cuốc
            </Link>
          }
        />
      )}

      {/* Upcoming / Scheduled Rides */}
      {upcomingRides.length > 0 ? (
        <section>
          <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            Lịch hẹn / Cuốc đã nhận ({upcomingRides.length})
          </h2>
          <div className="space-y-2.5">
            {upcomingRides.map((ride) => (
              <div
                key={ride.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {formatRideTime(ride.scheduledAt, ride.isScheduled)}
                    </span>
                    <span className="font-mono text-xs text-slate-500">
                      {ride.code}
                    </span>
                  </div>
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {formatVnd(ride.fareAmount)}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <ServiceTypeBadge serviceType={ride.serviceType} short />
                  <TransmissionBadge transmission={ride.transmission} short />
                  {ride.customerVehicleModel || ride.customerLicensePlate ? (
                    <span className="font-semibold text-slate-800">
                      {ride.customerVehicleModel || "Xe khách"}
                      {ride.customerLicensePlate
                        ? ` (${ride.customerLicensePlate})`
                        : ""}
                    </span>
                  ) : null}
                </div>

                <div className="mt-2 space-y-1 text-xs text-slate-700">
                  <p className="truncate font-medium">
                    <span className="text-emerald-600">● </span>
                    {ride.pickupAddress}
                  </p>
                  <p className="truncate font-medium">
                    <span className="text-rose-600">● </span>
                    {ride.dropoffAddress}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedRideId(ride.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Chi tiết
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReleaseTarget(ride)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Nhả cuốc
                    </button>
                    {!hasActiveExecution ? (
                      <button
                        type="button"
                        disabled={advanceMutation.isPending}
                        onClick={() =>
                          advanceMutation.mutate({
                            rideId: ride.id,
                            nextStatus: "EN_ROUTE_PICKUP"
                          })
                        }
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        Đến nhận xe
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Release Ride Dialog */}
      <ConfirmDialog
        open={Boolean(releaseTarget)}
        onClose={() => setReleaseTarget(null)}
        onConfirm={async (reason) => {
          if (!releaseTarget) return;
          await releaseMutation.mutateAsync({
            rideId: releaseTarget.id,
            reason
          });
        }}
        title={`Nhả cuốc ${releaseTarget?.code || ""}`}
        description="Cuốc lái hộ sẽ được đưa lại về Sàn cuốc chung để tài xế khác nhận hoặc điều phối phân công lại."
        confirmLabel="Xác nhận nhả cuốc"
        requireReason
        reasonLabel="Lý do nhả cuốc"
        reasonPlaceholder="VD: Kẹt xe không kịp đến điểm nhận xe, có việc đột xuất..."
        loading={releaseMutation.isPending}
      />

      {/* Vehicle Handover Modal (EN_ROUTE_PICKUP -> IN_PROGRESS) */}
      <Modal
        open={Boolean(handoverTarget)}
        onClose={() => setHandoverTarget(null)}
        title={`Xác nhận nhận xe khách • ${handoverTarget?.code || ""}`}
        subtitle={
          handoverTarget
            ? `${handoverTarget.customerVehicleModel || "Xe khách"}${
                handoverTarget.customerLicensePlate
                  ? ` (${handoverTarget.customerLicensePlate})`
                  : ""
              }`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-700">
              Chọn nhanh biên bản kiểm tra xe trước khi lái:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {HANDOVER_CHECKLIST_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setVehicleConditionNote((cur) =>
                      appendPresetChip(cur, preset)
                    )
                  }
                  className="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-medium text-purple-800 hover:bg-purple-100"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Ghi chú tình trạng xe lúc nhận (khuyến nghị)
            </label>
            <textarea
              rows={3}
              value={vehicleConditionNote}
              onChange={(e) => setVehicleConditionNote(e.target.value)}
              placeholder="VD: Xe nguyên vẹn, không trầy xước, ODO 32.450km, đã chụp 4 góc xe..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setHandoverTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={advanceMutation.isPending}
              onClick={() => {
                if (!handoverTarget) return;
                advanceMutation.mutate({
                  rideId: handoverTarget.id,
                  nextStatus: "IN_PROGRESS",
                  conditionNote: vehicleConditionNote.trim() || undefined
                });
              }}
              className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {advanceMutation.isPending
                ? "Đang xác nhận..."
                : "Xác nhận nhận xe & Bắt đầu lái"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Complete Ride Modal with quick handover chips */}
      <Modal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title={`Bàn giao xe & Hoàn thành ${completeTarget?.code || ""}`}
        subtitle={
          completeTarget
            ? `Khách ${completeTarget.customerName} • ${formatVnd(
                completeTarget.fareAmount
              )}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-700">
              Chọn nhanh ghi chú bàn giao xe:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {COMPLETION_NOTE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setDriverNote((cur) => appendPresetChip(cur, preset))
                  }
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Ghi chú bàn giao & thanh toán (không bắt buộc)
            </label>
            <textarea
              rows={3}
              value={driverNote}
              onChange={(e) => setDriverNote(e.target.value)}
              placeholder="VD: Đã đậu xe gọn vào hầm, bàn giao chìa khóa tận tay khách, đã thu đủ tiền mặt..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompleteTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={advanceMutation.isPending}
              onClick={() => {
                if (!completeTarget) return;
                advanceMutation.mutate({
                  rideId: completeTarget.id,
                  nextStatus: "COMPLETED",
                  note: driverNote.trim() || undefined
                });
              }}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {advanceMutation.isPending
                ? "Đang hoàn thành..."
                : "Xác nhận bàn giao & Hoàn thành"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Ride Detail Drawer */}
      <RideDetailDrawer
        open={Boolean(selectedRideId)}
        onClose={() => setSelectedRideId(null)}
        ride={rideDetail ?? null}
        loading={detailLoading}
      />
    </div>
  );
}
