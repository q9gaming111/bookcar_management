import {
  DRIVER_STATUS_META,
  LICENSE_CLASS_META,
  PAYMENT_METHOD_META,
  RIDE_STATUS_META,
  SERVICE_TYPE_META,
  TRANSMISSION_META,
  VEHICLE_TYPE_META,
  type DriverStatus,
  type LicenseClass,
  type PaymentMethod,
  type RideStatus,
  type ServiceType,
  type TransmissionType,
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

export function TransmissionBadge({
  transmission,
  short = false,
  className = ""
}: {
  transmission: TransmissionType;
  short?: boolean;
  className?: string;
}) {
  const meta = TRANSMISSION_META[transmission];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}

export function LicenseClassBadge({
  licenseClass,
  short = false,
  className = ""
}: {
  licenseClass: LicenseClass;
  short?: boolean;
  className?: string;
}) {
  const meta = LICENSE_CLASS_META[licenseClass];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold whitespace-nowrap ${meta.badgeClass} ${className}`}
    >
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}

export function ServiceTypeBadge({
  serviceType,
  short = false,
  className = ""
}: {
  serviceType: ServiceType;
  short?: boolean;
  className?: string;
}) {
  const meta = SERVICE_TYPE_META[serviceType];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${meta.badgeClass} ${className}`}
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
