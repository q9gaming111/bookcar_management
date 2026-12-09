import type {
  DriverStatus,
  PaymentMethod,
  RideEventAction,
  RideStatus,
  UserRole,
  VehicleType
} from "./types";

export const RIDE_STATUS_META: Record<
  RideStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  OPEN: {
    label: "Chờ nhận",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500"
  },
  ASSIGNED: {
    label: "Đã nhận",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500"
  },
  EN_ROUTE_PICKUP: {
    label: "Đang đi đón",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
    dotClass: "bg-purple-500"
  },
  IN_PROGRESS: {
    label: "Đang chở khách",
    badgeClass: "bg-cyan-100 text-cyan-800 border-cyan-200",
    dotClass: "bg-cyan-500"
  },
  COMPLETED: {
    label: "Hoàn thành",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500"
  },
  CANCELLED: {
    label: "Đã hủy",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    dotClass: "bg-rose-500"
  }
};

export const DRIVER_STATUS_META: Record<
  DriverStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  AVAILABLE: {
    label: "Sẵn sàng",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500"
  },
  ON_TRIP: {
    label: "Đang chạy",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500"
  },
  OFFLINE: {
    label: "Nghỉ",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    dotClass: "bg-slate-400"
  }
};

export const VEHICLE_TYPE_META: Record<
  VehicleType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  SEDAN_4: {
    label: "Xe 4 chỗ",
    shortLabel: "4 chỗ",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200"
  },
  SUV_7: {
    label: "Xe 7 chỗ",
    shortLabel: "7 chỗ",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200"
  },
  VAN_16: {
    label: "Xe 16 chỗ",
    shortLabel: "16 chỗ",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200"
  }
};

export const PAYMENT_METHOD_META: Record<
  PaymentMethod,
  { label: string; badgeClass: string }
> = {
  CASH: {
    label: "Tiền mặt",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200"
  },
  BANK_TRANSFER: {
    label: "Chuyển khoản",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200"
  },
  COMPANY_ACCOUNT: {
    label: "Công nợ",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200"
  }
};

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Quản trị viên",
  DISPATCHER: "Điều phối viên",
  DRIVER: "Tài xế"
};

export const RIDE_EVENT_ACTION_LABELS: Record<RideEventAction, string> = {
  CREATED: "Tạo cuốc mới",
  CLAIMED: "Tài xế nhận cuốc",
  ASSIGNED: "Điều phối gán tài xế",
  RELEASED: "Trả cuốc về sàn chung",
  STATUS_CHANGED: "Cập nhật trạng thái",
  UPDATED: "Cập nhật thông tin",
  CANCELLED: "Hủy cuốc xe"
};

export const RIDE_TRANSITIONS: Record<RideStatus, RideStatus[]> = {
  OPEN: [],
  ASSIGNED: ["EN_ROUTE_PICKUP"],
  EN_ROUTE_PICKUP: ["IN_PROGRESS"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: []
};

export const ACTIVE_EXECUTION_STATUSES: readonly RideStatus[] = [
  "EN_ROUTE_PICKUP",
  "IN_PROGRESS"
] as const;

export const OPERATIONAL_RIDE_STATUSES: readonly RideStatus[] = [
  "OPEN",
  "ASSIGNED",
  "EN_ROUTE_PICKUP",
  "IN_PROGRESS"
] as const;
