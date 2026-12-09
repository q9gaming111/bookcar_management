import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LogOut, ShieldAlert } from "lucide-react";
import { ToastProvider } from "@bookcar/ui";
import { AdminLayout } from "./components/AdminLayout";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DispatchPage } from "./pages/DispatchPage";
import { DriversPage } from "./pages/DriversPage";
import { LoginPage } from "./pages/LoginPage";
import { RoutesPage } from "./pages/RoutesPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1
    }
  }
});

function AdminRoutes() {
  const { user, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang tải Cổng Điều Phối...
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (user.role !== "ADMIN" && user.role !== "DISPATCHER") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            Tài khoản này thuộc Cổng Tài Xế
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Chỉ tài khoản Quản trị viên / Điều phối viên mới truy cập được Cổng
            Điều Phối.
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất & đổi tài khoản
          </button>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<DispatchPage />} />
        <Route path="/drivers" element={<DriversPage />} />
        <Route path="/routes" element={<RoutesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AdminRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
