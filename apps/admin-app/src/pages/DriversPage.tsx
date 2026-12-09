import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Plus, Unlock, Users } from "lucide-react";
import {
  createDriverSchema,
  updateDriverSchema,
  type Profile,
  type VehicleType
} from "@bookcar/shared";
import {
  DriverStatusBadge,
  EmptyState,
  Modal,
  VehicleTypeBadge,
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
  const [vehicleType, setVehicleType] = useState<VehicleType>("SEDAN_4");
  const [vehicleModel, setVehicleModel] = useState("");
  const [licensePlate, setLicensePlate] = useState("");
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
    setVehicleType("SEDAN_4");
    setVehicleModel("");
    setLicensePlate("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (driver: Profile) => {
    setEditing(driver);
    setFullName(driver.fullName);
    setPhone(driver.phone);
    setPassword("");
    setVehicleType(driver.vehicleType || "SEDAN_4");
    setVehicleModel(driver.vehicleModel || "");
    setLicensePlate(driver.licensePlate || "");
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const parsed = updateDriverSchema.safeParse({
          fullName,
          phone,
          vehicleType,
          vehicleModel,
          licensePlate,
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
        vehicleType,
        vehicleModel,
        licensePlate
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            Quản lý Tài xế & Đội xe
          </h1>
          <p className="text-xs text-slate-500">
            Tạo tài khoản, cập nhật thông tin xe, đặt lại mật khẩu và theo dõi
            trạng thái tài xế
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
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
          description="Thêm tài khoản tài xế đầu tiên để bắt đầu điều phối."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tài xế</th>
                  <th className="px-4 py-3">Phương tiện</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Hoàn thành</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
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
                      <div className="flex items-center gap-2">
                        {d.vehicleType ? (
                          <VehicleTypeBadge vehicleType={d.vehicleType} short />
                        ) : null}
                        <div>
                          <p className="font-mono font-bold text-slate-800">
                            {d.licensePlate || "—"}
                          </p>
                          <p className="text-slate-500">
                            {d.vehicleModel || "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <DriverStatusBadge status={d.driverStatus} />
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                      {completedCounts.get(d.id) || 0} chuyến
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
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
        title={editing ? `Cập nhật tài xế ${editing.fullName}` : "Thêm tài xế mới"}
        subtitle={
          editing
            ? "Để trống ô mật khẩu nếu không muốn đặt lại mật khẩu"
            : "Tài xế sẽ đăng nhập bằng Số điện thoại & Mật khẩu trên Cổng Tài Xế"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại xe
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="SEDAN_4">Xe 4 chỗ</option>
                <option value="SUV_7">Xe 7 chỗ</option>
                <option value="VAN_16">Xe 16 chỗ</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dòng xe <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Toyota Vios"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Biển số <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={licensePlate}
                onChange={(e) => setLicensePlate(e.target.value)}
                placeholder="51K-123.45"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {formError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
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
