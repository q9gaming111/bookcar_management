import type {
  DriverStatus,
  LicenseClass,
  PaymentMethod,
  RideEventAction,
  RideStatus,
  ServiceType,
  TransmissionType,
  UserRole,
  VehicleType
} from "./types";

export const RIDE_STATUS_META: Record<
  RideStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  OPEN: {
    label: "Chờ tài xế",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500"
  },
  ASSIGNED: {
    label: "Đã nhận cuốc",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    dotClass: "bg-blue-500"
  },
  EN_ROUTE_PICKUP: {
    label: "Đang đến nhận xe",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
    dotClass: "bg-purple-500"
  },
  IN_PROGRESS: {
    label: "Đang lái hộ",
    badgeClass: "bg-cyan-100 text-cyan-800 border-cyan-200",
    dotClass: "bg-cyan-500"
  },
  COMPLETED: {
    label: "Đã bàn giao xe",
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
    label: "Đang lái hộ",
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
    label: "Xe 4–5 chỗ",
    shortLabel: "4–5 chỗ",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200"
  },
  SUV_7: {
    label: "Xe 7 chỗ / Bán tải",
    shortLabel: "7 chỗ",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200"
  },
  VAN_16: {
    label: "Xe 16 chỗ",
    shortLabel: "16 chỗ",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200"
  }
};

export const TRANSMISSION_META: Record<
  TransmissionType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  AUTOMATIC: {
    label: "Số tự động (AT)",
    shortLabel: "Số tự động",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200"
  },
  MANUAL: {
    label: "Số sàn (MT)",
    shortLabel: "Số sàn",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200"
  }
};

export const LICENSE_CLASS_META: Record<
  LicenseClass,
  {
    label: string;
    shortLabel: string;
    capability: string;
    canDriveManual: boolean;
    maxSeats: number;
    badgeClass: string;
  }
> = {
  B1: {
    label: "Bằng B1",
    shortLabel: "B1",
    capability: "Xe 4–7 chỗ • Chỉ số tự động (AT)",
    canDriveManual: false,
    maxSeats: 9,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200"
  },
  B2: {
    label: "Bằng B2",
    shortLabel: "B2",
    capability: "Xe 4–7 chỗ • Số sàn & Tự động",
    canDriveManual: true,
    maxSeats: 9,
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200"
  },
  C: {
    label: "Bằng C",
    shortLabel: "C",
    capability: "Xe 4–7 chỗ / Bán tải • Số sàn & Tự động",
    canDriveManual: true,
    maxSeats: 9,
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200"
  },
  D: {
    label: "Bằng D",
    shortLabel: "D",
    capability: "Xe 4–16 chỗ • Số sàn & Tự động",
    canDriveManual: true,
    maxSeats: 30,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200"
  }
};

export const SERVICE_TYPE_META: Record<
  ServiceType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  AFTER_PARTY: {
    label: "Lái hộ sau tiệc",
    shortLabel: "Sau tiệc",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200"
  },
  CITY_TRIP: {
    label: "Lái hộ nội thành",
    shortLabel: "Nội thành",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200"
  },
  LONG_DISTANCE: {
    label: "Lái hộ đi tỉnh",
    shortLabel: "Đi tỉnh",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200"
  },
  CAR_DELIVERY: {
    label: "Giao nhận xe hộ",
    shortLabel: "Giao xe hộ",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200"
  }
};

export const HANDOVER_CHECKLIST_PRESETS: readonly string[] = [
  "Xe nguyên vẹn, không trầy xước",
  "Đã chụp ảnh 4 góc xe khách",
  "Khách có sử dụng rượu bia, đã hỗ trợ lên xe",
  "Đã nhận chìa khóa & kiểm tra giấy tờ xe"
] as const;

export const COMPLETION_NOTE_PRESETS: readonly string[] = [
  "Đã đậu xe gọn & bàn giao chìa khóa tận tay khách",
  "Đã thu đủ tiền mặt",
  "Khách đã chuyển khoản",
  "Đã bàn giao xe cho người nhà khách"
] as const;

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
  DRIVER: "Tài xế lái hộ"
};

export const RIDE_EVENT_ACTION_LABELS: Record<RideEventAction, string> = {
  CREATED: "Tạo cuốc lái hộ mới",
  CLAIMED: "Tài xế nhận cuốc",
  ASSIGNED: "Điều phối gán tài xế",
  RELEASED: "Trả cuốc về sàn chung",
  STATUS_CHANGED: "Cập nhật trạng thái",
  UPDATED: "Cập nhật thông tin",
  CANCELLED: "Hủy cuốc lái hộ"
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
