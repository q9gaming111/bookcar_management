import { useState, type FormEvent } from "react";
import { Car, KeyRound, LogOut, Phone, ShieldCheck, User } from "lucide-react";
import { VEHICLE_TYPE_META, changePasswordSchema } from "@bookcar/shared";
import { DriverStatusBadge, useToast } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const toast = useToast();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse({
      newPassword,
      confirmPassword
    });
    if (!parsed.success) {
      toast.error(
        "Mật khẩu chưa hợp lệ",
        parsed.error.issues[0]?.message || undefined
      );
      return;
    }

    setSaving(true);
    try {
      await repo.changePassword(parsed.data.newPassword);
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Đã đổi mật khẩu thành công");
    } catch (err) {
      toast.error(
        "Không thể đổi mật khẩu",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-base font-bold text-slate-900">Tài khoản tài xế</h1>

      {/* Driver Info Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <User className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">
                {user.fullName}
              </p>
              <p className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-500">
                <Phone className="h-3.5 w-3.5" />
                {user.phone}
              </p>
            </div>
          </div>
          <DriverStatusBadge status={user.driverStatus} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">Biển số xe</p>
            <p className="mt-1 font-mono text-sm font-bold text-slate-900">
              {user.licensePlate || "—"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">Loại xe</p>
            <p className="mt-1 flex items-center gap-1 text-sm font-bold text-slate-900">
              <Car className="h-4 w-4 text-blue-600" />
              {user.vehicleType
                ? VEHICLE_TYPE_META[user.vehicleType].label
                : "—"}
            </p>
          </div>
          <div className="col-span-2 rounded-xl bg-slate-50 p-3">
            <p className="text-slate-500">Dòng xe</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {user.vehicleModel || "Chưa cập nhật"}
            </p>
          </div>
        </div>
      </div>

      {/* Mode Badge */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <span className="flex items-center gap-2 font-medium text-slate-600">
          <ShieldCheck className="h-4 w-4 text-blue-600" />
          Chế độ kết nối dữ liệu
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 font-bold ${
            repo.isDemoMode
              ? "bg-amber-100 text-amber-800"
              : "bg-emerald-100 text-emerald-800"
          }`}
        >
          {repo.isDemoMode ? "Demo Bridge (:4000)" : "Supabase Cloud"}
        </span>
      </div>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <KeyRound className="h-4 w-4 text-slate-500" />
          Đổi mật khẩu
        </h2>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Mật khẩu mới
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Tối thiểu 6 ký tự"
            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Xác nhận mật khẩu mới
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="h-10 w-full rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? "Đang lưu..." : "Cập nhật mật khẩu"}
        </button>
      </form>

      {/* Sign Out */}
      <button
        type="button"
        onClick={() => void signOut()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white text-sm font-bold text-rose-600 hover:bg-rose-50"
      >
        <LogOut className="h-4 w-4" />
        Đăng xuất
      </button>
    </div>
  );
}
