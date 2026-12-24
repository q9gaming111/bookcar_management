export type UserRole = "ADMIN" | "DISPATCHER" | "DRIVER";

export type VehicleType = "SEDAN_4" | "SUV_7" | "VAN_16";

export type TransmissionType = "AUTOMATIC" | "MANUAL";

export type LicenseClass = "B1" | "B2" | "C" | "D";

export type ServiceType =
  | "AFTER_PARTY"
  | "CITY_TRIP"
  | "LONG_DISTANCE"
  | "CAR_DELIVERY";

export type DriverStatus = "AVAILABLE" | "ON_TRIP" | "OFFLINE";

export type RideStatus =
  | "OPEN"
  | "ASSIGNED"
  | "EN_ROUTE_PICKUP"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type DispatchMode = "POOL" | "DIRECT";

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "COMPANY_ACCOUNT";

export type RideEventAction =
  | "CREATED"
  | "CLAIMED"
  | "ASSIGNED"
  | "RELEASED"
  | "STATUS_CHANGED"
  | "UPDATED"
  | "CANCELLED";

export interface Profile {
  id: string;
  phone: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  licenseClass: LicenseClass | null;
  licenseNumber: string | null;
  experienceYears: number | null;
  homeArea: string | null;
  cccdUrl: string | null;
  driverStatus: DriverStatus;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoutePreset {
  id: string;
  name: string;
  serviceType: ServiceType;
  pickupDefault: string;
  dropoffDefault: string;
  vehicleType: VehicleType;
  transmission: TransmissionType;
  defaultFare: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RideEvent {
  id: string;
  rideId: string;
  actorId: string;
  action: RideEventAction;
  fromStatus: RideStatus | null;
  toStatus: RideStatus | null;
  note: string | null;
  createdAt: string;
  actor?: Pick<Profile, "id" | "fullName" | "role" | "phone"> | null;
}

export interface Ride {
  id: string;
  code: string;
  status: RideStatus;
  dispatchMode: DispatchMode;
  serviceType: ServiceType;
  isScheduled: boolean;
  scheduledAt: string | null;
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  note: string | null;
  vehicleType: VehicleType;
  transmission: TransmissionType;
  customerVehicleModel: string | null;
  customerLicensePlate: string | null;
  fareAmount: number;
  paymentMethod: PaymentMethod;
  routePresetId: string | null;
  createdBy: string;
  driverId: string | null;
  assignedAt: string | null;
  enRouteAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  vehicleConditionNote: string | null;
  driverNote: string | null;
  createdAt: string;
  updatedAt: string;
  driver?: Profile | null;
  creator?: Pick<Profile, "id" | "fullName" | "role" | "phone"> | null;
  routePreset?: RoutePreset | null;
  events?: RideEvent[];
}

export interface AuthSession {
  accessToken: string;
  user: Profile;
}

export type PoolRide = Pick<Ride,
  "id" | "code" | "serviceType" | "isScheduled" | "scheduledAt" |
  "pickupAddress" | "dropoffAddress" | "vehicleType" | "transmission" |
  "customerVehicleModel" | "fareAmount" | "paymentMethod"
>;

export interface RideFilters {
  scope?: "mine" | "all";
  status?: RideStatus | "ACTIVE_GROUP" | "ALL";
  scheduled?: "all" | "now" | "scheduled";
  driverId?: string;
  vehicleType?: VehicleType | "ALL";
  transmission?: TransmissionType | "ALL";
  serviceType?: ServiceType | "ALL";
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateRideInput {
  serviceType: ServiceType;
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  note?: string | null;
  vehicleType: VehicleType;
  transmission: TransmissionType;
  customerVehicleModel?: string | null;
  customerLicensePlate?: string | null;
  fareAmount: number;
  paymentMethod: PaymentMethod;
  isScheduled: boolean;
  scheduledAt?: string | null;
  dispatchMode: DispatchMode;
  driverId?: string | null;
  routePresetId?: string | null;
}

export interface UpdateRideInput {
  serviceType?: ServiceType;
  customerName?: string;
  customerPhone?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  note?: string | null;
  vehicleType?: VehicleType;
  transmission?: TransmissionType;
  customerVehicleModel?: string | null;
  customerLicensePlate?: string | null;
  fareAmount?: number;
  paymentMethod?: PaymentMethod;
  isScheduled?: boolean;
  scheduledAt?: string | null;
  routePresetId?: string | null;
}

export interface CreateDriverInput {
  fullName: string;
  phone: string;
  password: string;
  licenseClass: LicenseClass;
  licenseNumber?: string | null;
  experienceYears?: number | null;
  homeArea?: string | null;
  cccdUrl?: string | null;
}

export interface UpdateDriverInput {
  fullName?: string;
  phone?: string;
  licenseClass?: LicenseClass;
  licenseNumber?: string | null;
  experienceYears?: number | null;
  homeArea?: string | null;
  cccdUrl?: string | null;
  isActive?: boolean;
  newPassword?: string;
}

export interface DeleteDriversResult {
  deletedIds: string[];
  failed: Array<{ id: string; error: string }>;
}

export interface RoutePresetInput {
  name: string;
  serviceType: ServiceType;
  pickupDefault: string;
  dropoffDefault: string;
  vehicleType: VehicleType;
  transmission: TransmissionType;
  defaultFare: number;
  isActive?: boolean;
}

export interface RealtimeChangeEvent {
  type: "ride:changed" | "driver:changed" | "route:changed";
  action?: string;
  rideId?: string;
  status?: RideStatus;
  driverId?: string | null;
  code?: string;
}

export type RealtimeConnectionStatus = "connected" | "connecting" | "disconnected";
