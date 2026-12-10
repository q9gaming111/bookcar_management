import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Car,
  ClipboardList,
  History,
  Radio,
  User,
  Wifi,
  WifiOff
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { LICENSE_CLASS_META } from "@bookcar/shared";
import { useToast } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { useRealtimeSync } from "../hooks/useRealtimeSync";
import { repo } from "../lib/repo";

export function DriverLayout() {
  const { user, setLocalUser } = useAuth();
  const toast = useToast();
  const realtimeStatus = useRealtimeSync();

  const { data: poolRides = [] } = useQuery({
    queryKey: ["rides", "pool"],
    queryFn: () => repo.listRides({ scope: "pool" }),
    enabled: Boolean(user)
  });

  const statusMutation = useMutation({
    mutationFn: (next: "AVAILABLE" | "OFFLINE") => repo.setMyDriverStatus(next),
    onSuccess: (updated) => {
      setLocalUser(updated);
      toast.success(
        updated.driverStatus === "AVAILABLE"
          ? "Đã bật trạng thái Sẵn sàng nhận cuốc lái hộ"
          : "Đã chuyển sang trạng thái Nghỉ"
      );
    },
    onError: (err) => {
      toast.error(
        "Không thể đổi trạng thái",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  if (!user) return null;

  const isOnTrip = user.driverStatus === "ON_TRIP";
  const isAvailable = user.driverStatus === "AVAILABLE";
  const licenseInfo = user.licenseClass
    ? LICENSE_CLASS_META[user.licenseClass]
    : null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-slate-50 shadow-sm sm:border-x sm:border-slate-200">
      {/* Sticky Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-sm font-bold text-slate-900">
                {user.fullName}
              </p>
              <span
                title={
                  realtimeStatus === "connected"
                    ? "Đã kết nối trực tiếp"
                    : "Đang kết nối lại..."
                }
                className={`inline-flex items-center ${
                  realtimeStatus === "connected"
                    ? "text-emerald-600"
                    : "text-amber-500"
                }`}
              >
                {realtimeStatus === "connected" ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {licenseInfo
                ? `${licenseInfo.label} (${licenseInfo.canDriveManual ? "MT & AT" : "Chỉ AT"})`
                : "Chưa cập nhật bằng lái"}
              {user.homeArea ? ` • ${user.homeArea}` : ""}
            </p>
          </div>

          {isOnTrip ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
              <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
              Đang lái hộ
            </span>
          ) : (
            <button
              type="button"
              disabled={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate(isAvailable ? "OFFLINE" : "AVAILABLE")
              }
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                isAvailable
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isAvailable ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {isAvailable ? "Sẵn sàng" : "Đang nghỉ"}
            </button>
          )}
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex-1 px-4 pb-24 pt-4">
        <Outlet />
      </main>

      {/* Fixed Bottom Tab Bar */}
      <nav
        aria-label="Điều hướng tài xế"
        className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-slate-200 bg-white/95 backdrop-blur"
      >
        <div className="grid grid-cols-4">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex min-h-[60px] flex-col items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold transition-colors ${
                isActive
                  ? "text-blue-600"
                  : "text-slate-500 hover:text-slate-800"
              }`
            }
          >
            <Car className="h-5 w-5" />
            <span>Cuốc của tôi</span>
          </NavLink>

          <NavLink
            to="/pool"
            className={({ isActive }) =>
              `relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold transition-colors ${
                isActive
                  ? "text-blue-600"
                  : "text-slate-500 hover:text-slate-800"
              }`
            }
          >
            <div className="relative">
              <Radio className="h-5 w-5" />
              {poolRides.length > 0 ? (
                <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {poolRides.length}
                </span>
              ) : null}
            </div>
            <span>Sàn cuốc</span>
          </NavLink>

          <NavLink
            to="/history"
            className={({ isActive }) =>
              `flex min-h-[60px] flex-col items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold transition-colors ${
                isActive
                  ? "text-blue-600"
                  : "text-slate-500 hover:text-slate-800"
              }`
            }
          >
            <History className="h-5 w-5" />
            <span>Lịch sử</span>
          </NavLink>

          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex min-h-[60px] flex-col items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold transition-colors ${
                isActive
                  ? "text-blue-600"
                  : "text-slate-500 hover:text-slate-800"
              }`
            }
          >
            <User className="h-5 w-5" />
            <span>Tài khoản</span>
          </NavLink>
        </div>
      </nav>

      {/* Hidden icon reference to keep ClipboardList ready if needed */}
      <span className="sr-only">
        <ClipboardList className="h-4 w-4" />
      </span>
    </div>
  );
}
