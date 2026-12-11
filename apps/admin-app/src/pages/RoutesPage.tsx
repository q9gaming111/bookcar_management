import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Map, Pencil, Plus, Trash2 } from "lucide-react";
import {
  formatVnd,
  routePresetSchema,
  type RoutePreset,
  type ServiceType,
  type TransmissionType,
  type VehicleType
} from "@bookcar/shared";
import {
  EmptyState,
  Modal,
  ServiceTypeBadge,
  TransmissionBadge,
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
  const [serviceType, setServiceType] = useState<ServiceType>("AFTER_PARTY");
  const [pickupDefault, setPickupDefault] = useState("");
  const [dropoffDefault, setDropoffDefault] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("SEDAN_4");
  const [transmission, setTransmission] =
    useState<TransmissionType>("AUTOMATIC");
  const [defaultFare, setDefaultFare] = useState("250000");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: routes = [], isLoading } = useQuery({
    queryKey: ["routes", "all"],
    queryFn: () => repo.listRoutePresets(true)
  });

  const openCreate = () => {
    setEditing(null);
    setName("");
    setServiceType("AFTER_PARTY");
    setPickupDefault("");
    setDropoffDefault("");
    setVehicleType("SEDAN_4");
    setTransmission("AUTOMATIC");
    setDefaultFare("250000");
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rt: RoutePreset) => {
    setEditing(rt);
    setName(rt.name);
    setServiceType(rt.serviceType);
    setPickupDefault(rt.pickupDefault);
    setDropoffDefault(rt.dropoffDefault);
    setVehicleType(rt.vehicleType);
    setTransmission(rt.transmission);
    setDefaultFare(String(rt.defaultFare));
    setFormError(null);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsed = routePresetSchema.safeParse({
        name,
        serviceType,
        pickupDefault,
        dropoffDefault,
        vehicleType,
        transmission,
        defaultFare: Number(defaultFare)
      });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message || "Thông tin gói / tuyến chưa hợp lệ."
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
        editing
          ? "Đã cập nhật gói & tuyến lái hộ"
          : "Đã thêm gói & tuyến lái hộ mới"
      );
      setModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        err instanceof Error ? err.message : "Không thể lưu gói / tuyến."
      );
    }
  });

  const toggleMutation = useMutation({
    mutationFn: (rt: RoutePreset) =>
      repo.updateRoutePreset(rt.id, { isActive: !rt.isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["routes"] });
      toast.info("Đã cập nhật trạng thái hiển thị gói");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => repo.deleteRoutePreset(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["routes"] });
      toast.info("Đã xóa gói & tuyến lái hộ");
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
            Bảng giá gói & tuyến lái hộ
          </h1>
          <p className="text-xs text-slate-500">
            Cấu hình sẵn các gói lái hộ (sau tiệc, nội thành, đi tỉnh, giao nhận
            xe) để lên cuốc nhanh trong 1 click
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold whitespace-nowrap text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Thêm gói mới
        </button>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : routes.length === 0 ? (
        <EmptyState
          icon={<Map className="h-6 w-6" />}
          title="Chưa có gói & tuyến lái hộ nào"
          description="Thêm các gói hay chạy (VD: Sau tiệc nội thành, đi tỉnh, giao xe bảo dưỡng) để lên cuốc nhanh."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div
            role="region"
            aria-label="Danh sách gói và tuyến lái hộ"
            tabIndex={0}
            className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500"
          >
            <table className="w-full min-w-[46rem] text-left text-xs wrap-anywhere">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Tên gói / tuyến</th>
                  <th scope="col" className="px-4 py-3">Dịch vụ</th>
                  <th scope="col" className="px-4 py-3">Nhận xe → Trả xe mặc định</th>
                  <th scope="col" className="px-4 py-3">Xe khách</th>
                  <th scope="col" className="px-4 py-3 text-right">Phí mặc định</th>
                  <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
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
                    <td className="px-4 py-3">
                      <ServiceTypeBadge serviceType={rt.serviceType} short />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <p>{rt.pickupDefault}</p>
                      <p className="text-slate-400">→ {rt.dropoffDefault}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <VehicleTypeBadge vehicleType={rt.vehicleType} short />
                        <TransmissionBadge
                          transmission={rt.transmission}
                          short
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold whitespace-nowrap tabular-nums text-slate-900">
                      {formatVnd(rt.defaultFare)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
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
                          aria-label="Xóa gói"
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
        title={
          editing ? "Sửa gói & tuyến lái hộ" : "Thêm gói & tuyến lái hộ mới"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3.5 [&_select]:min-w-0">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên gói / tuyến <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Lái hộ sau tiệc nội thành (dưới 10km • AT)"
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Loại dịch vụ
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ServiceType)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="AFTER_PARTY">Lái hộ sau tiệc</option>
              <option value="CITY_TRIP">Lái hộ nội thành</option>
              <option value="LONG_DISTANCE">Lái hộ đi tỉnh</option>
              <option value="CAR_DELIVERY">Giao nhận xe hộ</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Điểm nhận xe mặc định <span className="text-rose-500">*</span>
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
              Điểm trả xe mặc định <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={dropoffDefault}
              onChange={(e) => setDropoffDefault(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại xe khách
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="SEDAN_4">Xe 4–5 chỗ</option>
                <option value="SUV_7">Xe 7 chỗ / Bán tải</option>
                <option value="VAN_16">Xe 16 chỗ</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hộp số
              </label>
              <select
                value={transmission}
                onChange={(e) =>
                  setTransmission(e.target.value as TransmissionType)
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="AUTOMATIC">Số tự động (AT)</option>
                <option value="MANUAL">Số sàn (MT)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phí mặc định (VND) <span className="text-rose-500">*</span>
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
              {saveMutation.isPending ? "Đang lưu..." : "Lưu gói"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
