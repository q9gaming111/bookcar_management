import {
  DRIVER_STATUS_META,
  PAYMENT_METHOD_META,
  RIDE_STATUS_META,
  VEHICLE_TYPE_META,
  type DriverStatus,
  type PaymentMethod,
  type RideStatus,
  type VehicleType
} from "@bookcar/shared";

export function RideStatusBadge({
  status,
  className = ""
}: {
  status: RideStatus;
  className?: string;
}) {
  const meta = RIDE_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export function DriverStatusBadge({
  status,
  className = ""
}: {
  status: DriverStatus;
  className?: string;
}) {
  const meta = DRIVER_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass} ${
          status === "ON_TRIP" ? "animate-pulse" : ""
        }`}
      />
      {meta.label}
    </span>
  );
}

export function VehicleTypeBadge({
  vehicleType,
  short = false,
  className = ""
}: {
  vehicleType: VehicleType;
  short?: boolean;
  className?: string;
}) {
  const meta = VEHICLE_TYPE_META[vehicleType];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}

export function PaymentMethodBadge({
  method,
  className = ""
}: {
  method: PaymentMethod;
  className?: string;
}) {
  const meta = PAYMENT_METHOD_META[method];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      {meta.label}
    </span>
  );
}
