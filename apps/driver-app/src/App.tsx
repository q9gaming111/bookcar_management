import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LogOut, ShieldAlert } from "lucide-react";
import { ToastProvider } from "@bookcar/ui";
import { DriverLayout } from "./components/DriverLayout";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { HistoryPage } from "./pages/HistoryPage";
import { LoginPage } from "./pages/LoginPage";
import { MyRidesPage } from "./pages/MyRidesPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RidePoolPage } from "./pages/RidePoolPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1
    }
  }
});

function DriverRoutes() {
  const { user, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang tải Cổng Tài xế...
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

  if (user.role !== "DRIVER") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            Tài khoản này thuộc Cổng Điều Phối
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Ứng dụng này chỉ dành cho tài khoản Tài xế. Vui lòng mở Cổng Điều
            Phối (Admin App) hoặc đăng xuất để đổi tài khoản tài xế.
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
      <Route element={<DriverLayout />}>
        <Route path="/" element={<MyRidesPage />} />
        <Route path="/pool" element={<RidePoolPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/profile" element={<ProfilePage />} />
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
            <DriverRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
