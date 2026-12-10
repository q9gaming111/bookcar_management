import { useState } from "react";
import {
  Car,
  LayoutDashboard,
  LogOut,
  Map,
  Plus,
  Users,
  Wifi,
  WifiOff
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useRealtimeSync } from "../hooks/useRealtimeSync";
import { repo } from "../lib/repo";
import { CreateRideModal } from "./CreateRideModal";

export function AdminLayout() {
  const { user, signOut } = useAuth();
  const realtimeStatus = useRealtimeSync();
  const [createOpen, setCreateOpen] = useState(false);

  if (!user) return null;

  const navItems = [
    { to: "/", label: "Bảng điều phối", icon: LayoutDashboard, end: true },
    { to: "/drivers", label: "Quản lý Tài xế", icon: Users, end: false },
    { to: "/routes", label: "Gói & Tuyến lái hộ", icon: Map, end: false }
  ];

  return (
    <div className="flex min-h-dvh bg-slate-50">
      {/* Desktop Left Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col self-start border-r border-slate-200 bg-white lg:flex">
        <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Car className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-slate-900">
              BookCar Lái Hộ
            </p>
            <p className="text-[11px] font-medium text-indigo-600">
              Cổng Điều Phối Tài Xế
            </p>
          </div>
        </div>

        <div className="shrink-0 p-4">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Tạo cuốc mới
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-200 p-4">
          <div className="mb-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="font-medium text-slate-600">
              {repo.isConfigured ? "Supabase" : "Chưa cấu hình"}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                realtimeStatus === "connected"
                  ? "text-emerald-600"
                  : "text-amber-600"
              }`}
            >
              {realtimeStatus === "connected" ? (
                <>
                  <Wifi className="h-3.5 w-3.5" /> Trực tuyến
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" /> Kết nối...
                </>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-900">
                {user.fullName}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {user.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              title="Đăng xuất"
              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (especially for mobile/tablet + quick action) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Car className="h-4 w-4" />
            </div>
            <span className="text-sm font-extrabold text-slate-900">
              BookCar Lái Hộ
            </span>
          </div>

          <nav className="flex items-center gap-1 lg:hidden">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 text-xs text-slate-500 lg:flex">
            <span className="font-semibold text-slate-700">
              Hệ thống điều phối dịch vụ lái xe hộ
            </span>
            <span>•</span>
            <span>Cập nhật trực tiếp theo thời gian thực</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Tạo cuốc mới
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 lg:hidden"
              aria-label="Đăng xuất"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet context={{ openCreateRide: () => setCreateOpen(true) }} />
        </main>
      </div>

      <CreateRideModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
