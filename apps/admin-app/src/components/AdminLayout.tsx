import { useEffect, useRef, useState } from "react";
import {
  Car,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Plus,
  Users,
  Wifi,
  WifiOff,
  X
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
  const [navOpen, setNavOpen] = useState(false);
  const navDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) navDialog.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  if (!user) return null;

  const navItems = [
    { to: "/", label: "Bảng điều phối", icon: LayoutDashboard, end: true },
    { to: "/drivers", label: "Quản lý Tài xế", icon: Users, end: false },
    { to: "/routes", label: "Gói & Tuyến lái hộ", icon: Map, end: false }
  ];

  const sidebar = (mobile: boolean) => (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <Car className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold tracking-tight text-slate-900">
            BookCar Lái Hộ
          </p>
          <p className="truncate text-[11px] font-medium text-indigo-600">
            Cổng Điều Phối Tài Xế
          </p>
        </div>
        {mobile ? (
          <button
            type="button"
            onClick={() => navDialog.current?.close()}
            aria-label="Đóng điều hướng"
            className="grid size-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {!mobile ? (
        <div className="shrink-0 p-4">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tạo cuốc mới
          </button>
        </div>
      ) : null}

      <nav
        aria-label="Điều hướng chính"
        className={`min-h-0 flex-1 space-y-1 overflow-y-auto px-3 ${mobile ? "py-3" : ""}`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={mobile ? () => navDialog.current?.close() : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`
              }
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-slate-200 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs">
          <span className="font-medium text-slate-600">
            {repo.isConfigured ? "Supabase" : "Chưa cấu hình"}
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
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
              <p className="truncate font-mono text-[11px] text-slate-500">
                {user.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (mobile) navDialog.current?.close();
                void signOut();
              }}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="size-4" aria-hidden="true" />
              {mobile ? "Đăng xuất" : null}
            </button>
          </div>
        </div>
    </>
  );

  return (
    <div className="admin-layout flex min-h-dvh bg-slate-50">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col self-start border-r border-slate-200 bg-white lg:flex">
        {sidebar(false)}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur sm:gap-3 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => {
                navDialog.current?.showModal();
                setNavOpen(true);
              }}
              aria-label="Mở điều hướng"
              aria-haspopup="dialog"
              aria-expanded={navOpen}
              aria-controls="admin-nav-drawer"
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white sm:size-8">
              <Car className="size-4" aria-hidden="true" />
            </div>
            <span className="truncate text-sm font-extrabold text-slate-900">
              BookCar Lái Hộ
            </span>
          </div>

          <div className="hidden min-w-0 items-center gap-2 text-xs text-slate-500 lg:flex">
            <span className="shrink-0 font-semibold whitespace-nowrap text-slate-700">
              Hệ thống điều phối dịch vụ lái xe hộ
            </span>
            <span>•</span>
            <span className="truncate">Cập nhật trực tiếp theo thời gian thực</span>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-bold whitespace-nowrap text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tạo cuốc mới
          </button>
        </header>

        <main className="min-w-0 flex-1 p-3 sm:p-4 lg:p-6">
          <Outlet context={{ openCreateRide: () => setCreateOpen(true) }} />
        </main>
      </div>

      <dialog
        id="admin-nav-drawer"
        ref={navDialog}
        aria-label="Điều hướng chính"
        onClose={() => setNavOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-80 max-w-[calc(100%_-_2rem)] overflow-hidden bg-white text-slate-900 shadow-2xl backdrop:bg-slate-900/50 lg:hidden"
      >
        <div className="flex h-full flex-col">{sidebar(true)}</div>
      </dialog>

      <CreateRideModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
