import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ExternalLink,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  Users
} from "lucide-react";
import {
  createDriverSchema,
  updateDriverSchema,
  type LicenseClass,
  type Profile
} from "@bookcar/shared";
import {
  ConfirmDialog,
  DriverStatusBadge,
  EmptyState,
  LicenseClassBadge,
  Modal,
  useToast
} from "@bookcar/ui";
import { useDialogFocus } from "../hooks/useDialogFocus";
import {
  describeDeleteResult,
  describeDeleteTargets,
  getCccdUrlError,
  getSafeCccdUrl,
  pruneSelection
} from "../lib/drivers";
import { repo } from "../lib/repo";

const CHECKBOX_CLASS =
  "size-4 cursor-pointer rounded accent-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50";

const ROW_ACTION_CLASS =
  "inline-flex size-8 items-center justify-center rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

class FormValidationError extends Error {}

function CccdLink({ driver }: { driver: Profile }) {
  const href = getSafeCccdUrl(driver.cccdUrl);
  if (!href) return <span className="text-slate-400">—</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Mở link CCCD của ${driver.fullName} trong tab mới`}
      title="Mở link CCCD"
      className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
    >
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}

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
  const [cccdUrl, setCccdUrl] = useState("");
  const [cccdError, setCccdError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [deleteTargets, setDeleteTargets] = useState<Profile[]>([]);
  const deleteOpen = deleteTargets.length > 0;

  const cccdInputRef = useRef<HTMLInputElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  const {
    data,
    isLoading,
    isError,
    isFetching,
    refetch: refetchDrivers
  } = useQuery({
    queryKey: ["drivers"],
    queryFn: () => repo.listDrivers()
  });
  const drivers = data ?? [];

  useEffect(() => {
    if (data) setSelectedIds((prev) => pruneSelection(prev, data));
  }, [data]);

  const selectedDrivers = drivers.filter((d) => selectedIds.has(d.id));
  const allSelected =
    drivers.length > 0 && selectedDrivers.length === drivers.length;

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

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
    setCccdUrl("");
    setCccdError(null);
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
    setCccdUrl(driver.cccdUrl || "");
    setCccdError(null);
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
          cccdUrl,
          newPassword: password.trim() || undefined
        });
        if (!parsed.success) {
          throw new FormValidationError(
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
        homeArea,
        cccdUrl
      });
      if (!parsed.success) {
        throw new FormValidationError(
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
      const message =
        err instanceof Error ? err.message : "Không thể lưu tài xế.";
      setFormError(message);
      if (!(err instanceof FormValidationError)) {
        toast.error("Không thể lưu tài xế", message);
      }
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

  const deleteMutation = useMutation({
    mutationFn: (targets: Profile[]) =>
      repo.deleteDrivers(targets.map((d) => d.id)),
    onSuccess: (result, targets) => {
      const deleted = new Set(result.deletedIds);
      queryClient.setQueryData<Profile[]>(["drivers"], (prev) =>
        prev?.filter((d) => !deleted.has(d.id))
      );
      const { variant, title, description } = describeDeleteResult(
        result,
        targets
      );
      toast[variant](title, description);
    },
    onError: (err) => {
      toast.error(
        "Không thể xóa tài xế",
        err instanceof Error ? err.message : undefined
      );
    },
    onSettled: () => {
      setDeleteTargets([]);
      void queryClient.invalidateQueries({ queryKey: ["drivers"] });
    }
  });

  // Locking and deleting both change the auth account, so never run them together.
  const rowActionsDisabled =
    toggleActiveMutation.isPending || deleteMutation.isPending;

  const closeForm = () => {
    if (!saveMutation.isPending) setModalOpen(false);
  };

  const closeDelete = () => {
    if (!deleteMutation.isPending) setDeleteTargets([]);
  };

  useDialogFocus(
    pageRef,
    modalOpen || deleteOpen,
    deleteMutation.isPending,
    addButtonRef
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cccdMessage = getCccdUrlError(cccdUrl);
    setCccdError(cccdMessage);
    if (cccdMessage) {
      cccdInputRef.current?.focus();
      return;
    }
    saveMutation.mutate();
  };

  return (
    <div ref={pageRef} className="space-y-4">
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
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <button
            type="button"
            disabled={selectedDrivers.length === 0 || rowActionsDisabled}
            onClick={() => setDeleteTargets(selectedDrivers)}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold whitespace-nowrap text-white shadow-xs hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Xóa đã chọn ({selectedDrivers.length})
          </button>
          <button
            ref={addButtonRef}
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold whitespace-nowrap text-white shadow-xs hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Plus className="h-4 w-4" />
            Thêm tài xế
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : isError && !data ? (
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Không tải được danh sách tài xế"
          description="Vui lòng kiểm tra kết nối rồi thử lại."
          action={
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void refetchDrivers()}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {isFetching ? "Đang tải..." : "Thử lại"}
            </button>
          }
        />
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
            <table className="w-full min-w-[60rem] text-left text-xs wrap-anywhere">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th scope="col" className="w-10 py-3 pl-4">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả tài xế"
                      className={`${CHECKBOX_CLASS} align-middle`}
                      ref={(el) => {
                        if (el) {
                          el.indeterminate =
                            selectedDrivers.length > 0 && !allSelected;
                        }
                      }}
                      checked={allSelected}
                      disabled={deleteMutation.isPending}
                      onChange={() =>
                        setSelectedIds(
                          new Set(allSelected ? [] : drivers.map((d) => d.id))
                        )
                      }
                    />
                  </th>
                  <th scope="col" className="px-4 py-3">Tài xế</th>
                  <th scope="col" className="px-4 py-3">Bằng lái & Kinh nghiệm</th>
                  <th scope="col" className="min-w-40 px-4 py-3">Khu vực thường trực</th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">CCCD</th>
                  <th scope="col" className="px-4 py-3">Trạng thái</th>
                  <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Hoàn thành</th>
                  <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.map((d) => (
                  <tr
                    key={d.id}
                    className={d.isActive ? "" : "bg-slate-50/80 opacity-70"}
                  >
                    <td className="w-10 py-3 pl-4">
                      <input
                        type="checkbox"
                        aria-label={`Chọn tài xế ${d.fullName}`}
                        className={`${CHECKBOX_CLASS} align-middle`}
                        checked={selectedIds.has(d.id)}
                        disabled={deleteMutation.isPending}
                        onChange={() => toggleSelected(d.id)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">
                        {d.fullName}
                        {!d.isActive ? (
                          <span className="ml-2 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap text-rose-700">
                            Đã khóa
                          </span>
                        ) : null}
                      </p>
                      <p className="font-mono whitespace-nowrap text-slate-500">{d.phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        {d.licenseClass ? (
                          <LicenseClassBadge licenseClass={d.licenseClass} short />
                        ) : (
                          <span className="text-slate-400">Chưa có bằng</span>
                        )}
                        {d.licenseNumber ? (
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono font-semibold text-[13px] whitespace-nowrap text-slate-700">
                            {`GPLX: ${d.licenseNumber}`}
                          </span>
                        ) : null}
                        <p className="text-[11px] text-slate-500">
                          {d.experienceYears != null
                            ? `${d.experienceYears} năm kinh nghiệm`
                            : "Chưa rõ KN"}
                        </p>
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
                      <CccdLink driver={d} />
                    </td>
                    <td className="px-4 py-3">
                      <DriverStatusBadge status={d.driverStatus} />
                    </td>
                    <td className="px-4 py-3 text-right font-bold whitespace-nowrap tabular-nums text-slate-900">
                      {completedCounts.get(d.id) || 0} chuyến
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          aria-label={`Sửa tài xế ${d.fullName}`}
                          title="Sửa tài xế"
                          disabled={rowActionsDisabled}
                          onClick={() => openEdit(d)}
                          className={`${ROW_ACTION_CLASS} border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-indigo-500`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`${d.isActive ? "Khóa" : "Mở khóa"} tài khoản ${d.fullName}`}
                          title={d.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                          disabled={rowActionsDisabled}
                          onClick={() => toggleActiveMutation.mutate(d)}
                          className={`${ROW_ACTION_CLASS} ${
                            d.isActive
                              ? "border-amber-200 text-amber-700 hover:bg-amber-50 focus-visible:outline-amber-600"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50 focus-visible:outline-emerald-600"
                          }`}
                        >
                          {d.isActive ? (
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Xóa tài xế ${d.fullName}`}
                          title="Xóa tài xế"
                          disabled={rowActionsDisabled}
                          onClick={() => setDeleteTargets([d])}
                          className={`${ROW_ACTION_CLASS} border-rose-200 text-rose-600 hover:bg-rose-50 focus-visible:outline-rose-600`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
        onClose={closeForm}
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
              <label htmlFor="driver-full-name" className="mb-1 block text-xs font-semibold text-slate-700">
                Họ tên tài xế <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                id="driver-full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="driver-phone" className="mb-1 block text-xs font-semibold text-slate-700">
                Số điện thoại (đăng nhập){" "}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                id="driver-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901234567"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="driver-password" className="mb-1 block text-xs font-semibold text-slate-700">
              {editing ? "Đặt lại mật khẩu mới (tùy chọn)" : "Mật khẩu khởi tạo"}{" "}
              {!editing ? <span className="text-rose-500">*</span> : null}
            </label>
            <input
              type="password"
              id="driver-password"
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
              <label htmlFor="driver-license-class" className="mb-1 block text-xs font-semibold text-slate-700">
                Hạng bằng lái <span className="text-rose-500">*</span>
              </label>
              <select
                id="driver-license-class"
                value={licenseClass}
                onChange={(e) =>
                  setLicenseClass(e.target.value as LicenseClass)
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="B1">B1</option>
                <option value="B2">B2</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </div>
            <div>
              <label htmlFor="driver-experience-years" className="mb-1 block text-xs font-semibold text-slate-700">
                Kinh nghiệm lái (năm)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                id="driver-experience-years"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="VD: 5"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="driver-license-number" className="mb-1 block text-xs font-semibold text-slate-700">
                Số GPLX (tùy chọn)
              </label>
              <input
                type="text"
                id="driver-license-number"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="VD: 790192004512"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="driver-home-area" className="mb-1 block text-xs font-semibold text-slate-700">
                Khu vực thường trực
              </label>
              <input
                type="text"
                id="driver-home-area"
                value={homeArea}
                onChange={(e) => setHomeArea(e.target.value)}
                placeholder="VD: Quận 1, Bình Thạnh"
                className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="driver-cccd-url"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              CCCD (link, tùy chọn)
            </label>
            <input
              ref={cccdInputRef}
              id="driver-cccd-url"
              type="url"
              value={cccdUrl}
              onChange={(e) => {
                setCccdUrl(e.target.value);
                setCccdError(null);
              }}
              onInvalid={(e) => {
                // Replaces the browser's own bubble with the inline message.
                e.preventDefault();
                setCccdError(getCccdUrlError(e.currentTarget.value));
                e.currentTarget.focus();
              }}
              aria-invalid={cccdError != null}
              aria-describedby={cccdError ? "driver-cccd-url-error" : undefined}
              placeholder="https://..."
              className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none aria-invalid:border-rose-500"
            />
            {cccdError ? (
              <p
                id="driver-cccd-url-error"
                role="alert"
                className="mt-1 text-xs text-rose-600"
              >
                {cccdError}
              </p>
            ) : null}
          </div>

          {formError ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeForm}
              disabled={saveMutation.isPending}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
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

      <ConfirmDialog
        open={deleteOpen}
        onClose={closeDelete}
        onConfirm={() => deleteMutation.mutate(deleteTargets)}
        {...describeDeleteTargets(deleteTargets)}
        confirmLabel="Xóa"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
