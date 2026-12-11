import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, MapPin, Pencil, Plus, Unlock, Users } from "lucide-react";
import {
  LICENSE_CLASS_META,
  createDriverSchema,
  updateDriverSchema,
  type LicenseClass,
  type Profile
} from "@bookcar/shared";
import {
  DriverStatusBadge,
  EmptyState,
  LicenseClassBadge,
  Modal,
  useToast
} from "@bookcar/ui";
import { repo } from "../lib/repo";

export function DriversPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [licenseClass, setLicenseClass] = useState<LicenseClass>("B2");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [experienceYears, setExperienceYears] = useState("3");
  const [homeArea, setHomeArea] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: drivers = [], isLoading } = useQuery({
    queryKey: ["drivers"],
    queryFn: () => repo.listDrivers()
  });

  const { data: rides = [] } = useQuery({
    queryKey: ["rides", "all"],
    queryFn: () => repo.listRides({ scope: "all" })
  });

  const completedCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rides) {
      if (r.driverId && r.status === "COMPLETED") {
        map.set(r.driverId, (map.get(r.driverId) || 0) + 1);
      }
    }
    return map;
  }, [rides]);

  const openCreate = () => {
    setEditing(null);
    setFullName("");
    setPhone("");
    setPassword("");
    setLicenseClass("B2");
    setLicenseNumber("");
    setExperienceYears("3");
    setHomeArea("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (driver: Profile) => {
    setEditing(driver);
    setFullName(driver.fullName);
    setPhone(driver.phone);
    setPassword("");
    setLicenseClass(driver.licenseClass || "B2");
    setLicenseNumber(driver.licenseNumber || "");
    setExperienceYears(
      driver.experienceYears != null ? String(driver.experienceYears) : ""
    );
    setHomeArea(driver.homeArea || "");
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const parsed = updateDriverSchema.safeParse({
          fullName,
          phone,
          licenseClass,
          licenseNumber,
          experienceYears: experienceYears.trim() === "" ? null : experienceYears,
          homeArea,
          newPassword: password.trim() || undefined
        });
        if (!parsed.success) {
          throw new Error(
            parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ."
          );
        }
        return repo.updateDriver(editing.id, parsed.data);
      }

      const parsed = createDriverSchema.safeParse({
        fullName,
        phone,
        password,
        licenseClass,
        licenseNumber,
        experienceYears: experienceYears.trim() === "" ? null : experienceYears,
        homeArea
      });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ."
        );
      }
      return repo.createDriver(parsed.data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["drivers"] });
      toast.success(
        editing ? "Đã cập nhật hồ sơ tài xế" : "Đã tạo tài khoản tài xế mới"
      );
      setModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        err instanceof Error ? err.message : "Không thể lưu tài xế."
      );
    }
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (driver: Profile) =>
      repo.updateDriver(driver.id, { isActive: !driver.isActive }),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ["drivers"] });
      toast.info(
        updated.isActive
          ? `Đã mở khóa tài khoản ${updated.fullName}`
          : `Đã khóa tài khoản ${updated.fullName}`
      );
    },
    onError: (err) => {
      toast.error(
        "Không thể cập nhật trạng thái tài khoản",
        err instanceof Error ? err.message : undefined
      );
    }
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    saveMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            Quản lý Tài xế lái hộ
          </h1>
          <p className="text-xs text-slate-500">
            Tạo tài khoản, quản lý hạng bằng lái (B1/B2/C/D), kinh nghiệm, khu
            vực thường trực và trạng thái sẵn sàng
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold whitespace-nowrap text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Thêm tài xế
        </button>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : drivers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Chưa có tài xế nào"
          description="Thêm tài khoản tài xế lái hộ đầu tiên để bắt đầu điều phối."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div
            role="region"
            aria-label="Danh sách tài xế"
            tabIndex={0}
            className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500"
          >
            <table className="w-full min-w-[44rem] text-left text-xs wrap-anywhere">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Tài xế</th>
                  <th scope="col" className="px-4 py-3">Bằng lái & Kinh nghiệm</th>
                  <th scope="col" className="px-4 py-3">Khu vực thường trực</th>
                  <th scope="col" className="px-4 py-3">Trạng thái</th>
                  <th scope="col" className="px-4 py-3 text-right">Hoàn thành</th>
                  <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.map((d) => (
                  <tr
                    key={d.id}
                    className={d.isActive ? "" : "bg-slate-50/80 opacity-70"}
                  >
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">
                        {d.fullName}
                        {!d.isActive ? (
                          <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            Đã khóa
                          </span>
                        ) : null}
                      </p>
                      <p className="font-mono text-slate-500">{d.phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-start gap-2">
                        {d.licenseClass ? (
                          <LicenseClassBadge licenseClass={d.licenseClass} />
                        ) : (
                          <span className="text-slate-400">Chưa có bằng</span>
                        )}
                        <div>
                          <p className="font-medium text-slate-700">
                            {d.licenseClass
                              ? LICENSE_CLASS_META[d.licenseClass].capability
                              : "—"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {d.experienceYears != null
                              ? `${d.experienceYears} năm kinh nghiệm`
                              : "Chưa rõ KN"}
                            {d.licenseNumber
                              ? ` • GPLX: ${d.licenseNumber}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {d.homeArea ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5 shrink-0 text-slate-400" />
                          {d.homeArea}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <DriverStatusBadge status={d.driverStatus} />
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                      {completedCounts.get(d.id) || 0} chuyến
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          disabled={toggleActiveMutation.isPending}
                          onClick={() => toggleActiveMutation.mutate(d)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                            d.isActive
                              ? "border-rose-200 text-rose-600 hover:bg-rose-50"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          {d.isActive ? (
                            <>
                              <Lock className="h-3.5 w-3.5" /> Khóa
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" /> Mở khóa
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing ? `Cập nhật tài xế ${editing.fullName}` : "Thêm tài xế lái hộ"
        }
        subtitle={
          editing
            ? "Để trống ô mật khẩu nếu không muốn đặt lại mật khẩu"
            : "Tài xế không cần xe riêng — đăng nhập bằng SĐT & Mật khẩu trên Cổng Tài Xế"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3.5 [&_select]:min-w-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Họ tên tài xế <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số điện thoại (đăng nhập){" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901234567"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {editing ? "Đặt lại mật khẩu mới (tùy chọn)" : "Mật khẩu khởi tạo"}{" "}
              {!editing ? <span className="text-rose-500">*</span> : null}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                editing ? "Để trống nếu giữ mật khẩu cũ" : "Tối thiểu 6 ký tự"
              }
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hạng bằng lái <span className="text-rose-500">*</span>
              </label>
              <select
                value={licenseClass}
                onChange={(e) =>
                  setLicenseClass(e.target.value as LicenseClass)
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="B1">B1 — Chỉ số tự động (4–7 chỗ)</option>
                <option value="B2">B2 — Số sàn & tự động (4–7 chỗ)</option>
                <option value="C">C — Số sàn & tự động (4–7 chỗ/bán tải)</option>
                <option value="D">D — Số sàn & tự động (đến 16 chỗ)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kinh nghiệm lái (năm)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="VD: 5"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số GPLX (tùy chọn)
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="VD: 790192004512"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Khu vực thường trực
              </label>
              <input
                type="text"
                value={homeArea}
                onChange={(e) => setHomeArea(e.target.value)}
                placeholder="VD: Quận 1, Bình Thạnh"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {formError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saveMutation.isPending
                ? "Đang lưu..."
                : editing
                  ? "Lưu thay đổi"
                  : "Tạo tài xế"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
