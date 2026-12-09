import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Map, Pencil, Plus, Trash2 } from "lucide-react";
import {
  formatVnd,
  routePresetSchema,
  type RoutePreset,
  type VehicleType
} from "@bookcar/shared";
import {
  EmptyState,
  Modal,
  VehicleTypeBadge,
  useToast
} from "@bookcar/ui";
import { repo } from "../lib/repo";

export function RoutesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoutePreset | null>(null);
  const [name, setName] = useState("");
  const [pickupDefault, setPickupDefault] = useState("");
  const [dropoffDefault, setDropoffDefault] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("SEDAN_4");
  const [defaultFare, setDefaultFare] = useState("250000");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: routes = [], isLoading } = useQuery({
    queryKey: ["routes", "all"],
    queryFn: () => repo.listRoutePresets(true)
  });

  const openCreate = () => {
    setEditing(null);
    setName("");
    setPickupDefault("");
    setDropoffDefault("");
    setVehicleType("SEDAN_4");
    setDefaultFare("250000");
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rt: RoutePreset) => {
    setEditing(rt);
    setName(rt.name);
    setPickupDefault(rt.pickupDefault);
    setDropoffDefault(rt.dropoffDefault);
    setVehicleType(rt.vehicleType);
    setDefaultFare(String(rt.defaultFare));
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsed = routePresetSchema.safeParse({
        name,
        pickupDefault,
        dropoffDefault,
        vehicleType,
        defaultFare: Number(defaultFare)
      });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message || "Thông tin tuyến chưa hợp lệ."
        );
      }
      if (editing) {
        return repo.updateRoutePreset(editing.id, parsed.data);
      }
      return repo.createRoutePreset(parsed.data);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["routes"] });
      toast.success(
        editing ? "Đã cập nhật tuyến cố định" : "Đã thêm tuyến cố định mới"
      );
      setModalOpen(false);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Không thể lưu tuyến.");
    }
  });

  const toggleMutation = useMutation({
    mutationFn: (rt: RoutePreset) =>
      repo.updateRoutePreset(rt.id, { isActive: !rt.isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["routes"] });
      toast.info("Đã cập nhật trạng thái hiển thị tuyến");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => repo.deleteRoutePreset(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["routes"] });
      toast.info("Đã xóa tuyến cố định");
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
            Bảng giá tuyến cố định
          </h1>
          <p className="text-xs text-slate-500">
            Các tuyến chuẩn giúp điều phối chọn nhanh địa chỉ và giá cước trong
            1 click
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Thêm tuyến mới
        </button>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : routes.length === 0 ? (
        <EmptyState
          icon={<Map className="h-6 w-6" />}
          title="Chưa có tuyến cố định nào"
          description="Thêm các tuyến hay chạy (VD: Sân bay, đi tỉnh) để lên cuốc cực nhanh."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tên tuyến</th>
                  <th className="px-4 py-3">Đón → Trả mặc định</th>
                  <th className="px-4 py-3">Loại xe</th>
                  <th className="px-4 py-3 text-right">Giá mặc định</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {routes.map((rt) => (
                  <tr
                    key={rt.id}
                    className={rt.isActive ? "" : "bg-slate-50/80 opacity-60"}
                  >
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {rt.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <p>{rt.pickupDefault}</p>
                      <p className="text-slate-400">→ {rt.dropoffDefault}</p>
                    </td>
                    <td className="px-4 py-3">
                      <VehicleTypeBadge vehicleType={rt.vehicleType} short />
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold tabular-nums text-slate-900">
                      {formatVnd(rt.defaultFare)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleMutation.mutate(rt)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          {rt.isActive ? "Ẩn" : "Hiện"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(rt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(rt.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1.5 text-rose-600 hover:bg-rose-50"
                          aria-label="Xóa tuyến"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
        title={editing ? "Sửa tuyến cố định" : "Thêm tuyến cố định mới"}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên tuyến <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Nội thành Q1 → Sân bay TSN (4 chỗ)"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm đón mặc định <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={pickupDefault}
              onChange={(e) => setPickupDefault(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm trả mặc định <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={dropoffDefault}
              onChange={(e) => setDropoffDefault(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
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
                Giá mặc định (VND) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                value={defaultFare}
                onChange={(e) => setDefaultFare(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold tabular-nums focus:border-indigo-500 focus:outline-none"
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
              {saveMutation.isPending ? "Đang lưu..." : "Lưu tuyến"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
