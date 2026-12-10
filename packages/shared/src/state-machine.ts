import { ACTIVE_EXECUTION_STATUSES, RIDE_TRANSITIONS } from "./constants";
import type {
  DriverStatus,
  LicenseClass,
  Profile,
  Ride,
  RideStatus,
  TransmissionType,
  VehicleType
} from "./types";

export interface ValidationResult {
  ok: boolean;
  code?: string;
  message?: string;
}

export function isActiveExecutionStatus(status: RideStatus): boolean {
  return ACTIVE_EXECUTION_STATUSES.includes(status);
}

export function canTransitionRideStatus(
  from: RideStatus,
  to: RideStatus
): boolean {
  return RIDE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canDriverOperateVehicle(
  licenseClass: LicenseClass | null | undefined,
  vehicleType: VehicleType,
  transmission: TransmissionType
): ValidationResult {
  if (!licenseClass) {
    return {
      ok: false,
      code: "LICENSE_INCOMPATIBLE",
      message: "Hồ sơ tài xế chưa cập nhật hạng bằng lái."
    };
  }
  if (vehicleType === "VAN_16" && licenseClass !== "D") {
    return {
      ok: false,
      code: "LICENSE_INCOMPATIBLE",
      message: "Xe khách 16 chỗ yêu cầu tài xế có bằng lái hạng D."
    };
  }
  if (transmission === "MANUAL" && licenseClass === "B1") {
    return {
      ok: false,
      code: "LICENSE_INCOMPATIBLE",
      message:
        "Bằng B1 chỉ được phép lái xe số tự động (AT), không thể nhận xe số sàn."
    };
  }
  return { ok: true };
}

export function getNextDriverAction(
  status: RideStatus
): { nextStatus: RideStatus; label: string; buttonClass: string } | null {
  switch (status) {
    case "ASSIGNED":
      return {
        nextStatus: "EN_ROUTE_PICKUP",
        label: "Bắt đầu đến điểm nhận xe",
        buttonClass: "bg-blue-600 hover:bg-blue-700 text-white"
      };
    case "EN_ROUTE_PICKUP":
      return {
        nextStatus: "IN_PROGRESS",
        label: "Đã nhận xe khách • Bắt đầu lái hộ",
        buttonClass: "bg-purple-600 hover:bg-purple-700 text-white"
      };
    case "IN_PROGRESS":
      return {
        nextStatus: "COMPLETED",
        label: "Bàn giao xe • Hoàn thành chuyến",
        buttonClass: "bg-emerald-600 hover:bg-emerald-700 text-white"
      };
    default:
      return null;
  }
}

export function canDriverClaimRide(
  driver: Pick<
    Profile,
    "id" | "role" | "isActive" | "driverStatus" | "licenseClass"
  >,
  ride: Pick<Ride, "status" | "driverId" | "vehicleType" | "transmission">
): ValidationResult {
  if (!driver.isActive || driver.role !== "DRIVER") {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Tài khoản không có quyền nhận cuốc."
    };
  }
  if (driver.driverStatus === "OFFLINE") {
    return {
      ok: false,
      code: "DRIVER_OFFLINE",
      message: "Bạn đang ở trạng thái Nghỉ. Hãy bật Sẵn sàng để nhận cuốc."
    };
  }
  if (ride.status !== "OPEN" || ride.driverId !== null) {
    return {
      ok: false,
      code: "RIDE_ALREADY_TAKEN",
      message: "Cuốc này vừa có tài xế khác nhận rồi!"
    };
  }
  const licenseCheck = canDriverOperateVehicle(
    driver.licenseClass,
    ride.vehicleType,
    ride.transmission
  );
  if (!licenseCheck.ok) {
    return licenseCheck;
  }
  return { ok: true };
}

export function canDriverStartPickup(
  currentActiveRideCount: number
): ValidationResult {
  if (currentActiveRideCount > 0) {
    return {
      ok: false,
      code: "DRIVER_BUSY",
      message:
        "Bạn đang thực hiện một cuốc lái hộ khác. Hãy bàn giao xe và hoàn thành chuyến hiện tại trước."
    };
  }
  return { ok: true };
}

export function canDriverReleaseRide(
  driverId: string,
  ride: Pick<Ride, "status" | "driverId">
): ValidationResult {
  if (ride.driverId !== driverId) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Bạn không phải tài xế phụ trách cuốc này."
    };
  }
  if (ride.status !== "ASSIGNED") {
    return {
      ok: false,
      code: "INVALID_STATE",
      message:
        "Chỉ có thể nhả cuốc khi chưa di chuyển đến điểm nhận xe. Vui lòng liên hệ điều phối viên."
    };
  }
  return { ok: true };
}

export function canDriverGoOffline(
  currentActiveRideCount: number
): ValidationResult {
  if (currentActiveRideCount > 0) {
    return {
      ok: false,
      code: "DRIVER_HAS_ACTIVE_RIDE",
      message:
        "Không thể chuyển sang Nghỉ khi đang đến nhận xe hoặc đang lái hộ xe khách."
    };
  }
  return { ok: true };
}

export function computeDriverStatusAfterRideChange(
  currentStatus: DriverStatus,
  remainingActiveRideCount: number
): DriverStatus {
  if (remainingActiveRideCount > 0) {
    return "ON_TRIP";
  }
  if (currentStatus === "ON_TRIP") {
    return "AVAILABLE";
  }
  return currentStatus;
}
